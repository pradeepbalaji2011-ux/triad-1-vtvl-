// actuators.cpp — Teensy 4.1 servo (PWMServo) and GPIO drivers.
#include "actuators.h"
#include <Arduino.h>
#include <PWMServo.h>

static PWMServo servoPitch, servoYaw;
static constexpr float DEG2RAD = 0.01745329252f;

float Actuators::gimbalToServoDeg(float delta_deg, const Config& c) {
  const float ratio = c.lever_arm_mm / c.horn_radius_mm;
  const float s = ratio * sinf(delta_deg * DEG2RAD);
  return asinf(s < -1 ? -1 : (s > 1 ? 1 : s)) / DEG2RAD;
}

float Actuators::servoToGimbalDeg(float phi_deg, const Config& c) {
  const float ratio = c.lever_arm_mm / c.horn_radius_mm;
  const float s = sinf(phi_deg * DEG2RAD) / ratio;
  return asinf(s < -1 ? -1 : (s > 1 ? 1 : s)) / DEG2RAD;
}

void Actuators::begin(const ActuatorPins& p) {
  pins_ = p;
  servoPitch.attach(p.servo_pitch);
  servoYaw.attach(p.servo_yaw);
  const uint8_t outs[] = {p.lox_main, p.fuel_main, p.pressurant, p.vent_lox, p.vent_fuel, p.igniter, p.buzzer};
  for (uint8_t pin : outs) { pinMode(pin, OUTPUT); digitalWrite(pin, LOW); }   // valves closed, vents OPEN (de-energised)
  pinMode(p.arm_sense, INPUT_PULLUP);
  fb_pitch_ = fb_yaw_ = 0;
  servoPitch.write((int)(cfg.servo_center_deg));
  servoYaw.write((int)(cfg.servo_center_deg));
}

void Actuators::apply(float gp, float gy, bool loxMain, bool fuelMain, bool press, bool ventLox, bool ventFuel, bool igniter, float dt) {
  // rate-limited command (what the servo will actually do within this loop)
  const float step = cfg.rate_limit_dps * dt;
  fb_pitch_ += constrain(gp - fb_pitch_, -step, step);
  fb_yaw_   += constrain(gy - fb_yaw_,   -step, step);
  const int sp = (int)(cfg.servo_center_deg + cfg.servo_sign_pitch * gimbalToServoDeg(fb_pitch_, cfg));
  const int sy = (int)(cfg.servo_center_deg + cfg.servo_sign_yaw   * gimbalToServoDeg(fb_yaw_,   cfg));
  servoPitch.write(sp);
  servoYaw.write(sy);

  digitalWrite(pins_.lox_main,  loxMain  ? HIGH : LOW);
  digitalWrite(pins_.fuel_main, fuelMain ? HIGH : LOW);
  digitalWrite(pins_.pressurant, press   ? HIGH : LOW);
  // Vents: de-energised = open (fail-safe). Energising closes them.
  const uint8_t ventClosed = cfg.vents_energized_closed ? HIGH : LOW;
  const uint8_t ventOpen   = cfg.vents_energized_closed ? LOW  : HIGH;
  digitalWrite(pins_.vent_lox,  ventLox  ? ventOpen : ventClosed);
  digitalWrite(pins_.vent_fuel, ventFuel ? ventOpen : ventClosed);
  digitalWrite(pins_.igniter, igniter ? HIGH : LOW);
}
