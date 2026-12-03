/* =====================================================================
 * dynamics6dof.js — 6-degree-of-freedom rigid-body model of TRIAD-1.
 *
 * Frames and conventions (identical to control/gimbal.js and the C++ test):
 *   world   : x, y horizontal; z up; origin on the ground under the pad
 *   body    : origin at the gimbal pivot; z along the vehicle axis (toward the nose)
 *   attitude: q rotates body -> world (same quaternion the estimator produces)
 *   thrust  : dir_b = Ry(pitch)·Rx(yaw)·ẑ  ≈ [pitch, −yaw, 1]
 *             τ_b = (pivot − cg) × T·dir_b  (pivot is BELOW the cg: lever = z_cg − z_pivot)
 *
 * The translational state is kept at the centre of gravity (cg, vcg); the
 * pivot position `p` is derived from it every step.
 *
 * Modelled effects
 *   - engine: valve open fraction → first-order throttle lag (τ) → thrust, mdot = T/(Isp·g0)
 *   - ground effect: small thrust augmentation when the nozzle exit is within a few exit diameters
 *   - mass depletion with the associated cg shift and inertia change (massprops.js)
 *   - thrust misalignment (fixed body-frame torque) and an optional roll torque
 *   - aerodynamic drag with direction-dependent area, acting at the centre of pressure
 *   - wind: steady + gust + turbulence (atmosphere.js)
 *   - ground contact: spring-damper normal force per contact point (explicit, symplectic),
 *     anchor-point Coulomb friction on the feet (static hold, no creep), leg yield above the
 *     allowable load, pod/nozzle contact points for tip-over handling
 *   - actuator: rate limit + lag + deadband (gimbal.js) with failure injection
 *
 * Integration: semi-implicit Euler at the control rate (400 Hz) — the same step the
 * flight controller takes, so the simulator runs the controller exactly like the bench.
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const { G0, DEG, RAD, clamp, quat, vec } = V;
  const { add, sub, scale, cross, dot } = vec;

  class Dynamics6Dof {
    constructor(config, opts = {}) {
      this.cfg = config;
      this.d = V.derive(config);
      this.opts = Object.assign({ footFriction: 0.45, contactDamping: 0.4, legYieldStiffness: 4000 }, opts);
      this.actuator = V.Gimbal.createActuator({
        rateLimitDps: this.d.gimbalRateMaxDeg, tau: 1 / (2 * Math.PI * config.tvc.servoBandwidthHz),
        deadbandDeg: config.tvc.deadbandDeg, maxDeg: config.tvc.rangeDeg
      });
      this.buildContacts();
      this.reset({});
    }

    /** body-frame contact points (relative to the gimbal pivot) and their labels */
    buildContacts() {
      const c = this.cfg, g = c.geometry, L = V.LAYOUT, d = this.d;
      const pts = [];
      L.legAnglesDeg.forEach((a, i) => {
        const th = a * DEG;
        pts.push({ name: `foot ${i + 1}`, r: [g.footRadius * Math.cos(th), g.footRadius * Math.sin(th), -g.pivotZ], foot: true, k: g.legAllowLoadN / Math.max(0.005, g.landingStrokeM), stroke: g.landingStrokeM });
      });
      L.podAnglesDeg.forEach((a, i) => {
        const th = a * DEG, r = d.rPodAxis, zb = g.podBottomZ - g.pivotZ;
        pts.push({ name: `pod ${i + 1} bottom`, r: [r * Math.cos(th), r * Math.sin(th), zb], foot: false });
        pts.push({ name: `pod ${i + 1} top`, r: [r * Math.cos(th), r * Math.sin(th), zb + g.podLength], foot: false });
        pts.push({ name: `pod ${i + 1} side`, r: [(r + 0.055) * Math.cos(th), (r + 0.055) * Math.sin(th), zb + g.podLength / 2], foot: false });
      });
      pts.push({ name: 'nozzle', r: [0, 0, -L.nozzleExitBelowPivotM], foot: false });
      this.points = pts;
      this.footCount = L.legAnglesDeg.length;
    }

    reset(init = {}) {
      const c = this.cfg, g = c.geometry, d = this.d;
      this.t = 0;
      this.props = V.massProps(c, d.mProp);
      const tilt = (init.tiltDeg || 0) * DEG, az = (init.tiltAzimuthDeg === undefined ? 35 : init.tiltAzimuthDeg) * DEG;
      this.q = quat.normalize(quat.multiply(quat.fromAxisAngle([Math.cos(az), Math.sin(az), 0], tilt), quat.fromAxisAngle([0, 0, 1], (init.headingDeg || 0) * DEG)));
      this.R = quat.toMatrix(this.q);
      // rest the vehicle on its lowest contact point
      let zmin = Infinity;
      this.points.forEach(pt => { zmin = Math.min(zmin, this.rot(sub(pt.r, this.props.cgBody))[2]); });
      this.cg = [0, 0, -zmin];
      this.vcg = [0, 0, 0];
      this.w = [(init.rateDps || 0) * DEG, (init.rateDps || 0) * DEG * 0.5, 0];
      this.aWorld = [0, 0, 0];
      this.actuator.reset();
      if (init.gimbalFail) { this.actuator.fail[init.gimbalFailAxis || 'yaw'] = true; }
      this.valve = 0; this.throttle = 0; this.thrust = 0; this.engineHealth = 1;
      this.pBottle = c.propellant.bottleBar; this.pLox = 1.0; this.pFuel = 1.0; this.pChamber = 0;
      this.pressOpen = false; this.vented = true;
      this.legYielded = [false, false, false]; this.legLoad = [0, 0, 0];
      this.anchors = [null, null, null];
      this.touchdown = null; this.airborne = false; this.landed = false;
      this.stats = { maxTiltDeg: 0, maxGimbalDeg: 0, maxSpeed: 0, maxAlt: 0, maxAcc: 0, maxLegLoadN: 0, touchdownVz: null, touchdownVx: null, touchdownTiltDeg: null, lateralDriftM: 0, maxRangeM: 0, maxThrottle: 0, minThrottleFly: 1, tLiftoff: null, tTouchdown: null, tipOver: false, crashed: false, maxWindMps: 0 };
      this.noise = V.createNoise(init.seed || 11);
      this.baroBias = 0;
      this.contactsActive = 0;
      this.lastWind = [0, 0, 0];
      this.lastTauB = [0, 0, 0]; this.lastAlpha = [0, 0, 0]; this.lastDragN = 0;
      this.updateDerived();
    }

    /** body -> world rotation of a vector (uses the attitude matrix of this step) */
    rot(rb) {
      const R = this.R;
      return [R[0][0] * rb[0] + R[0][1] * rb[1] + R[0][2] * rb[2], R[1][0] * rb[0] + R[1][1] * rb[1] + R[1][2] * rb[2], R[2][0] * rb[0] + R[2][1] * rb[1] + R[2][2] * rb[2]];
    }
    rotInv(vw) {
      const R = this.R;
      return [R[0][0] * vw[0] + R[1][0] * vw[1] + R[2][0] * vw[2], R[0][1] * vw[0] + R[1][1] * vw[1] + R[2][1] * vw[2], R[0][2] * vw[0] + R[1][2] * vw[1] + R[2][2] * vw[2]];
    }
    /** pivot position and world-frame body rates derived from the cg state */
    updateDerived() {
      this.p = sub(this.cg, this.rot(this.props.cgBody));
      this.wW = this.rot(this.w);
    }

    // ------------------------------------------------------------------ helpers
    tiltRad() { return Math.acos(clamp(this.R[2][2], -1, 1)); }
    tiltDeg() { return this.tiltRad() * RAD; }
    /** height of the lowest foot above the ground (the controller's "altitude") */
    footClearance() {
      const R = this.R, cgB = this.props.cgBody; let zmin = Infinity;
      for (let i = 0; i < this.footCount; i++) {
        const rb = sub(this.points[i].r, cgB);
        zmin = Math.min(zmin, this.cg[2] + R[0][2] * rb[0] + R[1][2] * rb[1] + R[2][2] * rb[2]);
      }
      return zmin;
    }
    /** specific force + body rates the IMU would measure (noisy) */
    imu(noiseScale = 1, biasDps = 0) {
      const f = [this.aWorld[0], this.aWorld[1], this.aWorld[2] + G0];          // specific force in world axes
      const fb = this.rotInv(f);
      const n = this.noise, sg = 0.05 * DEG * noiseScale, sa = 0.03 * noiseScale, b = biasDps * DEG;
      return {
        gx: this.w[0] + b + sg * n.gauss(), gy: this.w[1] + b + sg * n.gauss(), gz: this.w[2] + sg * n.gauss(),
        ax: fb[0] + sa * n.gauss(), ay: fb[1] + sa * n.gauss(), az: fb[2] + sa * n.gauss()
      };
    }
    /** rangefinder: beam along the body axis from the base ring; returns the controller-style altitude */
    range(noiseScale = 1) {
      const L = V.LAYOUT, R = this.R;
      const mz = this.p[2] + R[2][2] * L.rangeMountAbovePivotM;
      const slant = mz / Math.max(0.2, R[2][2]);
      const maxRange = this.cfg.avionics.rangeMaxM || 12;
      const valid = mz > 0 && slant < maxRange && this.tiltRad() < 40 * DEG;
      return { valid, z: slant - 0.30 + (valid ? 0.01 * noiseScale * this.noise.gauss() : 0), slant };
    }
    baro(noiseScale = 1, dt = 0) {
      const g = this.cfg.geometry;
      this.baroBias += 0.02 * noiseScale * Math.sqrt(Math.max(dt, 0)) * this.noise.gauss();
      return this.p[2] - g.pivotZ + this.baroBias + 0.4 * noiseScale * this.noise.gauss();
    }
    sensors(vbat) {
      return { pLoxBar: this.pLox, pFuelBar: this.pFuel, pChamberBar: this.pChamber, vbat, imuOk: true, propRemaining: this.props.mProp };
    }
    feedback() { return this.actuator.feedback(); }
    /** world-frame angular acceleration for a world-frame torque (diagonal body inertia rotated to world) */
    angAccelW(tauW) {
      const ab = this.angAccelB(this.rotInv(tauW));
      return this.rot(ab);
    }
    /** body-frame angular acceleration for a body-frame torque */
    angAccelB(tauB) {
      const I = [this.props.J, this.props.J, this.props.Izz];
      return [tauB[0] / I[0], tauB[1] / I[1], tauB[2] / I[2]];
    }

    // ------------------------------------------------------------------ step
    /**
     * Advance the plant by dt.
     * o   : controller outputs { throttle, gimbalPitchDeg, gimbalYawDeg, loxMain, fuelMain, pressurant }
     * env : { wind:[wx,wy,wz], engineOut:bool, rollTorqueNm:number }
     */
    step(o, env, dt) {
      const c = this.cfg, e = c.engine, pr = c.propellant, g = c.geometry, d = this.d;
      this.t += dt;
      const R = this.R;

      // ---- actuators (the controller commands, the servo executes)
      this.actuator.update(o.gimbalPitchDeg, o.gimbalYawDeg, dt);
      const gp = this.actuator.pitch * DEG, gy = this.actuator.yaw * DEG;

      // ---- feed system: pressurant valve, tank pressures, main valves
      this.pressOpen = !!o.pressurant;
      const wantPress = this.pressOpen && this.pBottle > pr.regulatorBar;
      this.vented = !!(o.ventLox || o.ventFuel);
      const pTarget = wantPress ? Math.min(pr.regulatorBar, this.pBottle * 0.97) : (this.vented ? 1.0 : null);
      if (pTarget !== null) {
        this.pLox += (pTarget - this.pLox) * clamp(dt / 0.4, 0, 1);
        this.pFuel += (pTarget - this.pFuel) * clamp(dt / 0.4, 0, 1);
      }
      const wantValve = (o.loxMain && o.fuelMain) ? 1 : 0;
      this.valve += (wantValve - this.valve) * clamp(dt / 0.08, 0, 1);
      const uCmd = clamp(o.throttle || 0, 0, 1) * this.valve;
      this.throttle += (uCmd - this.throttle) * clamp(dt / e.responseTau, 0, 1);
      this.engineHealth += ((env.engineOut ? 0 : 1) - this.engineHealth) * clamp(dt / 0.05, 0, 1);

      // ---- thrust with ground effect (nozzle exit height above the ground)
      const exitR = this.points[this.points.length - 1].r;
      const hExit = this.p[2] + R[2][2] * exitR[2];
      const ground = hExit > 0 ? 1 + 0.06 * Math.exp(-hExit / (8 * d.de)) : 1;
      const hasProp = this.props.mProp > 1e-4;
      const T = this.thrust = this.throttle * e.thrustN * this.engineHealth * ground * (hasProp ? 1 : 0);
      this.pChamber += (e.pcBar * this.throttle * this.engineHealth * (hasProp ? 1 : 0) - this.pChamber) * clamp(dt / 0.1, 0, 1);
      // propellant burn + bottle pressure (isothermal, ideal gas)
      const mdot = T / (d.isp * G0);
      const burned = Math.min(this.props.mProp, mdot * dt);
      const vExpelled = (d.vLox + d.vFuel) * (1 - (this.props.mProp - burned) / d.mProp);
      this.pBottle = pr.bottleBar * pr.bottleL / (pr.bottleL + Math.max(0, vExpelled));
      this.props = V.massProps(c, this.props.mProp - burned);
      const cgB = this.props.cgBody, lever = this.props.lever, m = this.props.mass;

      // ---- forces (world) about the cg
      let F = [0, 0, -m * G0];
      let tauB = [0, 0, 0];
      if (T > 0) {
        tauB = add(tauB, V.Gimbal.torque(gp, gy, T, lever));
        F = add(F, scale(this.rot(V.Gimbal.thrustDir(gp, gy)), T));
        // misalignment: the thrust line is offset from the pivot by a fixed amount in the body frame
        const eMis = e.misalignmentMm / 1000;
        tauB = add(tauB, [T * eMis * 0.866, T * eMis * 0.5, 0]);
        tauB = add(tauB, [0, 0, (env.rollTorqueNm || 0) * T / e.thrustN]);
      }

      // ---- aerodynamics
      const wind = env.wind || [0, 0, 0];
      this.lastWind = wind;
      const vAir = sub(this.vcg, wind), sAir = Math.hypot(vAir[0], vAir[1], vAir[2]);
      this.lastDragN = 0;
      if (sAir > 0.01) {
        const atm = V.isa((c.mission.siteAltitudeM || 0) + this.p[2]);
        const qd = 0.5 * atm.rho * sAir * sAir;
        const bW = [R[0][2], R[1][2], R[2][2]];
        const cosA = Math.abs(dot(vAir, bW) / sAir);
        const A = g.frontAreaM2 * cosA + g.sideAreaM2 * Math.sqrt(Math.max(0, 1 - cosA * cosA));
        const Fd = scale(vAir, -qd * g.cd * A / sAir);
        this.lastDragN = Math.hypot(Fd[0], Fd[1], Fd[2]);
        F = add(F, Fd);
        // drag acts at the centre of pressure: torque = (r_cp − r_cg) × F_drag (body frame)
        tauB = add(tauB, cross(sub([0, 0, g.cpZ - g.pivotZ], cgB), this.rotInv(Fd)));
      }

      // ---- ground contact: spring-damper normal force per point (explicit, symplectic) plus
      //      anchor-point friction on the feet: a tangential spring-damper that remembers where
      //      the foot touched down, clamped to the Coulomb cone μ·Fn. This gives a static hold
      //      with no creep and needs no velocity projection (whose sub-step limit cycle would
      //      otherwise show up as a false gyro rate on the pad).
      let active = 0;
      let tauContactW = [0, 0, 0];
      const mu = this.opts.footFriction;
      for (let i = 0; i < this.points.length; i++) {
        const pt = this.points[i];
        const rb = sub(pt.r, cgB), rbW = this.rot(rb), rw = add(this.cg, rbW);
        if (rw[2] >= 0) { if (pt.foot) { this.legLoad[i] = 0; this.anchors[i] = null; } continue; }
        const vel = add(this.vcg, cross(this.wW, rbW));
        const pen = -rw[2];
        const k = pt.foot ? (this.legYielded[i] ? this.opts.legYieldStiffness : pt.k) : 3e4;
        let Fn = k * pen - this.opts.contactDamping * 2 * Math.sqrt(k * m / 3) * vel[2];
        if (pt.foot && !this.legYielded[i] && Fn > g.legAllowLoadN) {
          this.legYielded[i] = true;                      // leg tube buckled: soft, permanent
          this.stats.crashed = true;
        }
        if (Fn < 0) Fn = 0;
        if (pt.foot) this.legLoad[i] = Fn;
        if (Fn <= 0) continue;
        active++;
        let Fc = [0, 0, Fn];
        if (pt.foot) {
          if (!this.anchors[i]) this.anchors[i] = { x: rw[0], y: rw[1] };
          const a = this.anchors[i];
          // tangential spring-damper per foot. Stiffness is limited by the small yaw inertia
          // (Izz ≈ 0.08 kg·m²) at the 400 Hz explicit step: ω_yaw·dt must stay ≪ 2. The static
          // deflection under the pad wind load is still only ~0.1 mm.
          const kT = 1000 * Math.pow(0.0025 / dt, 2), cT = 20 * (0.0025 / dt);
          let fx = -kT * (rw[0] - a.x) - cT * vel[0];
          let fy = -kT * (rw[1] - a.y) - cT * vel[1];
          const fMax = mu * Fn, fMag = Math.hypot(fx, fy);
          if (fMag > fMax) {                                             // sliding: clamp to the cone, drag the anchor
            const r = fMax / fMag; fx *= r; fy *= r;
            a.x = rw[0] + fx / kT; a.y = rw[1] + fy / kT;
          }
          Fc = [fx, fy, Fn];
        }
        tauContactW = add(tauContactW, cross(rbW, Fc));
        F = add(F, Fc);
      }
      this.contactsActive = active;
      tauB = add(tauB, this.rotInv(tauContactW));

      // ---- integrate (semi-implicit Euler) with Euler's equation in the body frame
      const acc = scale(F, 1 / m);
      const I = [this.props.J, this.props.J, this.props.Izz];
      const gyro = cross(this.w, [I[0] * this.w[0], I[1] * this.w[1], I[2] * this.w[2]]);
      const alpha = this.angAccelB(sub(tauB, gyro));
      this.aWorld = acc; this.lastTauB = tauB; this.lastAlpha = alpha;
      this.vcg = add(this.vcg, scale(acc, dt));
      this.cg = add(this.cg, scale(this.vcg, dt));
      this.w = add(this.w, scale(alpha, dt));
      this.q = quat.normalize(quat.multiply(this.q, quat.fromSmallRotation(scale(this.w, dt))));
      this.R = quat.toMatrix(this.q);
      this.updateDerived();

      // ---- bookkeeping
      const st = this.stats, alt = this.footClearance(), sp = Math.hypot(this.vcg[0], this.vcg[1], this.vcg[2]);
      st.maxTiltDeg = Math.max(st.maxTiltDeg, this.tiltDeg());
      st.maxGimbalDeg = Math.max(st.maxGimbalDeg, Math.abs(this.actuator.pitch), Math.abs(this.actuator.yaw));
      st.maxSpeed = Math.max(st.maxSpeed, sp);
      st.maxAlt = Math.max(st.maxAlt, alt);
      st.maxAcc = Math.max(st.maxAcc, Math.hypot(acc[0], acc[1], acc[2]));
      st.maxLegLoadN = Math.max(st.maxLegLoadN, ...this.legLoad);
      st.maxRangeM = Math.max(st.maxRangeM, Math.hypot(this.p[0], this.p[1]));
      st.maxWindMps = Math.max(st.maxWindMps, Math.hypot(wind[0], wind[1]));
      if (this.airborne && this.thrust > 0.5 * e.thrustN * e.minThrottle) { st.maxThrottle = Math.max(st.maxThrottle, this.throttle); st.minThrottleFly = Math.min(st.minThrottleFly, this.throttle); }
      if (!this.airborne && alt > 0.05) { this.airborne = true; st.tLiftoff = this.t; }
      if (this.airborne && !this.touchdown && active > 0) {
        this.touchdown = { t: this.t, vz: this.vcg[2], vx: Math.hypot(this.vcg[0], this.vcg[1]), tilt: this.tiltDeg() };
        st.touchdownVz = this.vcg[2]; st.touchdownVx = Math.hypot(this.vcg[0], this.vcg[1]); st.touchdownTiltDeg = this.tiltDeg(); st.tTouchdown = this.t;
      }
      if (this.touchdown && this.airborne && active > 0 && this.t - this.touchdown.t > 1.5 && sp < 0.2) {
        this.landed = true;
        st.lateralDriftM = Math.hypot(this.p[0], this.p[1]);
        st.tipOver = this.tiltDeg() > 25;
      }
      return this;
    }
  }
  V.Dynamics6Dof = Dynamics6Dof;
})(typeof window !== 'undefined' ? window : globalThis);
