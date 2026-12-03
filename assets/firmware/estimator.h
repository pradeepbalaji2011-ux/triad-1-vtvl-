// =====================================================================
// estimator.h — flight state estimator (pure math, no Arduino includes so it
// can be unit-tested on the host with g++ and mirrored line-for-line in
// assets/js/control/estimator.js).
//
//  Attitude : quaternion complementary filter. Gyro integration at the loop
//             rate, gravity-direction correction from the accelerometer after
//             subtracting the estimated thrust (a tilted thrust vector otherwise
//             reads as "up" and hides the tilt the controller must remove), an
//             automatic trust factor, and online gyro-bias estimation.
//  Altitude : 2-state Kalman filter [z, vz] propagated with the world-frame
//             vertical acceleration and updated with the rangefinder (low
//             altitude) or the barometer (higher / fallback).
//  Lateral  : dead-reckoned velocity (no position sensor on the baseline
//             vehicle) with an optional external position update.
// Frame: world z up, body z along the thrust axis, q rotates body -> world.
// =====================================================================
#pragma once
#include <stdint.h>
#include <stddef.h>

struct ImuSample {
  float gx, gy, gz;    // rad/s
  float ax, ay, az;    // m/s2 specific force
  uint32_t t_us;       // timestamp of the sample
};

struct GpsFix {
  bool valid; float x, y; float var;   // m, m, m2 (local tangent frame, zeroed at the pad)
};

/** Best estimate of the thrust acceleration and its direction, used to de-bias the accelerometer. */
struct ThrustRef {
  float accel = 0.0f;               // T/m [m/s2]; 0 when the engine is off (bench, abort, engine-out)
  float dir_body[3] = {0, 0, 1};    // unit thrust vector in the body frame (gimbal angles applied)
};

class Estimator {
public:
  struct Config {
    float kp_acc = 2.0f;      // 1/s   gravity correction rate
    float ki_acc = 0.5f;      // 1/s²  gyro-bias integration rate (in flight, from the attitude error)
    float tau_bias = 1.5f;    // s     time constant of the direct gyro averaging while static (pre-flight calibration)
    float sigma_range = 0.02f; // m   rangefinder 1-sigma
    float sigma_baro = 0.40f;  // m   barometer 1-sigma (relative, after ground zeroing)
    float q_z = 0.05f;         // (m/s²)²/... process noise placeholders, tuned on the bench
    float q_v = 0.5f;
    float leak_lat = 0.02f;    // 1/s lateral velocity leak when no position source
  };
  struct State {
    float q[4] = {1, 0, 0, 0};
    float z = 0, vz = 0;
    float vx = 0, vy = 0;
    float x = 0, y = 0;
    float tilt = 0;            // rad, angle between body z and world up
    float roll = 0;            // rad, rotation about body z (heading-relative)
    float gyroBias[3] = {0, 0, 0};
    float accTrust = 1;        // 0..1 how much the accel was trusted last update
    float aWorld[3] = {0, 0, 0};
    bool  attValid = false;
    bool  isStatic = false;    // engine off, accel trusted, no rotation: the gyro is being averaged
  };

  void begin();
  /** Attitude: integrate gyro, correct with the thrust-compensated gravity direction. Call every loop. */
  void predict(const ImuSample& imu, float dt, const ThrustRef& thrust = ThrustRef());
  /** Vertical Kalman propagation with the world-frame vertical acceleration. */
  void propagateVertical(float az_world, float dt);
  /** Altitude measurement: rangefinder (true) or barometer (false). */
  void updateVertical(float z_meas, bool from_rangefinder);
  /** Lateral dead reckoning from world-frame horizontal acceleration. */
  void propagateLateral(float ax_world, float ay_world, float dt);
  /** Optional external position (GPS / ground camera). */
  void updateLateral(const GpsFix& gps);
  /** Re-zero altitude at the pad (call when armed, vehicle stationary). */
  void zeroAltitude(float z_meas);
  const State& state() const { return s_; }

  Config cfg;

private:
  static void quatRotateInv(const float q[4], const float v[3], float out[3]);
  static void quatRotate(const float q[4], const float v[3], float out[3]);
  static void quatMultiply(const float a[4], const float b[4], float out[4]);
  State s_;
  float P_[2][2] = {{1, 0}, {0, 1}};   // covariance of [z, vz]
  float Pw_[2][2] = {{1, 0}, {0, 1}};  // x,vx
  float Pn_[2][2] = {{1, 0}, {0, 1}};  // y,vy
};
