/* =====================================================================
 * controller.js — JavaScript port of firmware/controller.cpp + failsafe.cpp.
 * Same state machine, same cascaded loops, same order of operations:
 *
 *   SAFE → ARMED → IGNITION → BURN → HOVER → DESCENT → LANDING → SAFE
 *   any state → ABORT ; SAFE ↔ BENCH (hardware-in-the-loop attitude test)
 *
 *   lateral pos/vel → lean command (world)          [optional position hold]
 *   lean error + rate → torque (world)              [PID, gains include J]
 *   torque (world) → torque (body) via attitude     [roll without a roll actuator]
 *   torque (body) → gimbal angles via T·L           [thrust-scheduled]
 *   altitude → velocity → acceleration → throttle   [mass feed-forward]
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const { G0, DEG, RAD, clamp } = V;

  const ST = V.ST = { SAFE: 0, ARMED: 1, IGNITION: 2, BURN: 3, HOVER: 4, DESCENT: 5, LANDING: 6, ABORT: 7, BENCH: 8 };
  V.ST_NAMES = ['SAFE', 'ARMED', 'IGNITION', 'BURN', 'HOVER', 'DESCENT', 'LANDING', 'ABORT', 'BENCH'];
  const FS = V.FS = {
    NONE: 0, TILT: 0x01, RATE: 0x02, IMU_TIMEOUT: 0x04, LOW_PRESSURE: 0x08, CHAMBER_LOSS: 0x10,
    GIMBAL: 0x20, GROUND_ABORT: 0x40, NO_IGNITION: 0x80, VBAT: 0x100, PROP_LOW: 0x200
  };
  V.FS_NAMES = { 0x01: 'Tilt limit', 0x02: 'Rate limit', 0x04: 'IMU timeout', 0x08: 'Low tank pressure', 0x10: 'Chamber pressure loss', 0x20: 'Gimbal not following', 0x40: 'Ground abort', 0x80: 'No ignition', 0x100: 'Battery low', 0x200: 'Propellant reserve' };

  /** Build the controller configuration from the editable design defaults. */
  V.controllerConfigFrom = function (c) {
    const d = V.derive(c), g = c.gains, e = c.engine;
    return {
      kpAtt: g.kpAtt, kdAtt: g.kdAtt, kiAtt: g.kiAtt, attILimit: 6 * DEG,
      kpz: g.kpz, kvAlt: g.kvAlt, kiAlt: g.kiAlt, altILimit: 2.0,
      kpPos: g.kpPosRadPerM, kdPos: g.kdPosRadSPerM, tiltMax: g.tiltMaxDeg * DEG,
      thrustN: e.thrustN, isp: d.isp, mass0: d.m0, lever: d.leverArm, gimbalMaxDeg: c.tvc.rangeDeg,
      throttleMin: e.minThrottle, throttleMax: e.maxThrottle, throttleIgnition: 0.6,
      hoverAltM: c.mission.hoverAltM, hoverTimeS: c.mission.hoverTimeS,
      vAscMax: 2.0, vDescCmd: c.mission.descentRateMps, vLandMax: 0.5, aBrake: 1.0, zTouchdown: 0.08,
      positionHold: !!g.posHold && c.avionics.positionSource !== 'none',
      pcBar: e.pcBar,
      limits: {
        tiltAbortRad: g.tiltAbortDeg * DEG, rateAbortDps: 90, pTankMinBar: c.propellant.regulatorBar - 1,
        gimbalErrDeg: 3, gimbalErrS: 0.1, chamberLossS: 0.25, vbatMin: c.electrical.minVoltageV,
        propRemainingAbort: 0.05, ignitionTimeoutS: 1.2
      }
    };
  };

  /** Port of failsafe.cpp: returns the OR of all violated rules. */
  V.evaluateFailsafes = function (state, burning, chamberExpected, rateDps, gpCmd, gyCmd, est, s, fb, lim, dt, t) {
    let f = 0;
    const inFlight = state === ST.BURN || state === ST.HOVER || state === ST.DESCENT || state === ST.LANDING;
    // the engine is expected to run in these states; in LANDING the feed is vented on purpose
    const engineExpected = state === ST.BURN || state === ST.HOVER || state === ST.DESCENT;
    const armedOrFlying = state >= ST.ARMED && state <= ST.LANDING;
    // attitude aborts only while the engine is still under control: in LANDING it is already
    // cut, and the impact of the first foot to touch produces a one-step rate spike that must
    // not latch a false abort (found by the 6-DOF simulation)
    const attitudeAbort = state >= ST.ARMED && state <= ST.DESCENT;
    if (attitudeAbort && est.attValid && est.tilt > lim.tiltAbortRad) f |= FS.TILT;
    if (attitudeAbort && rateDps > lim.rateAbortDps) f |= FS.RATE;
    if (armedOrFlying && !s.imuOk) f |= FS.IMU_TIMEOUT;
    if (engineExpected && burning && (s.pLoxBar < lim.pTankMinBar || s.pFuelBar < lim.pTankMinBar)) f |= FS.LOW_PRESSURE;
    if (engineExpected && burning && chamberExpected > 1 && s.pChamberBar < 0.4 * chamberExpected) t.chamberLossS += dt; else t.chamberLossS = 0;
    if (t.chamberLossS > lim.chamberLossS) f |= FS.CHAMBER_LOSS;
    const dpx = Math.abs(gpCmd - fb.pitch), dpy = Math.abs(gyCmd - fb.yaw);
    const cmdMag = Math.abs(gpCmd) + Math.abs(gyCmd);
    if (armedOrFlying && cmdMag > lim.gimbalErrDeg && (dpx > lim.gimbalErrDeg || dpy > lim.gimbalErrDeg)) t.gimbalErrS += dt; else t.gimbalErrS = 0;
    if (t.gimbalErrS > lim.gimbalErrS) f |= FS.GIMBAL;
    if (armedOrFlying && s.vbat < lim.vbatMin) f |= FS.VBAT;
    if (inFlight && s.propRemaining < lim.propRemainingAbort) f |= FS.PROP_LOW;
    return f;
  };

  class Controller {
    constructor(cfg) {
      this.cfg = cfg || V.controllerConfigFrom(V.DEFAULT_CONFIG);
      this.est = new V.Estimator();
      this.begin();
    }
    /** latest actuator commands and state (same fields as ControllerOutputs in controller.h) */
    out() { return this.outputs; }
    /** state estimator (V.Estimator) — the simulation and the plots read it */
    estimator() { return this.est; }
    begin() {
      this.est.begin();
      this.outputs = { throttle: 0, gimbalPitchDeg: 0, gimbalYawDeg: 0, loxMain: false, fuelMain: false, pressurant: false, ventLox: true, ventFuel: true,
        igniter: false, state: ST.SAFE, flags: 0, leanCmdX: 0, leanCmdY: 0, tauCmdX: 0, tauCmdY: 0, accCmd: 0, vCmd: 0, massEst: 0, tState: 0, touchdownVz: 0 };
      this.iAtt = [0, 0]; this.iAlt = 0;
      this.massEst = this.cfg.mass0; this.throttleRamp = 0;
      this.hoverTimer = 0; this.tBurn = 0;
      this.ft = { gimbalErrS: 0, chamberLossS: 0 };
      this.armCmd = false; this.launchCmd = false; this.groundAbort = false;
    }
    cmdArm(on) { this.armCmd = !!on; }
    cmdLaunch() { this.launchCmd = true; }
    cmdAbort() { this.groundAbort = true; }
    enterBench() { if (this.outputs.state === ST.SAFE) this.setState(ST.BENCH); }
    exitBench() { if (this.outputs.state === ST.BENCH) this.setState(ST.SAFE); }
    setState(st) {
      this.outputs.state = st; this.outputs.tState = 0;
      if (st === ST.DESCENT) this.hoverTimer = 0;
      if (st === ST.ABORT) this.cutEngine();
    }
    cutEngine() {
      this.throttleRamp = 0; const o = this.outputs;
      o.throttle = 0; o.loxMain = false; o.fuelMain = false; o.igniter = false;
    }
    runGuidance(dt) {
      const st = this.est.s, c = this.cfg, o = this.outputs;
      let vCmd;
      if (o.state === ST.DESCENT) {
        const vLim = Math.min(c.vDescCmd, Math.sqrt(2 * c.aBrake * Math.max(st.z, 0)));
        vCmd = -vLim;
      } else {
        vCmd = clamp(c.kpz * (c.hoverAltM - st.z), -c.vDescCmd, c.vAscMax);
      }
      const vErr = vCmd - st.vz;
      this.iAlt = clamp(this.iAlt + vErr * dt, -c.altILimit, c.altILimit);
      const aCmd = c.kvAlt * vErr + c.kiAlt * this.iAlt;
      const cosTilt = Math.max(0.5, Math.cos(st.tilt));
      const TCmd = this.massEst * (G0 + aCmd) / cosTilt;
      this.throttleRamp = clamp(TCmd / c.thrustN, c.throttleMin, c.throttleMax);
      o.vCmd = vCmd; o.accCmd = aCmd;
    }
    runAttitude(dt, imu, thrustNow) {
      const st = this.est.s, c = this.cfg, o = this.outputs;
      const R = V.quat.toMatrix(st.q);
      const leanX = R[0][2], leanY = R[1][2];
      let cx = 0, cy = 0;
      if (c.positionHold) {
        cx = -(c.kpPos * st.x + c.kdPos * st.vx);
        cy = -(c.kpPos * st.y + c.kdPos * st.vy);
        const m = Math.hypot(cx, cy);
        if (m > c.tiltMax) { cx *= c.tiltMax / m; cy *= c.tiltMax / m; }
      }
      o.leanCmdX = cx; o.leanCmdY = cy;
      const ex = cx - leanX, ey = cy - leanY;
      this.iAtt[0] = clamp(this.iAtt[0] + ex * dt, -c.attILimit, c.attILimit);
      this.iAtt[1] = clamp(this.iAtt[1] + ey * dt, -c.attILimit, c.attILimit);
      const gx = imu.gx - st.gyroBias[0], gy = imu.gy - st.gyroBias[1], gz = imu.gz - st.gyroBias[2];
      const wwx = R[0][0] * gx + R[0][1] * gy + R[0][2] * gz;
      const wwy = R[1][0] * gx + R[1][1] * gy + R[1][2] * gz;
      const twx = -(c.kpAtt * ey + c.kdAtt * wwx + c.kiAtt * this.iAtt[1]);
      const twy = (c.kpAtt * ex - c.kdAtt * wwy + c.kiAtt * this.iAtt[0]);
      o.tauCmdX = twx; o.tauCmdY = twy;
      const tbx = R[0][0] * twx + R[1][0] * twy;
      const tby = R[0][1] * twx + R[1][1] * twy;
      const TL = Math.max(thrustNow, 0.2 * c.thrustN) * c.lever;
      const gmax = c.gimbalMaxDeg * DEG;
      const dyaw = clamp(-tbx / TL, -gmax, gmax);
      const dpitch = clamp(-tby / TL, -gmax, gmax);
      o.gimbalYawDeg = dyaw * RAD; o.gimbalPitchDeg = dpitch * RAD;
    }
    /**
     * One control step. imu {gx,gy,gz rad/s, ax,ay,az}, s {pLoxBar,pFuelBar,pChamberBar,vbat,imuOk,propRemaining},
     * fb {pitch,yaw} deg, gps {valid,x,y,var}, newRange/zRange, newBaro/zBaro.
     */
    update(imu, s, fb, gps, newRange, zRange, newBaro, zBaro, dt) {
      // ================= estimation
      // thrust reference for the accelerometer de-biasing: from the measured chamber pressure
      // (not the throttle command) so it is zero on the bench, after an abort and after engine-out
      const est = this.est, cfgNow = this.cfg;
      const fbNow = fb || { pitch: this.outputs.gimbalPitchDeg, yaw: this.outputs.gimbalYawDeg };
      est.predict(imu, dt, {
        acc: (s.pChamberBar / cfgNow.pcBar) * cfgNow.thrustN / Math.max(0.5, this.massEst),
        pitch: fbNow.pitch * DEG, yaw: fbNow.yaw * DEG
      });
      est.propagateVertical(est.s.aWorld[2], dt);
      if (newRange) est.updateVertical(zRange, true);
      else if (newBaro) est.updateVertical(zBaro, false);
      est.propagateLateral(est.s.aWorld[0], est.s.aWorld[1], dt);
      if (gps && gps.valid) est.updateLateral(gps);
      const st = est.s, o = this.outputs, c = this.cfg;
      o.tState += dt;

      // ================= state machine
      switch (o.state) {
        case ST.SAFE:
          this.cutEngine();
          o.pressurant = false; o.ventLox = true; o.ventFuel = true;
          o.gimbalPitchDeg = 0; o.gimbalYawDeg = 0;
          this.launchCmd = false;
          if (this.armCmd && s.imuOk && st.tilt < c.limits.tiltAbortRad && st.accTrust > 0.5) { est.zeroAltitude(zRange); this.setState(ST.ARMED); }
          break;
        case ST.ARMED:
          o.pressurant = true; o.ventLox = false; o.ventFuel = false;
          this.cutEngine();
          o.gimbalPitchDeg = 0; o.gimbalYawDeg = 0;
          if (!this.armCmd) { this.setState(ST.SAFE); break; }
          if (this.launchCmd) {
            const ready = s.pLoxBar > c.limits.pTankMinBar && s.pFuelBar > c.limits.pTankMinBar;
            if (ready) { this.launchCmd = false; this.setState(ST.IGNITION); }
          }
          break;
        case ST.IGNITION:
          o.igniter = true; o.loxMain = true;
          if (o.tState > 0.15) o.fuelMain = true;
          this.throttleRamp = c.throttleIgnition;
          this.runAttitude(dt, imu, this.throttleRamp * c.thrustN);
          if (s.pChamberBar > 0.5 * c.pcBar * this.throttleRamp) { this.tBurn = 0; this.setState(ST.BURN); }
          else if (o.tState > c.limits.ignitionTimeoutS) { o.flags |= FS.NO_IGNITION; this.setState(ST.ABORT); }
          break;
        case ST.BURN:
        case ST.HOVER:
        case ST.DESCENT:
          this.runGuidance(dt);
          this.runAttitude(dt, imu, this.throttleRamp * c.thrustN);
          this.tBurn += dt;
          this.massEst -= (c.thrustN / (c.isp * G0)) * this.throttleRamp * dt;
          o.igniter = o.tState < 0.5;
          o.loxMain = true; o.fuelMain = true; o.pressurant = true; o.ventLox = false; o.ventFuel = false;
          if (o.state === ST.BURN && st.z > c.hoverAltM - 0.25 && Math.abs(st.vz) < 0.3) this.setState(ST.HOVER);
          if (o.state === ST.HOVER) { this.hoverTimer += dt; if (this.hoverTimer >= c.hoverTimeS) this.setState(ST.DESCENT); }
          if (o.state === ST.DESCENT && st.z < c.zTouchdown && st.vz > -c.vLandMax) { o.touchdownVz = st.vz; this.setState(ST.LANDING); }
          break;
        case ST.LANDING:
          this.runAttitude(dt, imu, this.throttleRamp * c.thrustN);
          this.throttleRamp = Math.max(0, this.throttleRamp - (c.throttleMin / 0.3) * dt);
          if (this.throttleRamp <= 0) { o.loxMain = false; o.fuelMain = false; }
          if (o.tState > 0.5) { o.pressurant = false; o.ventLox = true; o.ventFuel = true; }
          if (o.tState > 3) { this.armCmd = false; this.setState(ST.SAFE); }
          break;
        case ST.ABORT:
          this.cutEngine();
          o.pressurant = false; o.ventLox = true; o.ventFuel = true;
          o.gimbalPitchDeg = 0; o.gimbalYawDeg = 0;
          if (!this.armCmd) this.setState(ST.SAFE);
          break;
        case ST.BENCH:
          this.cutEngine();
          o.pressurant = false; o.ventLox = true; o.ventFuel = true;
          this.runAttitude(dt, imu, 0.6 * c.thrustN);
          break;
      }

      // ================= failsafes (latched)
      const burning = o.loxMain && this.throttleRamp > 0;
      const chamberExpected = c.pcBar * this.throttleRamp;
      const rateDps = Math.hypot(imu.gx, imu.gy, imu.gz) * RAD;
      let f = V.evaluateFailsafes(o.state, burning, chamberExpected, rateDps, o.gimbalPitchDeg, o.gimbalYawDeg, st, s, fb || { pitch: 0, yaw: 0 }, c.limits, dt, this.ft);
      if (this.groundAbort) { f |= FS.GROUND_ABORT; this.groundAbort = false; }
      if (f & FS.PROP_LOW) {
        o.flags |= FS.PROP_LOW;
        if (o.state === ST.BURN || o.state === ST.HOVER) this.setState(ST.DESCENT);
        f &= ~FS.PROP_LOW;
      }
      if (f) {
        o.flags |= f;
        const active = o.state >= ST.ARMED && o.state <= ST.LANDING;
        if (active) this.setState(ST.ABORT);
      }
      o.throttle = this.throttleRamp;
      o.massEst = this.massEst;
      return o;
    }
  }  V.Controller = Controller;
})(typeof window !== 'undefined' ? window : globalThis);
