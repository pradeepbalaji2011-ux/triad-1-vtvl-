// logger.cpp — SD card logging (Teensy 4.1 BUILTIN_SDCARD).
#include "logger.h"
#include <Arduino.h>
#include <SD.h>

static File file_;

bool Logger::begin(const char* path) {
  if (!SD.begin(BUILTIN_SDCARD)) { ok_ = false; return false; }
  file_ = SD.open(path, FILE_WRITE);
  ok_ = (bool)file_;
  if (ok_) {
    file_.println("t_ms,state,flags,qw,qx,qy,qz,gx,gy,gz,ax,ay,az,z,vz,vx,vy,p_lox,p_fuel,p_chamber,gp,gy,throttle,vbat");
    file_.flush();
  }
  rows_ = 0;
  return ok_;
}

void Logger::row(uint32_t t_ms, uint8_t state, uint16_t flags,
                 const float q[4], float gx, float gy, float gz, float ax, float ay, float az,
                 float z, float vz, float vx, float vy,
                 float p_lox, float p_fuel, float p_chamber, float gp, float gy_deg, float throttle, float vbat) {
  if (!ok_) return;
  file_.print(t_ms); file_.print(','); file_.print(state); file_.print(','); file_.print(flags);
  for (int i = 0; i < 4; ++i) { file_.print(','); file_.print(q[i], 5); }
  const float v[] = {gx, gy, gz, ax, ay, az, z, vz, vx, vy, p_lox, p_fuel, p_chamber, gp, gy_deg, throttle, vbat};
  for (float x : v) { file_.print(','); file_.print(x, 4); }
  file_.println();
  if (++rows_ % 400 == 0) file_.flush();      // flush once per second
}

void Logger::flush() { if (ok_) file_.flush(); }
void Logger::end()   { if (ok_) { file_.flush(); file_.close(); ok_ = false; } }
