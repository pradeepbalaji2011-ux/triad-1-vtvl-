/* =====================================================================
 * estimator.js — JavaScript port of firmware/estimator.cpp (same equations,
 * same order of operations) so the browser simulator runs the flight code.
 *   Attitude : quaternion complementary filter (gyro integration + gravity
 *              correction with an accelerometer trust factor + gyro bias)
 *   Altitude : 2-state Kalman filter [z, vz], rangefinder or barometer updates
 *   Lateral  : dead-reckoned velocity with an optional position update
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const { G0, quat, clamp } = V;

  class Estimator {
    constructor(cfg = {}) {
      this.cfg = Object.assign({ kpAcc: 2.0, kiAcc: 0.5, tauBias: 1.5, sigmaRange: 0.02, sigmaBaro: 0.40, qZ: 0.05, qV: 0.5, leakLat: 0.02 }, cfg);
      this.begin();
    }
    begin() {
      this.s = {
        q: [1, 0, 0, 0], z: 0, vz: 0, vx: 0, vy: 0, x: 0, y: 0, tilt: 0, roll: 0,
        gyroBias: [0, 0, 0], accTrust: 1, aWorld: [0, 0, 0], attValid: false, static: false
      };
      this.P = [[1, 0], [0, 1]];
      this.Pw = [[1, 0], [0, 1]];
      this.Pn = [[1, 0], [0, 1]];
    }
    /**
     * Attitude: integrate the gyro, correct with the thrust-compensated gravity direction.
     * thrust (optional): { acc: T/m [m/s²], pitch, yaw: gimbal angles [rad] } — the accelerometer
     * measures specific force a − g; subtracting the thrust along the gimbaled body axis leaves
     * gravity. Without it a tilted thrust vector reads as "up" and hides the tilt the controller
     * must remove (the classic TVC accelerometer pitfall). acc = 0 on the bench / engine-out.
     * Every loop.
     */
    predict(imu, dt, thrust) {
      if (dt <= 0 || dt > 0.1) return;
      const s = this.s, c = this.cfg;
      // ---- 1. gyro integration (bias removed)
      const wx = imu.gx - s.gyroBias[0], wy = imu.gy - s.gyroBias[1], wz = imu.gz - s.gyroBias[2];
      s.q = quat.normalize(quat.multiply(s.q, [1, 0.5 * wx * dt, 0.5 * wy * dt, 0.5 * wz * dt]));
      // ---- 2. gravity-direction correction (accelerometer with thrust compensation)
      let fx = imu.ax, fy = imu.ay, fz = imu.az;
      if (thrust && thrust.acc > 0.5) {
        const d = V.Gimbal.thrustDir(thrust.pitch || 0, thrust.yaw || 0);
        fx -= thrust.acc * d[0]; fy -= thrust.acc * d[1]; fz -= thrust.acc * d[2];
      }
      const amag = Math.hypot(fx, fy, fz);
      // trust the residual only when its magnitude is close to 1 g (free fall, engine-out or a
      // wrong thrust estimate fade the correction out instead of injecting a false direction)
      const trust = 1 - clamp(Math.abs(amag - G0) / (0.5 * G0), 0, 1);
      s.accTrust = trust;
      if (amag > 0.1) {
        const upPred = quat.rotateInv(s.q, [0, 0, 1]);           // world up in body frame
        const inv = 1 / amag;
        const upMeas = [fx * inv, fy * inv, fz * inv];
        // rotation vector (body) rotating the predicted up onto the measured up
        const ex = upMeas[1] * upPred[2] - upMeas[2] * upPred[1];
        const ey = upMeas[2] * upPred[0] - upMeas[0] * upPred[2];
        const ez = upMeas[0] * upPred[1] - upMeas[1] * upPred[0];
        const k = c.kpAcc * trust * dt;
        s.q = quat.normalize(quat.multiply(s.q, [1, 0.5 * k * ex, 0.5 * k * ey, 0.5 * k * ez]));
        // gyro bias: a persistent correction means the gyro is biased. The correction vector err
        // points AGAINST the uncompensated bias, so the estimate moves opposite to it.
        const kb = c.kiAcc * trust * dt;
        s.gyroBias[0] -= kb * ex; s.gyroBias[1] -= kb * ey; s.gyroBias[2] -= kb * ez;
      }
      // ---- 2b. static gyro calibration (pre-flight, on the pad)
      // Engine off, accelerometer trusted and no rotation: the gyro is reading its own bias
      // directly, so average it instead of inferring it slowly (and noisily) from the attitude
      // error. Converges in ~3·tauBias; the arming checklist waits for this to settle.
      const corrRate = Math.hypot(imu.gx - s.gyroBias[0], imu.gy - s.gyroBias[1], imu.gz - s.gyroBias[2]) * (180 / Math.PI);
      s.static = !(thrust && thrust.acc > 0.5) && trust > 0.95 && corrRate < 3;
      if (s.static) {
        const a = Math.min(1, dt / c.tauBias);
        for (let i = 0; i < 3; i++) s.gyroBias[i] += ((i === 0 ? imu.gx : i === 1 ? imu.gy : imu.gz) - s.gyroBias[i]) * a;
      }
      // ---- 3. derived
      const zb = quat.rotate(s.q, [0, 0, 1]);
      s.tilt = Math.acos(clamp(zb[2], -1, 1));
      const xb = quat.rotate(s.q, [1, 0, 0]);
      s.roll = Math.atan2(xb[1], xb[0]);
      const aw = quat.rotate(s.q, [imu.ax, imu.ay, imu.az]);
      s.aWorld = [aw[0], aw[1], aw[2] - G0];
      s.attValid = true;
    }
    propagateVertical(azWorld, dt) {
      const s = this.s, P = this.P, c = this.cfg;
      s.z += s.vz * dt + 0.5 * azWorld * dt * dt;
      s.vz += azWorld * dt;
      const p00 = P[0][0], p01 = P[0][1], p10 = P[1][0], p11 = P[1][1];
      P[0][0] = p00 + dt * (p10 + p01) + dt * dt * p11 + c.qZ * dt;
      P[0][1] = p01 + dt * p11;
      P[1][0] = p10 + dt * p11;
      P[1][1] = p11 + c.qV * dt;
    }
    updateVertical(zMeas, fromRange) {
      const s = this.s, P = this.P, c = this.cfg;
      const sig = fromRange ? c.sigmaRange : c.sigmaBaro;
      const r = sig * sig;
      const sv = P[0][0] + r;
      const k0 = P[0][0] / sv, k1 = P[1][0] / sv;
      const y = zMeas - s.z;
      s.z += k0 * y; s.vz += k1 * y;
      P[1][1] -= k1 * P[0][1];
      P[1][0] = P[0][1] = P[0][1] * (1 - k0);
      P[0][0] *= (1 - k0);
    }
    propagateLateral(axWorld, ayWorld, dt) {
      const s = this.s, leak = 1 - this.cfg.leakLat * dt;
      s.vx = s.vx * leak + axWorld * dt;
      s.vy = s.vy * leak + ayWorld * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
    }
    updateLateral(gps) {
      if (!gps || !gps.valid) return;
      const s = this.s;
      [[this.Pw, 'x', 'vx', gps.x], [this.Pn, 'y', 'vy', gps.y]].forEach(([P, kx, kv, m]) => {
        const sv = P[0][0] + gps.var;
        const k0 = P[0][0] / sv, k1 = P[1][0] / sv;
        const y = m - s[kx];
        s[kx] += k0 * y; s[kv] += k1 * y;
        P[1][1] -= k1 * P[0][1];
        P[1][0] = P[0][1] = P[0][1] * (1 - k0);
        P[0][0] *= (1 - k0);
      });
    }
    zeroAltitude(z = 0) {
      this.s.z = z; this.s.vz = 0;
      this.P = [[0.01, 0], [0, 0.01]];
    }
  }
  V.Estimator = Estimator;
})(typeof window !== 'undefined' ? window : globalThis);
