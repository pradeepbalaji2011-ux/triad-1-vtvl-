// sensors.cpp — Teensy 4.1 device drivers. Requires (see firmware/README.md):
//   SparkFun ICM-42688-P Arduino Library, Adafruit BMP3XX Library.
//   API names follow those libraries (v1.0 / v2.x); check against the library
//   docs if you use a different version.
#include "sensors.h"
#include "config.h"
#include <Arduino.h>
#include <Wire.h>
#include <SPI.h>
#include <ICM_42688.h>
#include <Adafruit_BMP3XX.h>

static ICM_42688 imu;
static Adafruit_BMP3XX baro;
static constexpr float G0 = 9.80665f;
static constexpr float DEG2RAD = 0.01745329252f;

bool Sensors::begin() {
  analogReadResolution(13);                 // 0..8191 for 0..3.3 V
  analogReadAveraging(8);
  pinMode(Pins::IMU_INT1, INPUT);
  // ---- IMU on SPI0: 1 kHz, ±8 g, ±2000 dps (filtered on-chip, ODR aligned)
  SPI.begin();
  imuOk_ = (imu.beginSPI(Pins::IMU_CS, 4000000, SPI) == ICM_42688_Success);
  if (imuOk_) {
    imu.setAccelODR(ICM_42688_ACCEL_ODR_1k);
    imu.setGyroODR(ICM_42688_GYRO_ODR_1k);
    imu.setAccelFS(ICM_42688_ACCEL_FS_8g);
    imu.setGyroFS(ICM_42688_GYRO_FS_2000dps);
  }
  // ---- barometer on I2C0
  baroOk_ = baro.begin_I2C(0x76);
  if (baroOk_) {
    baro.setPressureOversampling(BMP3_OVERSAMPLING_8X);
    baro.setIIRFilterCoeff(BMP3_IIR_FILTER_COEFF_7);
    baro.setOutputDataRate(BMP3_ODR_50HZ);
  }
  // ---- rangefinder on UART2
  Serial2.begin(115200);
  lastImuUs_ = micros();
  return imuOk_ && baroOk_;
}

bool Sensors::readImu(ImuSample& imuSample) {
  if (!imuOk_) { imuSample.t_us = 0; return false; }
  if (imu.getAGT() != ICM_42688_Success) return false;
  imuSample.ax = imu.accX() * G0; imuSample.ay = imu.accY() * G0; imuSample.az = imu.accZ() * G0;
  imuSample.gx = imu.gyrX() * DEG2RAD; imuSample.gy = imu.gyrY() * DEG2RAD; imuSample.gz = imu.gyrZ() * DEG2RAD;
  imuSample.t_us = micros();
  lastImuUs_ = imuSample.t_us;
  return true;
}

float Sensors::pressureToAltitude(float p) const {
  // barometric altitude relative to the ground reference (ISA, up to a few km)
  const float r = p / cal_.baro_ground_Pa;
  return 44330.0f * (1.0f - powf(r, 1.0f / 5.255f));
}

bool Sensors::readBaro(float& altitude_m) {
  if (!baroOk_) return false;
  if (!baro.performReading()) return false;
  lastPressure_Pa = baro.pressure;
  altitude_m = pressureToAltitude(baro.pressure);
  return true;
}

bool Sensors::readRange(float& altitude_m, bool& valid) {
  bool got = false;
  while (Serial2.available()) {
    rxBuf_[rxLen_++] = (uint8_t)Serial2.read();
    if (rxLen_ == 9) {
      rxLen_ = 0;
      // TFmini-S frame: 0x59 0x59 dist_l dist_h strength_l strength_h mode reserved checksum
      if (rxBuf_[0] == 0x59 && rxBuf_[1] == 0x59) {
        const uint16_t distCm = (uint16_t)rxBuf_[2] | ((uint16_t)rxBuf_[3] << 8);
        const uint16_t strength = (uint16_t)rxBuf_[4] | ((uint16_t)rxBuf_[5] << 8);
        const float d = (float)distCm / 100.0f - cal_.range_offset_m;  // convert to foot clearance
        lastRangeValid = (distCm > 0 && distCm < 1200 && strength > 100);
        lastRange_m = d;
        altitude_m = d; valid = lastRangeValid;
        got = true;
      }
    }
  }
  // resync: look for the header
  if (!got && rxLen_ > 0 && rxBuf_[0] != 0x59) rxLen_ = 0;
  return got;
}

void Sensors::readHousekeeping(SensorSnapshot& s) {
  const auto readPin = [](uint8_t pin) -> float { return (float)analogRead(pin) / 8191.0f * 3.3f; };
  const auto pressure = [&](uint8_t pin) -> float {
    const float v = readPin(pin) * cal_.adc_divider_p;
    const float f = (v - cal_.p_sensor_vmin) / (cal_.p_sensor_vmax - cal_.p_sensor_vmin);
    return f < 0 ? 0 : (f > 1 ? cal_.p_sensor_bar : f * cal_.p_sensor_bar);
  };
  s.p_lox_bar = pressure(Pins::ADC_P_LOX);
  s.p_fuel_bar = pressure(Pins::ADC_P_FUEL);
  s.p_chamber_bar = pressure(Pins::ADC_P_CHAMBER);
  s.vbat = readPin(Pins::ADC_VBAT) * cal_.adc_divider_vbat;
  s.prop_remaining = prop_;
  s.range_m = lastRange_m; s.range_valid = lastRangeValid;
  s.imu_ok = imuOk_ && (micros() - lastImuUs_) < (uint32_t)(Limits::imu_timeout_ms * 1000.0f);
}

void Sensors::zeroReferences() {
  // 32-sample average of the ground pressure
  double sum = 0; int n = 0;
  for (int i = 0; i < 32; ++i) { if (baro.performReading()) { sum += baro.pressure; n++; } delay(5); }
  if (n > 0) cal_.baro_ground_Pa = (float)(sum / n);
}
