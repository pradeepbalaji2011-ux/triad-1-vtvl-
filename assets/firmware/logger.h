// =====================================================================
// logger.h — on-board CSV flight log on the Teensy 4.1 microSD slot.
// One row per control loop (400 Hz). The same numbers the ground station
// receives are written locally so a radio dropout never loses the flight.
// =====================================================================
#pragma once
#include <stdint.h>

class Logger {
public:
  bool begin(const char* path = "flight.csv");
  void row(uint32_t t_ms, uint8_t state, uint16_t flags,
           const float q[4], float gx, float gy, float gz, float ax, float ay, float az,
           float z, float vz, float vx, float vy,
           float p_lox, float p_fuel, float p_chamber, float gp, float gy_deg, float throttle, float vbat);
  void flush();
  void end();
  bool ok() const { return ok_; }
private:
  bool ok_ = false;
  uint32_t rows_ = 0;
};
