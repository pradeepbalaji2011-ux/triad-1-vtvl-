// failsafe.cpp — rule evaluation (pure, host-testable).
#include "failsafe.h"
#include <math.h>

uint16_t evaluateFailsafes(uint8_t state, bool burning, float chamber_expected, float rate_dps,
                          float gimbal_pitch_cmd_deg, float gimbal_yaw_cmd_deg,
                          const Estimator::State& est, const SensorSnapshot& s,
                          const ActuatorFeedback& fb, const FailsafeLimits& lim,
                          float dt, FailsafeTimers& t) {
  uint16_t f = Packet::FS_NONE;
  const bool in_flight = state == ST_BURN || state == ST_HOVER || state == ST_DESCENT || state == ST_LANDING;
  // the engine is expected to run in these states; in LANDING the feed is vented on purpose
  const bool engine_expected = state == ST_BURN || state == ST_HOVER || state == ST_DESCENT;
  const bool armed_or_flying = state >= ST_ARMED && state <= ST_LANDING;

  // 1. attitude limits --------------------------------------------------------
  // attitude aborts only while the engine is still under control: in LANDING it is already
  // cut, and the impact of the first foot to touch produces a one-step rate spike that must
  // not latch a false abort (found by the 6-DOF simulation)
  const bool attitude_abort = state >= ST_ARMED && state <= ST_DESCENT;
  if (attitude_abort && est.attValid && est.tilt > lim.tilt_abort_rad)   f |= Packet::FS_TILT;
  if (attitude_abort && rate_dps > lim.rate_abort_dps)                   f |= Packet::FS_RATE;

  // 2. sensor health -------------------------------------------------------------
  if (armed_or_flying && !s.imu_ok)                                      f |= Packet::FS_IMU_TIMEOUT;

  // 3. feed pressure while burning ------------------------------------------------
  if (engine_expected && burning && (s.p_lox_bar < lim.p_tank_min_bar || s.p_fuel_bar < lim.p_tank_min_bar))
    f |= Packet::FS_LOW_PRESSURE;

  // 4. chamber pressure must follow the command (engine-out / burn-through) ----------
  if (engine_expected && burning && chamber_expected > 1.0f && s.p_chamber_bar < 0.4f * chamber_expected)
    t.chamber_loss_s += dt; else t.chamber_loss_s = 0;
  if (t.chamber_loss_s > lim.chamber_loss_s)                             f |= Packet::FS_CHAMBER_LOSS;

  // 5. actuators must follow the command --------------------------------------------
  const float dpx = fabsf(gimbal_pitch_cmd_deg - fb.gimbal_pitch_actual_deg);
  const float dpy = fabsf(gimbal_yaw_cmd_deg - fb.gimbal_yaw_actual_deg);
  const float cmd_mag = fabsf(gimbal_pitch_cmd_deg) + fabsf(gimbal_yaw_cmd_deg);
  if (armed_or_flying && cmd_mag > lim.gimbal_err_deg && (dpx > lim.gimbal_err_deg || dpy > lim.gimbal_err_deg))
    t.gimbal_err_s += dt; else t.gimbal_err_s = 0;
  if (t.gimbal_err_s > lim.gimbal_err_s)                                 f |= Packet::FS_GIMBAL;

  // 6. battery (abort: brown-out would take the loop down anyway) -----------------------
  if (armed_or_flying && s.vbat < lim.vbat_min)                          f |= Packet::FS_VBAT;

  // 7. propellant reserve (soft: the controller forces a descent) --------------------------
  if (in_flight && s.prop_remaining < lim.prop_remaining_abort)          f |= Packet::FS_PROP_LOW;

  return f;
}
