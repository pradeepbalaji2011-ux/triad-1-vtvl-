// =====================================================================
// main.cpp — TRIAD-1 flight firmware entry point (Teensy 4.1).
//
// Loop schedule: the inner control loop runs at 400 Hz (2.5 ms) driven by the
// IMU data-ready interrupt flag. Barometer (50 Hz), rangefinder (100 Hz),
// telemetry (50 Hz) and logging run inside the same loop when due.
//
//   SAFE -> ARMED (arm plug in + 'A') -> IGNITION ('L') -> BURN -> HOVER
//        -> DESCENT -> LANDING -> SAFE ; any failure -> ABORT (engine cut, vents open)
//
// THIS CODE IS A REFERENCE IMPLEMENTATION FOR EDUCATION. It has not flown.
// Review it line by line, test it on the HIL bench and on a tether before any
// free flight. LOX and pressure systems can kill.
// =====================================================================
#include <Arduino.h>
#include "config.h"
#include "packets.h"
#include "estimator.h"
#include "controller.h"
#include "sensors.h"
#include "actuators.h"
#include "logger.h"
#include "telemetry.h"

static Sensors sensors;
static Controller controller;
static Actuators actuators;
static Logger logger;
static Telemetry telemetry;

static ImuSample imu;
static SensorSnapshot snap;
static ActuatorFeedback fb;
static GpsFix gps;                        // no GPS on the baseline vehicle: valid = false
static Packet::State pkt;

static void configure() {
  // Copy the gains and limits from config.h into the controller (single place to tune).
  ControllerConfig& c = controller.cfg;
  c.kp_att = Gains::kp_att; c.kd_att = Gains::kd_att; c.ki_att = Gains::ki_att;
  c.att_i_limit = Gains::att_i_limit;
  c.kp_z = Gains::kp_z; c.kv_alt = Gains::kv_alt; c.ki_alt = Gains::ki_alt; c.alt_i_limit = Gains::alt_i_limit;
  c.kp_pos = Gains::kp_pos; c.kd_pos = Gains::kd_pos; c.tilt_max = Gains::tilt_max;
  c.position_hold = Gains::pos_hold && Veh::position_source_present;
  c.thrust_N = Veh::thrust_N; c.isp_s = Veh::isp_s; c.mass0_kg = Veh::mass0_kg; c.lever_m = Veh::lever_m;
  c.gimbal_max_deg = Veh::gimbal_max_deg;
  c.throttle_min = Veh::throttle_min; c.throttle_max = Veh::throttle_max; c.throttle_ignition = Veh::throttle_ignition;
  c.hover_alt_m = Veh::hover_alt_m; c.hover_time_s = Veh::hover_time_s;
  c.v_asc_max = Veh::v_asc_max; c.v_desc_cmd = Veh::v_desc_cmd; c.v_land_max = Veh::v_land_max;
  c.z_touchdown_m = Veh::z_touchdown_m; c.pc_bar = 15.0f;
  c.limits.tilt_abort_rad = Limits::tilt_abort_deg * DEG2RAD;
  c.limits.rate_abort_dps = Limits::rate_abort_dps;
  c.limits.p_tank_min_bar = Limits::p_tank_min_bar;
  c.limits.gimbal_err_deg = Limits::gimbal_err_deg; c.limits.gimbal_err_s = Limits::gimbal_err_s;
  c.limits.chamber_loss_s = Limits::p_chamber_lag_s;
  c.limits.vbat_min = Limits::vbat_min; c.limits.ignition_timeout_s = Limits::ignition_timeout_s;
  actuators.cfg.horn_radius_mm = 20.0f; actuators.cfg.lever_arm_mm = 35.0f;
}

void setup() {
  Serial.begin(115200);                   // USB debug
  configure();
  sensors.begin();
  controller.begin();
  actuators.begin({Pins::SERVO_PITCH, Pins::SERVO_YAW, Pins::V_LOX_MAIN, Pins::V_FUEL_MAIN, Pins::V_PRESS,
                   Pins::V_VENT_LOX, Pins::V_VENT_FUEL, Pins::IGNITER, Pins::ARM_SENSE, Pins::BUZZER});
  logger.begin("flight.csv");
  telemetry.begin(115200);
  telemetry.setRateHz(Veh::telemetry_hz);
  digitalWrite(Pins::BUZZER, LOW);
  // boot beep: 3 short pulses
  for (int i = 0; i < 3; ++i) { digitalWrite(Pins::BUZZER, HIGH); delay(80); digitalWrite(Pins::BUZZER, LOW); delay(120); }
}

void loop() {
  static uint32_t lastLoopUs = 0, lastBaroMs = 0, lastLogMs = 0;
  static float zBaro = 0, zRange = 0; static bool rangeValid = false;
  const uint32_t nowUs = micros();
  const uint32_t nowMs = millis();
  const uint32_t periodUs = (uint32_t)(1000000.0f / Veh::loop_hz);
  if (nowUs - lastLoopUs < periodUs) return;          // fixed-rate scheduler
  const float dt = (float)(nowUs - lastLoopUs) * 1e-6f;
  lastLoopUs = nowUs;

  // ---- sensors
  const bool newImu = sensors.readImu(imu);
  bool newRange = false;
  float zr = 0; bool rv = false;
  if (sensors.readRange(zr, rv)) { zRange = zr; rangeValid = rv; newRange = true; }
  bool newBaro = false;
  if (nowMs - lastBaroMs >= (uint32_t)(1000.0f / 50.0f)) {
    lastBaroMs = nowMs;
    float zb = 0;
    if (sensors.readBaro(zb)) { zBaro = zb; newBaro = true; }
  }
  sensors.readHousekeeping(snap);
  (void)newImu; // readHousekeeping() already enforces Limits::imu_timeout_ms (20 ms)

  // ---- uplink commands (ground station)
  switch (telemetry.pollCommand()) {
    case 'A': controller.cmdArm(true);  break;
    case 'D': controller.cmdArm(false); break;
    case 'L': controller.cmdLaunch();   break;
    case 'X': controller.cmdAbort();    break;
    case 'B': controller.enterBench();  break;
    case 'b': controller.exitBench();   break;
    default: break;
  }
  // physical arm plug removed -> ground abort + disarm
  if (digitalRead(Pins::ARM_SENSE) == HIGH) { controller.cmdAbort(); controller.cmdArm(false); }

  // ---- control
  actuators.feedback(fb.gimbal_pitch_actual_deg, fb.gimbal_yaw_actual_deg);
  controller.update(imu, snap, fb, gps, newRange && rangeValid, zRange, newBaro, zBaro, dt);
  const ControllerOutputs& o = controller.out();

  // ---- actuate
  actuators.apply(o.gimbal_pitch_deg, o.gimbal_yaw_deg, o.lox_main, o.fuel_main, o.pressurant,
                  o.vent_lox, o.vent_fuel, o.igniter, dt);
  const bool alarm = (o.flags & (Packet::FS_TILT | Packet::FS_IMU_TIMEOUT | Packet::FS_LOW_PRESSURE | Packet::FS_CHAMBER_LOSS | Packet::FS_GIMBAL)) != 0;
  digitalWrite(Pins::BUZZER, (o.state == ST_ARMED && (nowMs / 250) % 2 == 0) || (alarm && (nowMs / 100) % 2 == 0) ? HIGH : LOW);

  // ---- telemetry packet
  const Estimator::State& st = controller.estimator().state();
  pkt.t_ms = nowMs; pkt.state = o.state; pkt.flags = o.flags;
  for (int i = 0; i < 4; ++i) pkt.q[i] = st.q[i];
  pkt.gx = imu.gx * RAD2DEG; pkt.gy = imu.gy * RAD2DEG; pkt.gz = imu.gz * RAD2DEG;
  pkt.ax = imu.ax; pkt.ay = imu.ay; pkt.az = imu.az;
  pkt.z = st.z; pkt.vz = st.vz; pkt.vx = st.vx; pkt.vy = st.vy;
  pkt.p_baro_Pa = sensors.lastPressure_Pa;
  pkt.p_lox_bar = snap.p_lox_bar; pkt.p_fuel_bar = snap.p_fuel_bar; pkt.p_chamber_bar = snap.p_chamber_bar;
  pkt.t_lox_C = 0; pkt.t_chamber_C = 0;      // thermocouples: extend Sensors when wired
  pkt.gimbal_pitch_deg = o.gimbal_pitch_deg; pkt.gimbal_yaw_deg = o.gimbal_yaw_deg;
  pkt.throttle = o.throttle; pkt.prop_remaining = snap.prop_remaining; pkt.vbat = snap.vbat;
  telemetry.maybeSend(pkt, nowMs);

  // ---- log (every loop)
  logger.row(nowMs, o.state, o.flags, st.q, pkt.gx, pkt.gy, pkt.gz, imu.ax, imu.ay, imu.az, st.z, st.vz, st.vx, st.vy,
             snap.p_lox_bar, snap.p_fuel_bar, snap.p_chamber_bar, o.gimbal_pitch_deg, o.gimbal_yaw_deg, o.throttle, snap.vbat);
  if (nowMs - lastLogMs > 1000) { lastLogMs = nowMs; logger.flush(); }
}
