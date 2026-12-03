// =====================================================================
// packets.h — flight-state enum, telemetry packet layout + CRC16 (shared with
// the ground-station scripts: assets/python/ground_station.py decodes the
// same bytes). Little-endian float32, packed, 111 bytes.
// =====================================================================
#pragma once
#include <stdint.h>
#include <stddef.h>

enum FlightState : uint8_t {
  ST_SAFE = 0, ST_ARMED = 1, ST_IGNITION = 2, ST_BURN = 3, ST_HOVER = 4,
  ST_DESCENT = 5, ST_LANDING = 6, ST_ABORT = 7, ST_BENCH = 8
};

namespace Packet {
  constexpr uint16_t SYNC = 0xA55A;
  constexpr uint8_t  TYPE_STATE = 0x01;

  enum FailsafeBits : uint16_t {
    FS_NONE          = 0x0000,
    FS_TILT          = 0x0001,  // tilt exceeded the abort limit
    FS_RATE          = 0x0002,  // angular rate exceeded the abort limit
    FS_IMU_TIMEOUT   = 0x0004,  // no IMU data within the timeout
    FS_LOW_PRESSURE  = 0x0008,  // tank pressure below chamber + injector margin
    FS_CHAMBER_LOSS  = 0x0010,  // chamber pressure lost while burning (engine out)
    FS_GIMBAL        = 0x0020,  // actuator did not follow the command
    FS_GROUND_ABORT  = 0x0040,  // abort from the ground station / arm plug removed
    FS_NO_IGNITION   = 0x0080,  // no chamber pressure within the ignition window
    FS_VBAT          = 0x0100,  // battery below the minimum voltage
    FS_PROP_LOW      = 0x0200   // propellant below the reserve fraction (forces descent)
  };

  struct __attribute__((packed)) State {
    uint16_t sync;
    uint8_t  len;
    uint8_t  type;
    uint32_t t_ms;
    uint8_t  state;      // FlightState
    uint8_t  pad;
    uint16_t flags;      // FailsafeBits
    float q[4];          // estimated attitude, body->world [w,x,y,z]
    float gx, gy, gz;    // gyro, deg/s
    float ax, ay, az;    // accelerometer, m/s2
    float z, vz;         // altitude (foot clearance, m) and vertical velocity (m/s)
    float vx, vy;        // dead-reckoned lateral velocity
    float p_baro_Pa;
    float p_lox_bar, p_fuel_bar, p_chamber_bar;
    float t_lox_C, t_chamber_C;
    float gimbal_pitch_deg, gimbal_yaw_deg;
    float throttle;
    float prop_remaining;  // 0..1
    float vbat;
    uint16_t crc;
  };

  /// CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) over all bytes before the crc field
  inline uint16_t crc16(const uint8_t* data, size_t len) {
    uint16_t crc = 0xFFFF;
    for (size_t i = 0; i < len; ++i) {
      crc ^= (uint16_t)data[i] << 8;
      for (uint8_t b = 0; b < 8; ++b) {
        crc = (crc & 0x8000) ? (uint16_t)((crc << 1) ^ 0x1021) : (uint16_t)(crc << 1);
      }
    }
    return crc;
  }

  inline void finalize(State& p) {
    p.sync = SYNC; p.type = TYPE_STATE; p.pad = 0;
    p.len = (uint8_t)(sizeof(State) - 4);     // everything except sync, len, crc
    p.crc = 0;
    p.crc = crc16(reinterpret_cast<const uint8_t*>(&p), sizeof(State) - 2);
  }

  inline bool valid(const State& p) {
    if (p.sync != SYNC || p.type != TYPE_STATE || p.len != sizeof(State) - 4) return false;
    State tmp = p;
    uint16_t got = tmp.crc; tmp.crc = 0;
    return crc16(reinterpret_cast<const uint8_t*>(&tmp), sizeof(State) - 2) == got;
  }
}
