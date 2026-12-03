// =====================================================================
// controller.h — flight state machine + cascaded control laws (pure math).
//
//   SAFE -> ARMED -> IGNITION -> BURN -> HOVER -> DESCENT -> LANDING -> SAFE
//   any state -> ABORT (failsafe or ground command); SAFE <-> BENCH (HIL)
//
// Control structure (pitch/yaw are symmetric, roll is not actuated):
//   lateral position/velocity -> lean command (world frame)   [optional]
//   lean command + attitude + rate  -> torque command (world) [PID, gains include J]
//   torque (world) -> torque (body)  via the estimated attitude (handles roll)
//   torque (body) -> gimbal angles   via T * L (thrust-scheduled)
//   altitude -> velocity command -> acceleration -> throttle  (mass feed-forward)
// =====================================================================
#pragma once
#include <stdint.h>
#include "estimator.h"
#include "failsafe.h"
#include "packets.h"

struct ControllerConfig {
  // gains (rad-based; see config.h for the derivation)
  float kp_att = 26.0f, kd_att = 5.5f, ki_att = 2.0f, att_i_limit = 0.052f;
  float kp_z = 1.0f, kv_alt = 3.0f, ki_alt = 0.5f, alt_i_limit = 2.0f;
  float kp_pos = 0.0255f, kd_pos = 0.0815f, tilt_max = 0.1745f;   // 10 deg
  // vehicle
  float thrust_N = 320.0f, isp_s = 219.0f, mass0_kg = 19.7f, lever_m = 0.234f;
  float gimbal_max_deg = 6.0f;
  float throttle_min = 0.30f, throttle_max = 1.0f, throttle_ignition = 0.60f;
  float hover_alt_m = 5.0f, hover_time_s = 15.0f;
  float v_asc_max = 2.0f, v_desc_cmd = 0.8f, v_land_max = 0.5f, a_brake = 1.0f;
  float z_touchdown_m = 0.08f;
  bool  position_hold = false;
  float pc_bar = 15.0f;                 // chamber pressure at full throttle
  // failsafe limits
  FailsafeLimits limits;
};

struct ControllerOutputs {
  float throttle = 0;
  float gimbal_pitch_deg = 0, gimbal_yaw_deg = 0;
  bool lox_main = false, fuel_main = false, pressurant = false, vent_lox = true, vent_fuel = true, igniter = false;
  uint8_t state = ST_SAFE;
  uint16_t flags = Packet::FS_NONE;
  // internals for telemetry / tuning
  float lean_cmd_x = 0, lean_cmd_y = 0;  // rad
  float tau_cmd_x = 0, tau_cmd_y = 0;    // N·m (world)
  float acc_cmd = 0;                     // m/s2 vertical acceleration command
  float v_cmd = 0;                       // m/s
  float mass_est = 0;                    // kg
  float t_state = 0;                     // s in the current state
  float touchdown_vz = 0;                // m/s (recorded)
};

class Controller {
public:
  void begin();
  // ground / crew commands
  void cmdArm(bool on)   { arm_cmd_ = on; }
  void cmdLaunch()       { launch_cmd_ = true; }
  void cmdAbort()        { ground_abort_ = true; }
  void enterBench();
  void exitBench();

  /**
   * One control step. Call at the loop rate (400 Hz).
   *   imu        : latest sample (rad/s, m/s2)
   *   s          : pressures, battery, propellant, IMU health
   *   fb         : measured actuator positions
   *   gps        : optional external position
   *   z_range    : rangefinder altitude (m) when new_range
   *   z_baro     : barometric altitude (m, ground-zeroed) when new_baro
   */
  void update(const ImuSample& imu, const SensorSnapshot& s, const ActuatorFeedback& fb,
              const GpsFix& gps, bool new_range, float z_range, bool new_baro, float z_baro, float dt);

  const ControllerOutputs& out() const { return out_; }
  const Estimator& estimator() const { return est_; }

  ControllerConfig cfg;

private:
  void setState(uint8_t st);
  void cutEngine();
  void runAttitude(float dt, const ImuSample& imu, float thrust_now);
  void runGuidance(float dt, const SensorSnapshot& s);
  float clampf(float x, float lo, float hi) const { return x < lo ? lo : (x > hi ? hi : x); }

  Estimator est_;
  ControllerOutputs out_;
  bool arm_cmd_ = false, launch_cmd_ = false, ground_abort_ = false;
  float i_att_[2] = {0, 0};
  float i_alt_ = 0;
  float mass_est_ = 0;
  float throttle_ramp_ = 0;   // actual commanded throttle after ramps
  float hover_timer_ = 0;
  float landing_timer_ = 0;
  float t_burn_ = 0;
  FailsafeTimers ft_;
};
