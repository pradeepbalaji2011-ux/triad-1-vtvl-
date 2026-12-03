// controller.cpp — state machine and control laws. Pure math, host-testable,
// mirrored line-for-line in assets/js/control/controller.js.
#include "controller.h"
#include <math.h>

static constexpr float G0 = 9.80665f;
static constexpr float DEG2RAD = 0.01745329252f;
static constexpr float RAD2DEG = 57.29577951f;

void Controller::begin() {
  est_.begin();
  ControllerOutputs fresh;
  out_ = fresh;
  i_att_[0] = i_att_[1] = 0; i_alt_ = 0;
  mass_est_ = cfg.mass0_kg; throttle_ramp_ = 0;
  hover_timer_ = 0; landing_timer_ = 0; t_burn_ = 0;
  ft_ = FailsafeTimers();
  arm_cmd_ = launch_cmd_ = ground_abort_ = false;
}

void Controller::setState(uint8_t st) {
  out_.state = st;
  out_.t_state = 0;
  if (st == ST_DESCENT) hover_timer_ = 0;
  if (st == ST_ABORT) cutEngine();
}

void Controller::cutEngine() {
  throttle_ramp_ = 0;
  out_.throttle = 0;
  out_.lox_main = false;
  out_.fuel_main = false;
  out_.igniter = false;
}

void Controller::enterBench() { if (out_.state == ST_SAFE) setState(ST_BENCH); }
void Controller::exitBench()  { if (out_.state == ST_BENCH) setState(ST_SAFE); }

// ----------------------------------------------------------------------------
void Controller::runGuidance(float dt, const SensorSnapshot& s) {
  (void)s;
  const Estimator::State& st = est_.state();
  // ---- outer loop: altitude -> velocity command
  float v_cmd;
  if (out_.state == ST_DESCENT) {
    // brake parabola: never command a descent faster than we can stop before the ground
    const float v_lim = fminf(cfg.v_desc_cmd, sqrtf(2.0f * cfg.a_brake * fmaxf(st.z, 0.0f)));
    v_cmd = -v_lim;
  } else {
    const float z_err = cfg.hover_alt_m - st.z;
    v_cmd = clampf(cfg.kp_z * z_err, -cfg.v_desc_cmd, cfg.v_asc_max);
  }
  // ---- inner loop: velocity -> acceleration (PI) with mass feed-forward
  const float v_err = v_cmd - st.vz;
  i_alt_ = clampf(i_alt_ + v_err * dt, -cfg.alt_i_limit, cfg.alt_i_limit);
  const float a_cmd = cfg.kv_alt * v_err + cfg.ki_alt * i_alt_;
  const float cos_tilt = fmaxf(0.5f, cosf(st.tilt));           // vertical component of thrust
  const float T_cmd = mass_est_ * (G0 + a_cmd) / cos_tilt;
  throttle_ramp_ = clampf(T_cmd / cfg.thrust_N, cfg.throttle_min, cfg.throttle_max);
  out_.v_cmd = v_cmd;
  out_.acc_cmd = a_cmd;
}

// ----------------------------------------------------------------------------
void Controller::runAttitude(float dt, const ImuSample& imu, float thrust_now) {
  const Estimator::State& st = est_.state();
  const float w = st.q[0], x = st.q[1], y = st.q[2], z = st.q[3];
  // rotation matrix body -> world (column 2 is the body z axis in world coordinates)
  const float R00 = 1 - 2 * (y * y + z * z), R01 = 2 * (x * y - z * w), R02 = 2 * (x * z + y * w);
  const float R10 = 2 * (x * y + z * w),     R11 = 1 - 2 * (x * x + z * z), R12 = 2 * (y * z - x * w);
  const float lean_x = R02, lean_y = R12;

  // ---- outer loop: lateral position/velocity -> lean command (world frame)
  float cx = 0, cy = 0;
  if (cfg.position_hold) {
    cx = -(cfg.kp_pos * st.x + cfg.kd_pos * st.vx);
    cy = -(cfg.kp_pos * st.y + cfg.kd_pos * st.vy);
    const float m = sqrtf(cx * cx + cy * cy);
    if (m > cfg.tilt_max) { cx *= cfg.tilt_max / m; cy *= cfg.tilt_max / m; }
  }
  out_.lean_cmd_x = cx; out_.lean_cmd_y = cy;
  const float ex = cx - lean_x, ey = cy - lean_y;
  i_att_[0] = clampf(i_att_[0] + ex * dt, -cfg.att_i_limit, cfg.att_i_limit);
  i_att_[1] = clampf(i_att_[1] + ey * dt, -cfg.att_i_limit, cfg.att_i_limit);

  // ---- inner loop: lean error + rate -> torque (world frame)
  const float gx = imu.gx - st.gyroBias[0], gy = imu.gy - st.gyroBias[1], gz = imu.gz - st.gyroBias[2];
  const float wwx = R00 * gx + R01 * gy + R02 * gz;      // body rate -> world rate
  const float wwy = R10 * gx + R11 * gy + R12 * gz;
  const float twx = -(cfg.kp_att * ey + cfg.kd_att * wwx + cfg.ki_att * i_att_[1]);
  const float twy =  (cfg.kp_att * ex - cfg.kd_att * wwy + cfg.ki_att * i_att_[0]);
  out_.tau_cmd_x = twx; out_.tau_cmd_y = twy;

  // ---- roll handling: the two gimbal axes live in the body frame, so rotate the
  //      torque command into the body frame with the estimated attitude. This
  //      works for any roll angle without a roll actuator.
  const float tbx = R00 * twx + R10 * twy;   // R^T * tau_w (x)
  const float tby = R01 * twx + R11 * twy;   // R^T * tau_w (y)

  // ---- gimbal kinematics: tau_x = -T L dyaw,  tau_y = -T L dpitch
  const float TL = fmaxf(thrust_now, 0.2f * cfg.thrust_N) * cfg.lever_m;
  const float gmax = cfg.gimbal_max_deg * DEG2RAD;
  const float dyaw   = clampf(-tbx / TL, -gmax, gmax);
  const float dpitch = clampf(-tby / TL, -gmax, gmax);
  out_.gimbal_yaw_deg = dyaw * RAD2DEG;
  out_.gimbal_pitch_deg = dpitch * RAD2DEG;
}

// ----------------------------------------------------------------------------
void Controller::update(const ImuSample& imu, const SensorSnapshot& s, const ActuatorFeedback& fb,
                        const GpsFix& gps, bool new_range, float z_range, bool new_baro, float z_baro, float dt) {
  // ================= estimation =================
  // Thrust reference for the accelerometer de-biasing: from the measured chamber pressure
  // (not the throttle command) so it is zero on the bench, after an abort and after engine-out.
  ThrustRef thrust;
  thrust.accel = (s.p_chamber_bar / cfg.pc_bar) * cfg.thrust_N / fmaxf(mass_est_, 0.5f);
  {
    const float dp = fb.gimbal_pitch_actual_deg * DEG2RAD, dy = fb.gimbal_yaw_actual_deg * DEG2RAD;
    thrust.dir_body[0] = sinf(dp) * cosf(dy);
    thrust.dir_body[1] = -sinf(dy);
    thrust.dir_body[2] = cosf(dp) * cosf(dy);
  }
  est_.predict(imu, dt, thrust);
  const float az_world = est_.state().aWorld[2];
  est_.propagateVertical(az_world, dt);
  if (new_range)      est_.updateVertical(z_range, true);
  else if (new_baro)  est_.updateVertical(z_baro, false);
  est_.propagateLateral(est_.state().aWorld[0], est_.state().aWorld[1], dt);
  if (gps.valid) est_.updateLateral(gps);
  const Estimator::State& st = est_.state();

  out_.t_state += dt;

  // ================= state machine =================
  switch (out_.state) {
    case ST_SAFE:
      cutEngine();
      out_.pressurant = false; out_.vent_lox = true; out_.vent_fuel = true;
      out_.gimbal_pitch_deg = 0; out_.gimbal_yaw_deg = 0;
      launch_cmd_ = false;
      if (arm_cmd_ && s.imu_ok && st.tilt < cfg.limits.tilt_abort_rad && st.accTrust > 0.5f) {
        est_.zeroAltitude(z_range);
        setState(ST_ARMED);
      }
      break;

    case ST_ARMED:
      // pressurise the tanks, keep the engine valves closed
      out_.pressurant = true; out_.vent_lox = false; out_.vent_fuel = false;
      cutEngine();
      out_.gimbal_pitch_deg = 0; out_.gimbal_yaw_deg = 0;
      if (!arm_cmd_) { setState(ST_SAFE); break; }          // disarm
      if (launch_cmd_) {
        const bool ready = s.p_lox_bar > cfg.limits.p_tank_min_bar && s.p_fuel_bar > cfg.limits.p_tank_min_bar;
        if (ready) { launch_cmd_ = false; setState(ST_IGNITION); }
      }
      break;

    case ST_IGNITION:
      // torch igniter on, LOX leads fuel by 150 ms, ignition throttle
      out_.igniter = true;
      out_.lox_main = true;
      if (out_.t_state > 0.15f) out_.fuel_main = true;
      throttle_ramp_ = cfg.throttle_ignition;
      runAttitude(dt, imu, throttle_ramp_ * cfg.thrust_N);
      if (s.p_chamber_bar > 0.5f * cfg.pc_bar * throttle_ramp_) {
        t_burn_ = 0;
        setState(ST_BURN);
      } else if (out_.t_state > cfg.limits.ignition_timeout_s) {
        out_.flags |= Packet::FS_NO_IGNITION;
        setState(ST_ABORT);
      }
      break;

    case ST_BURN:
    case ST_HOVER:
    case ST_DESCENT:
      runGuidance(dt, s);
      runAttitude(dt, imu, throttle_ramp_ * cfg.thrust_N);
      t_burn_ += dt;
      mass_est_ -= (cfg.thrust_N / (cfg.isp_s * G0)) * throttle_ramp_ * dt;
      out_.igniter = out_.t_state < 0.5f;                    // keep the torch on for the first 0.5 s
      out_.lox_main = true; out_.fuel_main = true; out_.pressurant = true; out_.vent_lox = false; out_.vent_fuel = false;
      if (out_.state == ST_BURN && st.z > cfg.hover_alt_m - 0.25f && fabsf(st.vz) < 0.3f) setState(ST_HOVER);
      if (out_.state == ST_HOVER) { hover_timer_ += dt; if (hover_timer_ >= cfg.hover_time_s) setState(ST_DESCENT); }
      if (out_.state == ST_DESCENT && st.z < cfg.z_touchdown_m && st.vz > -cfg.v_land_max) {
        out_.touchdown_vz = st.vz;
        setState(ST_LANDING);
      }
      break;

    case ST_LANDING:
      // throttle to zero over ~0.3 s, then close the valves and safe the tanks
      runAttitude(dt, imu, throttle_ramp_ * cfg.thrust_N);
      throttle_ramp_ = fmaxf(0.0f, throttle_ramp_ - (cfg.throttle_min / 0.3f) * dt);
      if (throttle_ramp_ <= 0.0f) { out_.lox_main = false; out_.fuel_main = false; }
      if (out_.t_state > 0.5f) { out_.pressurant = false; out_.vent_lox = true; out_.vent_fuel = true; }
      if (out_.t_state > 3.0f) { arm_cmd_ = false; setState(ST_SAFE); }
      break;

    case ST_ABORT:
      // cut the engine, close every valve, open the vents (safe-vent)
      cutEngine();
      out_.pressurant = false; out_.vent_lox = true; out_.vent_fuel = true;
      out_.gimbal_pitch_deg = 0; out_.gimbal_yaw_deg = 0;
      if (!arm_cmd_) setState(ST_SAFE);                      // crew must disarm to leave ABORT
      break;

    case ST_BENCH:
      // hardware-in-the-loop: attitude loop only, no valves, hover-level thrust for the gimbal scaling
      cutEngine();
      out_.pressurant = false; out_.vent_lox = true; out_.vent_fuel = true;
      runAttitude(dt, imu, 0.6f * cfg.thrust_N);
      break;
  }

  // ================= failsafes (latched) =================
  const bool burning = out_.lox_main && throttle_ramp_ > 0.0f;
  const float chamber_expected = cfg.pc_bar * throttle_ramp_;
  const float rate_dps = sqrtf(imu.gx * imu.gx + imu.gy * imu.gy + imu.gz * imu.gz) * RAD2DEG;
  uint16_t f = evaluateFailsafes(out_.state, burning, chamber_expected, rate_dps,
                                 out_.gimbal_pitch_deg, out_.gimbal_yaw_deg, st, s, fb, cfg.limits, dt, ft_);
  if (ground_abort_) { f |= Packet::FS_GROUND_ABORT; ground_abort_ = false; }
  if (f & Packet::FS_PROP_LOW) {
    // soft failsafe: no abort, just stop hovering and come down
    out_.flags |= Packet::FS_PROP_LOW;
    if (out_.state == ST_BURN || out_.state == ST_HOVER) setState(ST_DESCENT);
    f &= (uint16_t)~Packet::FS_PROP_LOW;
  }
  if (f) {
    out_.flags |= f;
    const bool active = out_.state >= ST_ARMED && out_.state <= ST_LANDING;
    if (active) setState(ST_ABORT);
  }

  out_.throttle = throttle_ramp_;
  out_.mass_est = mass_est_;
}
