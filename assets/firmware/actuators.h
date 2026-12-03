// =====================================================================
// actuators.h — servo + valve drivers and the gimbal <-> servo kinematics.
// The TVC uses two standard digital servos with pushrods. A servo horn of
// radius r_h rotates by phi and moves the pushrod by x = r_h*sin(phi); the
// nozzle lever arm l_n converts that into a gimbal angle with
// x = l_n*sin(delta)  ->  phi = asin((l_n/r_h) * sin(delta)).
// =====================================================================
#pragma once
#include <stdint.h>

struct ActuatorPins {
  uint8_t servo_pitch, servo_yaw;
  uint8_t lox_main, fuel_main, pressurant, vent_lox, vent_fuel, igniter;
  uint8_t arm_sense, buzzer;
};

class Actuators {
public:
  struct Config {
    float horn_radius_mm = 20.0f;
    float lever_arm_mm   = 35.0f;
    float servo_center_deg = 90.0f;
    float servo_sign_pitch = +1.0f;   // flip after the bench test if the gimbal moves the wrong way
    float servo_sign_yaw   = +1.0f;
    float rate_limit_dps   = 200.0f;  // commanded gimbal motion limit (deg/s)
    float vents_energized_closed = 1; // 1 = solenoid vents are held closed when powered (fail-safe venting)
  };
  void begin(const ActuatorPins& p);
  void apply(float gimbal_pitch_deg, float gimbal_yaw_deg, bool lox_main, bool fuel_main,
             bool pressurant, bool vent_lox, bool vent_fuel, bool igniter, float dt);
  /** Simulated actuator positions (no feedback wire on hobby servos). */
  void feedback(float& pitch_deg, float& yaw_deg) const { pitch_deg = fb_pitch_; yaw_deg = fb_yaw_; }
  /** Exact pushrod kinematics: gimbal angle (deg) -> servo horn angle (deg). */
  static float gimbalToServoDeg(float delta_deg, const Config& c);
  static float servoToGimbalDeg(float phi_deg, const Config& c);
  Config cfg;
private:
  ActuatorPins pins_{};
  float fb_pitch_ = 0, fb_yaw_ = 0;
};
