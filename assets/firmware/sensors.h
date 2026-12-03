// =====================================================================
// sensors.h — device drivers behind one struct-per-sample interface so the
// controller never talks to hardware directly (HIL bench swaps this layer).
//   IMU        ICM-42688-P  (SPI, 1 kHz)          SparkFun ICM-42688-P library
//   Barometer  BMP390      (I2C 0x76, 50 Hz)      Adafruit BMP3XX library
//   Rangefinder TFmini-S  (UART2 115200, 100 Hz)  own 9-byte frame parser
//   Pressures  0.5-4.5 V ratiometric 0-25 bar transducers on A1..A3
//   Battery    A0 through a 10k/3.3k divider (2S LiPo)
//   Optional   BNO085 (I2C 0x4A) as an independent attitude cross-check
// =====================================================================
#pragma once
#include <stdint.h>
#include "estimator.h"
#include "failsafe.h"

class Sensors {
public:
  struct Calibration {
    float baro_ground_Pa = 101325.0f;   // captured at arm time
    float range_offset_m = 0.30f;       // rangefinder height above the foot plane
    float adc_divider_p = 1.5f;         // 10k/20k divider on the 5 V pressure outputs
    float p_sensor_vmin = 0.5f, p_sensor_vmax = 4.5f, p_sensor_bar = 25.0f;
    float adc_divider_vbat = 4.0303f;   // 10k/3.3k
  };
  bool begin();
  /** True when a new IMU sample is ready (1 kHz); fills imu. */
  bool readImu(ImuSample& imu);
  /** Non-blocking barometer; returns true once per new sample (50 Hz). */
  bool readBaro(float& altitude_m);
  /** Non-blocking rangefinder; returns true once per new frame (100 Hz). */
  bool readRange(float& altitude_m, bool& valid);
  /** Fill the pressure / battery snapshot. */
  void readHousekeeping(SensorSnapshot& s);
  /** Capture the ground reference (call armed, stationary). */
  void zeroReferences();
  void setPropellantRemaining(float frac) { prop_ = frac; }
  const Calibration& cal() const { return cal_; }
  Calibration cal_;
  float lastPressure_Pa = 101325.0f;
  float lastRange_m = 0; bool lastRangeValid = false;
private:
  float pressureToAltitude(float p) const;
  float prop_ = 1.0f;
  bool imuOk_ = false, baroOk_ = false, bnoOk_ = false;
  uint32_t lastImuUs_ = 0;
  // serial parser state
  uint8_t rxBuf_[9] = {0}; uint8_t rxLen_ = 0;
};
