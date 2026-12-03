/* =====================================================================
 * gimbal.js — gimbal ↔ actuator kinematics (port of firmware/actuators.cpp)
 * and the actuator model used by the simulator (rate limit, lag, deadband,
 * failure injection). Thrust-direction convention (identical in the C++ test
 * harness and the 6-DOF model):  dir_b = Ry(dp) · Rx(dy) · ẑ
 *   dir_b ≈ [ dp, −dy, 1 ]   →   τ_x = −T·L·dy ,  τ_y = −T·L·dp
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const { DEG, RAD, clamp } = V;

  const Gimbal = {
    /** nozzle gimbal angle (deg) -> servo horn angle (deg): x = r_h·sin(φ) = l_n·sin(δ) */
    toServoDeg(deltaDeg, hornRmm, leverMm) {
      const s = (leverMm / hornRmm) * Math.sin(deltaDeg * DEG);
      return Math.asin(clamp(s, -1, 1)) * RAD;
    },
    /** servo horn angle (deg) -> nozzle gimbal angle (deg) */
    toGimbalDeg(phiDeg, hornRmm, leverMm) {
      const s = Math.sin(phiDeg * DEG) / (leverMm / hornRmm);
      return Math.asin(clamp(s, -1, 1)) * RAD;
    },
    /** thrust unit vector in the body frame for pitch (dp) and yaw (dy) gimbal angles, radians */
    thrustDir(dp, dy) {
      const cdp = Math.cos(dp), sdp = Math.sin(dp), cdy = Math.cos(dy), sdy = Math.sin(dy);
      return [sdp * cdy, -sdy, cdp * cdy];
    },
    /** torque about the gimbal pivot axes in the body frame: r=(0,0,−L) × T·dir
     *  → τ_x = +T·L·dir_y = −T·L·sin(yaw),  τ_y = −T·L·dir_x = −T·L·sin(pitch)·cos(yaw) */
    torque(dp, dy, T, L) {
      const d = Gimbal.thrustDir(dp, dy);
      return [T * L * d[1], -T * L * d[0], 0];
    },
    /**
     * Simulated actuator (mirrors Actuators::apply): rate limit + first-order lag + deadband.
     * fail: { pitch, yaw } — a failed axis is frozen at its current angle.
     */
    createActuator(cfg) {
      return {
        pitch: 0, yaw: 0,
        rateLimit: cfg.rateLimitDps || 200,
        tau: cfg.tau || 0.02,
        deadband: cfg.deadbandDeg || 0.1,
        maxDeg: cfg.maxDeg || 6,
        fail: { pitch: false, yaw: false },
        update(cmdPitchDeg, cmdYawDeg, dt) {
          const step = (a, cmd) => {
            const target = clamp(cmd, -this.maxDeg, this.maxDeg);
            const maxStep = this.rateLimit * dt;
            const desired = a + clamp(target - a, -maxStep, maxStep);
            return a + (desired - a) * clamp(dt / this.tau, 0, 1);
          };
          if (!this.fail.pitch) this.pitch = step(this.pitch, cmdPitchDeg);
          if (!this.fail.yaw) this.yaw = step(this.yaw, cmdYawDeg);
          return this;
        },
        /** what the controller sees as actuator feedback (servo deadband applied) */
        feedback() {
          const q = a => (Math.abs(a) < this.deadband ? 0 : a);
          return { pitch: q(this.pitch), yaw: q(this.yaw) };
        },
        reset() { this.pitch = 0; this.yaw = 0; this.fail.pitch = this.fail.yaw = false; return this; }
      };
    }
  };
  V.Gimbal = Gimbal;
})(typeof window !== 'undefined' ? window : globalThis);
