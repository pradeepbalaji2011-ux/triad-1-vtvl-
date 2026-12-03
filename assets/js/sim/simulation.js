/* =====================================================================
 * simulation.js — the flight runner.
 *
 * It wires the three pieces exactly like the bench and the real vehicle:
 *
 *   plant (6-DOF) ── sensors at firmware rates ──► controller (port of the C++ firmware)
 *        ▲                                            │ throttle, gimbal, valves
 *        └────────────────── actuator + environment ◄──┘
 *
 *   sensor schedule (same as main.cpp):  IMU 400 Hz · rangefinder 100 Hz · baro 50 Hz · GPS 5 Hz
 *   control loop:                         400 Hz, fixed step (semi-implicit Euler plant)
 *   logging:                              50 Hz samples for the plots
 *
 * Scenario presets (V.SCENARIOS) only change run parameters, controller gains or
 * mission values — the control code itself is never modified for a scenario.
 *
 * Bench / HIL mode: the plant is replaced by an externally supplied attitude
 * (mouse-driven tilt board, phone orientation or the live simulator) and the
 * controller runs in its BENCH state, producing gimbal commands from that
 * attitude. Nothing is ever fired in bench mode.
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const { clamp, DEG, RAD, G0, deepClone, quat } = V;

  // ------------------------------------------------------------------ scenarios
  const BASE = {
    windMps: 2, gustMps: 0, gustAtS: 9, turbulence: 0.2, noiseScale: 1, imuBiasDps: 0.2,
    gimbalFail: false, gimbalFailAxis: 'yaw', engineOutAtS: 0, rollTorqueNm: 0,
    initialTiltDeg: 0, initialRateDps: 0, thrustScale: 1, massScale: 1, posHold: false
  };
  /**
   * Each scenario = a set of run parameters plus optional overrides:
   *   config : design defaults (same paths as the Parameters page), e.g. 'mission.descentRateMps'
   *   ctrl   : controller constants (zTouchdown, vLandMax, aBrake, gains …)
   *   expect : what the run is meant to demonstrate (used by the verification panel)
   */
  V.SCENARIOS = [
    {
      id: 'nominal', name: 'Nominal hover', expect: 'PASS',
      desc: 'Light breeze, no gust. Pressurise → ignite → climb to the hover altitude → hold → propulsive landing.',
      params: Object.assign({}, BASE)
    },
    {
      id: 'gust', name: 'Wind gust', expect: 'PASS',
      desc: '5 m/s steady wind with a 9 m/s "1 − cos" gust 9 s after launch, plus turbulence. The attitude loop has to work for its living.',
      params: Object.assign({}, BASE, { windMps: 5, gustMps: 9, gustAtS: 9, turbulence: 0.5 })
    },
    {
      id: 'engineout', name: 'Engine-out abort', expect: 'FAIL',
      desc: 'Chamber pressure collapses shortly after liftoff. The CHAMBER_LOSS failsafe must latch an abort; the vehicle falls back onto its legs.',
      params: Object.assign({}, BASE, { windMps: 1, turbulence: 0.1, engineOutAtS: 1.6 })
    },
    {
      id: 'hard', name: 'Hard landing', expect: 'WARN',
      desc: 'Mis-tuned touchdown logic: the controller declares touchdown at 0.5 m with up to 2.5 m/s sink, cuts the engine and drops the vehicle. Leg loads are checked.',
      params: Object.assign({}, BASE, { windMps: 1, turbulence: 0.1 }),
      config: { 'mission.descentRateMps': 2.0 },
      ctrl: { zTouchdown: 0.5, vLandMax: 2.5, aBrake: 4 }
    },
    {
      id: 'overshoot', name: 'Overshoot', expect: 'WARN',
      desc: 'Aggressive altitude gain with far too little damping: the vehicle overshoots the target altitude and oscillates.',
      params: Object.assign({}, BASE),
      ctrl: { kpz: 2.5, kvAlt: 1.0, kiAlt: 0 }
    },
    {
      id: 'gimbaljam', name: 'Gimbal jam', expect: 'FAIL',
      desc: 'The yaw actuator is stuck and the vehicle leaves the pad tilted. The attitude loop cannot hold the yaw plane: TILT abort and a fall.',
      params: Object.assign({}, BASE, { gimbalFail: true, gimbalFailAxis: 'yaw', initialTiltDeg: 1.5 })
    }
  ];

  const RESET_KEYS = ['scenario', 'thrustScale', 'massScale', 'initialTiltDeg', 'initialRateDps', 'gimbalFail', 'gimbalFailAxis', 'posHold'];
  const WIND_KEYS = ['windMps', 'gustMps', 'gustAtS', 'turbulence'];

  class Simulation {
    constructor(baseConfig) {
      this.baseConfig = baseConfig || null;       // node tests pass a config; the browser reads V.store
      this.params = Object.assign({}, deepClone(V.SIM_DEFAULTS || BASE), { scenario: 'nominal', speed: 1, night: true });
      this.listeners = new Set();
      this.mode = 'flight';
      this.bench = { q: [1, 0, 0, 0], rates: [0, 0, 0], leanXDeg: 0, leanYDeg: 0 };
      this.dt = 1 / 400;
      this.padHoldS = 6;                         // s on the pad before arming (gyro-bias convergence)
      this.reset();
    }

    on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    emit(type, data) { this.listeners.forEach(fn => { try { fn(type, data, this); } catch (e) { console.error('sim listener', e); } }); }

    designConfig() {
      const cfg = deepClone(this.baseConfig || (V.store ? V.store.config() : V.DEFAULT_CONFIG));
      return cfg;
    }

    /** (re)build controller and plant from the design config + run parameters */
    reset(params) {
      if (params) Object.assign(this.params, params);
      const p = this.params;
      const sc = V.SCENARIOS.find(s => s.id === p.scenario) || V.SCENARIOS[0];
      if (this._scenarioApplied !== sc.id) {                  // a newly selected preset resets the run parameters
        Object.assign(p, sc.params);
        this._scenarioApplied = sc.id;
      }
      const cfg = this.designConfig();
      if (sc.config) Object.keys(sc.config).forEach(k => V.setPath(cfg, k, sc.config[k]));
      cfg.engine.thrustN *= p.thrustScale;                         // "what if" sliders (require a reset)
      cfg.masses.scale = (cfg.masses.scale || 1) * p.massScale;
      this.cfg = cfg;
      this.d = V.derive(cfg);
      this.scenario = sc;

      this.ctrl = new V.Controller(V.controllerConfigFrom(cfg));
      if (sc.ctrl) Object.assign(this.ctrl.cfg, sc.ctrl);
      this.ctrl.cfg.positionHold = !!p.posHold;

      this.plant = new V.Dynamics6Dof(cfg);
      this.plant.reset({ tiltDeg: p.initialTiltDeg, rateDps: 0, gimbalFail: p.gimbalFail, gimbalFailAxis: p.gimbalFailAxis, seed: 11 });
      this.makeWind();

      this.t = 0; this.stepCount = 0; this.tIgn = null;
      this.log = []; this.events = [];
      this.running = false; this.done = false;
      this.armed = false; this.launchRequested = false; this.padTimer = 0;
      this.rateInjected = false; this.engineOutAnnounced = false;
      this.yieldSeen = [false, false, false];
      this.hoverSq = 0; this.hoverN = 0;
      this.battery = { frac: 1, vbat: 0, mahUsed: 0, amps: 0 };
      this.battery.vbat = this.voltage(0);
      this.flagsSeen = 0; this.lastState = this.ctrl.out().state;
      this.windNow = [0, 0, 0]; this.gps = { valid: false, x: 0, y: 0, var: 0.09 };
      if (this.mode === 'bench') this.ctrl.enterBench();
      this.emit('reset');
    }

    makeWind() {
      const p = this.params;
      this.wind = V.createWind({ windMps: p.windMps, gustMps: p.gustMps, gustAtS: p.gustAtS, gustDurationS: 3, turbulence: p.turbulence, seed: 7 });
    }

    /** change run parameters; vehicle/initial-condition changes rebuild the run */
    setParams(obj, opts) {
      const auto = !opts || opts.reset !== false;
      let needReset = false, windChanged = false;
      Object.keys(obj).forEach(k => {
        if (obj[k] === this.params[k]) return;
        if (RESET_KEYS.indexOf(k) >= 0) needReset = true;
        if (WIND_KEYS.indexOf(k) >= 0) windChanged = true;
        this.params[k] = obj[k];
      });
      if (this.ctrl) this.ctrl.cfg.positionHold = !!this.params.posHold;
      if (needReset && auto) { this.reset(); return; }
      if (windChanged || !this.wind) this.makeWind();
    }
    /** live gain change (the tuning sliders) — no reset needed */
    setGain(name, value) { this.ctrl.cfg[name] = value; }
    setScenario(id) { this.setParams({ scenario: id }); }

    // ---------------------------------------------------------------- commands
    /**
     * One-click start. The flight computer runs on the pad for `padHoldS` seconds first
     * (engine off, accelerometer trusted → the gyro-bias estimate converges: the pre-flight
     * calibration the real checklist waits for), then the vehicle is armed and launched.
     */
    start() {
      if (this.done) this.reset();
      this.launchRequested = true; this.padTimer = 0; this.running = true;
    }
    /** skip the pad hold (the "Arm" button) */
    armNow() { this.padTimer = this.padHoldS; this.arm(true); }
    pause() { this.running = false; }
    resume() { if (!this.done) this.running = true; }
    arm(on) {
      this.armed = !!on; this.ctrl.cmdArm(this.armed);
      if (!on) this.launchRequested = false;
    }
    /** the request is latched here and handed to the controller once the state is ARMED
     *  (the firmware ignores a launch command in any other state, exactly like the real GCS) */
    launch() {
      this.launchRequested = true;
      if (this.ctrl.out().state === V.ST.ARMED) this.ctrl.cmdLaunch();
    }
    abort() { this.ctrl.cmdAbort(); }

    enterBench() {
      this.mode = 'bench'; this.running = true; this.done = false;
      this.ctrl.enterBench();
    }
    exitBench() { this.mode = 'flight'; this.ctrl.exitBench(); }
    /** bench attitude: lean of the body axis toward world x / y (deg) and body rates (rad/s) */
    setBenchLean(leanXDeg, leanYDeg, rates) {
      this.bench.leanXDeg = leanXDeg; this.bench.leanYDeg = leanYDeg;
      this.bench.q = V.benchQuaternion(leanXDeg, leanYDeg);
      this.bench.rates = rates || [0, 0, 0];
    }
    setBenchQuaternion(q, rates) { this.bench.q = quat.normalize(q.slice()); this.bench.rates = rates || [0, 0, 0]; }

    // ---------------------------------------------------------------- battery
    /** 2S–6S LiPo estimate: open-circuit curve + resistive sag (an ESTIMATE for the budget page) */
    voltage(amps) {
      const e = this.cfg.electrical, f = this.battery ? this.battery.frac : 1;
      const vCell = 3.3 + 0.9 * Math.sqrt(clamp(f, 0, 1));
      return Math.max(0.5, e.cellsS * (vCell - 0.06 * amps));
    }
    updateBattery(o, dt) {
      const e = this.cfg.electrical, L = e.loads, b = this.battery;
      let amps = L.fc + L.sensors + L.radioRx + L.gps + 0.5 * L.radioTx + L.servoCount * L.servoEachAvg;
      // valves draw current only while moving: detect a changed commanded state
      ['pressurant', 'loxMain', 'fuelMain', 'ventLox', 'ventFuel'].forEach(k => {
        if (this._valveState === undefined) this._valveState = {};
        if (this._valveState[k] !== !!o[k]) { this._valveState[k] = !!o[k]; this._valveTimer = (this._valveTimer || 0) + L.valveMoveS; }
      });
      if (this._valveTimer > 0) { amps += L.valveEach; this._valveTimer -= dt; }
      if (o.igniter) amps += L.igniter;
      b.amps = amps;
      b.mahUsed += amps * dt / 3.6;
      b.frac = clamp(1 - b.mahUsed / e.capacitymAh, 0, 1);
      b.vbat = this.voltage(amps);
    }

    // ---------------------------------------------------------------- one 400 Hz step
    step() {
      if (this.done) return;
      const dt = this.dt, c = this.ctrl, pl = this.plant, p = this.params, o = c.out();
      if (this.mode === 'bench') { this.stepBench(); return; }
      const k = this.stepCount;

      // ---- sensors at the firmware rates
      const imu = pl.imu(p.noiseScale, p.imuBiasDps);
      const rangeDue = k % 4 === 0;
      const rg = rangeDue ? pl.range(p.noiseScale) : null;
      const baroDue = k % 8 === 0;
      const zBaro = baroDue ? pl.baro(p.noiseScale, dt * 8) : 0;
      let gps = null;
      if (c.cfg.positionHold && k % 80 === 0) {
        const n = pl.noise, s = 0.3 * p.noiseScale;
        this.gps = { valid: true, x: pl.cg[0] + s * n.gauss(), y: pl.cg[1] + s * n.gauss(), var: 0.09 };
        gps = this.gps;
      }
      const s = pl.sensors(this.battery.vbat);
      if (this.launchRequested && !this.armed && o.state === V.ST.SAFE) {
        this.padTimer += dt;
        if (this.padTimer >= this.padHoldS) { this.arm(true); this.pushEvent('pad', 'Pad hold complete — arming'); }
      }
      if (this.launchRequested && o.state === V.ST.ARMED) c.cmdLaunch();
      c.update(imu, s, pl.feedback(), gps, rangeDue && rg.valid, rg ? rg.z : 0, baroDue, zBaro, dt);
      if (this.launchRequested && o.state !== V.ST.ARMED && o.state !== V.ST.SAFE) this.launchRequested = false;

      // ---- mission bookkeeping
      if (o.state === V.ST.IGNITION && this.tIgn === null) { this.tIgn = this.t; this.emit('ignition'); }
      if (pl.airborne && !this.rateInjected) {
        if (p.initialRateDps) pl.w = [p.initialRateDps * DEG, 0.5 * p.initialRateDps * DEG, 0];
        this.rateInjected = true;
        this.emit('liftoff');
      }
      const rel = this.tIgn === null ? -1 : this.t - this.tIgn;
      const engineOut = p.engineOutAtS > 0 && rel >= p.engineOutAtS;
      if (engineOut && !this.engineOutAnnounced) { this.engineOutAnnounced = true; this.pushEvent('engineout', 'Engine out (chamber pressure lost)'); }

      // ---- plant
      const wind = this.wind.at(this.t, dt);
      this.windNow = wind;
      pl.step(o, { wind, engineOut, rollTorqueNm: p.rollTorqueNm }, dt);
      this.t = pl.t; this.stepCount++;
      this.updateBattery(o, dt);
      this.track();
      if (k % 8 === 0) this.log.push(this.sample());
      if (this.finished()) { this.done = true; this.running = false; this.pushEvent('done', pl.landed ? 'Run complete' : 'Run ended'); this.emit('done', this.result()); }
    }

    /** controller running against an externally supplied attitude (HIL tilt board) */
    stepBench() {
      const c = this.ctrl, dt = this.dt, b = this.bench;
      const R = quat.toMatrix(b.q);
      const imu = { gx: b.rates[0], gy: b.rates[1], gz: b.rates[2], ax: R[2][0] * G0, ay: R[2][1] * G0, az: R[2][2] * G0 };
      const s = { pLoxBar: 20, pFuelBar: 20, pChamberBar: 0, vbat: this.battery.vbat, imuOk: true, propRemaining: this.d.mProp };
      const o = c.out();
      c.update(imu, s, { pitch: o.gimbalPitchDeg, yaw: o.gimbalYawDeg }, null, false, 0, false, 0, dt);
      this.t += dt; this.stepCount++;
      this.updateBattery(o, dt);
      if (this.stepCount % 8 === 0) this.log.push(this.sample());
      if (this.log.length > 6000) this.log.shift();
    }

    pushEvent(type, text) {
      this.events.push({ t: this.t, type, text });
      this.emit('event', { t: this.t, type, text });
    }

    track() {
      const o = this.ctrl.out(), pl = this.plant;
      if (o.state !== this.lastState) {
        this.lastState = o.state;
        this.pushEvent('state', V.ST_NAMES[o.state]);
      }
      const newFlags = o.flags & ~this.flagsSeen;
      if (newFlags) {
        this.flagsSeen |= o.flags;
        Object.keys(V.FS).forEach(name => {
          if (newFlags & V.FS[name]) this.pushEvent('flag', `Failsafe: ${V.FS_NAMES[V.FS[name]] || name}`);
        });
      }
      pl.legYielded.forEach((y, i) => { if (y && !this.yieldSeen[i]) { this.yieldSeen[i] = true; this.pushEvent('yield', `Leg ${i + 1} tube buckled (load above allowable)`); } });
      if (o.state === V.ST.HOVER) {
        const dz = pl.footClearance() - this.ctrl.cfg.hoverAltM;
        this.hoverSq += dz * dz; this.hoverN++;
      }
    }

    finished() {
      const pl = this.plant, st = this.ctrl.out().state;
      if (pl.landed && (st === V.ST.SAFE || st === V.ST.ABORT)) return true;
      if (this.t > 150) return true;
      return false;
    }

    /** 50 Hz log sample for the plots and the ground station */
    sample() {
      const o = this.ctrl.out(), pl = this.plant, e = this.ctrl.estimator().s;
      return {
        t: this.t, alt: pl.footClearance(), vz: pl.vcg[2], vx: pl.vcg[0], vy: pl.vcg[1], x: pl.cg[0], y: pl.cg[1],
        tilt: pl.tiltDeg(), gp: pl.actuator.pitch, gy: pl.actuator.yaw, gpCmd: o.gimbalPitchDeg, gyCmd: o.gimbalYawDeg,
        thrust: pl.thrust, throttle: pl.throttle, prop: pl.props.mProp, state: o.state, flags: o.flags,
        wind: Math.hypot(this.windNow[0], this.windNow[1]), zEst: e.z, vzEst: e.vz, tiltEst: e.tilt * RAD,
        vCmd: o.vCmd, accCmd: o.accCmd, pChamber: pl.pChamber, vbat: this.battery.vbat,
        roll: e.roll * RAD, pLox: pl.pLox, pFuel: pl.pFuel
      };
    }

    /** summary used by the verification panel, the HUD and the readiness score */
    result() {
      const pl = this.plant, s = pl.stats, o = this.ctrl.out(), FS = V.FS;
      const abortFlags = o.flags & ~FS.PROP_LOW;
      return {
        completed: this.done, landed: pl.landed, crashed: s.crashed, tipOver: s.tipOver,
        aborted: abortFlags !== 0, flags: o.flags, abortNames: Object.keys(FS).filter(n => abortFlags & FS[n]).map(n => V.FS_NAMES[FS[n]] || n),
        state: o.state, stateName: V.ST_NAMES[o.state], t: this.t,
        maxTiltDeg: s.maxTiltDeg, maxGimbalDeg: s.maxGimbalDeg, maxAlt: s.maxAlt, maxSpeed: s.maxSpeed,
        touchdownVz: s.touchdownVz, touchdownVx: s.touchdownVx, touchdownTiltDeg: s.touchdownTiltDeg,
        maxLegLoadN: s.maxLegLoadN, legsYielded: pl.legYielded.filter(Boolean).length,
        lateralDriftM: s.lateralDriftM, maxWindMps: s.maxWindMps, maxThrottle: s.maxThrottle, minThrottleFly: s.minThrottleFly,
        propUsed: this.d.mProp - pl.props.mProp, hoverRmsM: this.hoverN ? Math.sqrt(this.hoverSq / this.hoverN) : null,
        tIgnition: this.tIgn, tLiftoff: s.tLiftoff, tTouchdown: s.tTouchdown, mahUsed: this.battery.mahUsed
      };
    }

    /** advance by real time at the run speed (called from the animation loop) */
    advance(dtReal) {
      if (!this.running || this.done) return;
      const speed = clamp(this.params.speed || 1, 0.1, 8);
      let n = Math.round(dtReal * speed * 400);
      n = Math.min(n, 2000);                                   // never let one frame spiral
      for (let i = 0; i < n; i++) this.step();
    }
  }
  V.Simulation = Simulation;

  /** quaternion for a body whose axis leans toward world +x by leanX and +y by leanY (deg) */
  V.benchQuaternion = function (leanXDeg, leanYDeg) {
    const a = leanXDeg * DEG / 2, b = -leanYDeg * DEG / 2;
    const qy = [Math.cos(a), 0, Math.sin(a), 0];               // rotation about +y: z_b -> +x
    const qx = [Math.cos(b), Math.sin(b), 0, 0];               // rotation about x by −leanY: z_b -> +y
    return quat.normalize(quat.multiply(qy, qx));
  };
  const FS_NAMES = V.FS_NAMES;
})(typeof window !== 'undefined' ? window : globalThis);
