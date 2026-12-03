// =====================================================================
// config.h — TRIAD-1 flight firmware: pins, gains, limits, mission.
// Teensy 4.1 (600 MHz ARM Cortex-M7), Arduino IDE / PlatformIO + Teensyduino.
// Every constant is a starting point from the sizing script; tune on the
// HIL bench, then on the tether, before any free flight.
// =====================================================================
#pragma once
#include <stdint.h>

// ---------------- pin map (Teensy 4.1) ----------------
namespace Pins {
  constexpr uint8_t IMU_CS   = 10;   // ICM-42688-P chip select (SPI0: MOSI 11, MISO 12, SCK 13)
  constexpr uint8_t IMU_INT1 = 9;
  constexpr uint8_t SDA0     = 18;   // BMP390 (0x76) + BNO085 (0x4A)
  constexpr uint8_t SCL0     = 19;
  constexpr uint8_t SDA1     = 17;   // MCP9600 thermocouple (0x60)
  constexpr uint8_t SCL1     = 16;
  constexpr uint8_t RADIO_RX = 0;    // Serial1 RX1  <- radio TX
  constexpr uint8_t RADIO_TX = 1;    // Serial1 TX1  -> radio RX
  constexpr uint8_t RANGE_RX = 7;    // Serial2 RX2  <- TFmini-S TX
  constexpr uint8_t RANGE_TX = 8;    // Serial2 TX2  -> TFmini-S RX
  constexpr uint8_t GPS_RX   = 21;   // Serial5 RX5 (avoids A0/A1 pin 14-15 ADC conflict)
  constexpr uint8_t GPS_TX   = 20;   // Serial5 TX5
  constexpr uint8_t SERVO_PITCH = 2; // PWM
  constexpr uint8_t SERVO_YAW   = 3; // PWM
  constexpr uint8_t V_LOX_MAIN  = 28; // high-side driver -> LOX ball valve
  constexpr uint8_t V_FUEL_MAIN = 29; // high-side driver -> fuel ball valve
  constexpr uint8_t V_PRESS     = 30; // pressurant solenoid
  constexpr uint8_t V_VENT_LOX  = 31; // vent solenoid LOX tank
  constexpr uint8_t V_VENT_FUEL = 32; // vent solenoid fuel tank
  constexpr uint8_t IGNITER     = 33; // logic-level MOSFET -> torch igniter
  constexpr uint8_t ARM_SENSE   = 34; // physical arming plug / switch (LOW = armed)
  constexpr uint8_t BUZZER      = 6;
  constexpr uint8_t ADC_VBAT    = 14; // A0
  constexpr uint8_t ADC_P_LOX   = 15; // A1 0.5-4.5 V ratiometric via divider
  constexpr uint8_t ADC_P_FUEL  = 16; // A2
  constexpr uint8_t ADC_P_CHAM  = 17; // A3
}

// ---------------- control gains (see tuning guide) ----------------
namespace Gains {
  constexpr float kp_att   = 26.0f;  // N·m/rad   attitude proportional (≈ J·ωn², ωn = 2π·1.2 rad/s)
  constexpr float kd_att   = 5.5f;   // N·m·s/rad attitude derivative   (≈ 2ζ√(kp·J), ζ = 0.8)
  constexpr float ki_att   = 2.0f;   // N·m/rad·s attitude integral (thrust misalignment)
  constexpr float att_i_limit = 3.0f * DEG2RAD; // rad of lean error accumulated
  constexpr float kp_z     = 1.0f;   // 1/s   altitude -> velocity command
  constexpr float kv_alt   = 3.0f;   // 1/s   velocity error -> acceleration
  constexpr float ki_alt   = 0.5f;   // 1/s²  velocity integral (thrust bias)
  constexpr float alt_i_limit = 2.0f; // m/s² of integral acceleration
  constexpr float kp_pos   = 0.0255f;// rad/m    lateral position -> lean  (ωn = 0.5 rad/s)
  constexpr float kd_pos   = 0.0815f;// rad·s/m lateral velocity -> lean  (ζ = 0.8)
  constexpr float tilt_max = 10.0f * DEG2RAD; // rad, max commanded lean
  constexpr float pos_hold = false;          // needs an external position source
}

// ---------------- vehicle / mission constants ----------------
namespace Veh {
  constexpr float g0        = 9.80665f;
  constexpr float thrust_N  = 320.0f;   // nominal sea-level thrust at throttle 1.0
  constexpr float isp_s     = 219.0f;   // sea-level specific impulse (derived, config.js)
  constexpr float mdot_full = thrust_N / (isp_s * g0); // kg/s at throttle 1.0
  constexpr float mass0_kg  = 19.7f;    // liftoff mass
  constexpr float lever_m   = 0.234f;   // gimbal pivot to CG (liftoff; config.js derive → leverArm)
  constexpr float gimbal_max_deg = 6.0f;
  constexpr float throttle_min = 0.30f, throttle_max = 1.0f, throttle_ignition = 0.60f;
  constexpr float hover_alt_m = 5.0f, hover_time_s = 15.0f;
  constexpr float v_asc_max = 2.0f, v_desc_cmd = 0.8f, v_land_max = 0.5f;
  constexpr float z_touchdown_m = 0.08f;
  constexpr float loop_hz   = 400.0f;
  constexpr float telemetry_hz = 50.0f;
  constexpr bool  position_source_present = false;
}

// ---------------- failsafe limits ----------------
namespace Limits {
  constexpr float tilt_abort_deg = 20.0f;
  constexpr float rate_abort_dps = 90.0f;
  constexpr float imu_timeout_ms = 20.0f;
  constexpr float p_tank_min_bar = 19.0f;   // regulator set 20 bar; below this while burning -> abort
  constexpr float p_chamber_lag_s = 0.25f;  // s without chamber pressure rise after ignition
  constexpr float gimbal_err_deg = 3.0f, gimbal_err_s = 0.10f;
  constexpr float vbat_min = 6.6f;          // 2S LiPo
  constexpr float prop_remaining_abort = 0.05f; // fraction
  constexpr float range_max_m = 12.0f;
  constexpr float ignition_timeout_s = 1.2f;
}

static inline constexpr float DEG2RAD = 0.017453292519943295f;
static inline constexpr float RAD2DEG = 57.29577951308232f;
