// =====================================================================
// failsafe.h — rule-based abort logic, separated from the controller so the
// rules can be reviewed, tested and mirrored (assets/js/control/controller.js).
// Each rule sets one bit of Packet::FailsafeBits. The controller decides what
// an abort does in its current state (cut the engine, close valves, vent).
// =====================================================================
#pragma once
#include <stdint.h>
#include "packets.h"
#include "estimator.h"

struct SensorSnapshot {
  float p_lox_bar = 0, p_fuel_bar = 0, p_chamber_bar = 0;
  float vbat = 8.0f;
  bool  imu_ok = false;
  float range_m = 0; bool range_valid = false;
  float prop_remaining = 1.0f;   // 0..1
};

struct ActuatorFeedback {
  float gimbal_pitch_actual_deg = 0, gimbal_yaw_actual_deg = 0;
};

struct FailsafeTimers {
  float gimbal_err_s = 0;    // s the actuator has been off-command
  float chamber_loss_s = 0;  // s the chamber pressure has been missing
};

struct FailsafeLimits {
  float tilt_abort_rad = 20.0f * 0.01745329252f;
  float rate_abort_dps = 90.0f;
  float p_tank_min_bar = 19.0f;
  float gimbal_err_deg = 3.0f, gimbal_err_s = 0.10f;
  float chamber_loss_s = 0.25f;
  float vbat_min = 6.6f;
  float prop_remaining_abort = 0.05f;
  float ignition_timeout_s = 1.2f;
};

/**
 * Evaluate every rule for the current sample.
 *   state            : current FlightState (rules are armed only in flight states)
 *   burning          : main valves open and throttle commanded
 *   chamber_expected : Pc(bar) the engine should show for the commanded throttle
 *   rate_dps         : |gyro| in deg/s
 * Returns the OR of all violated rules (the caller latches them).
 */
uint16_t evaluateFailsafes(uint8_t state, bool burning, float chamber_expected, float rate_dps,
                          float gimbal_pitch_cmd_deg, float gimbal_yaw_cmd_deg,
                          const Estimator::State& est, const SensorSnapshot& s,
                          const ActuatorFeedback& fb, const FailsafeLimits& lim,
                          float dt, FailsafeTimers& t);
