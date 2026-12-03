// estimator.cpp — see estimator.h. Pure math, host-testable.
#include "estimator.h"
#include <math.h>

static inline float clampf(float x, float lo, float hi) { return x < lo ? lo : (x > hi ? hi : x); }
static constexpr float G0 = 9.80665f;

void Estimator::quatMultiply(const float a[4], const float b[4], float out[4]) {
  const float w1 = a[0], x1 = a[1], y1 = a[2], z1 = a[3];
  const float w2 = b[0], x2 = b[1], y2 = b[2], z2 = b[3];
  out[0] = w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2;
  out[1] = w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2;
  out[2] = w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2;
  out[3] = w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2;
}

void Estimator::quatRotate(const float q[4], const float v[3], float out[3]) {
  // out = q v q*   (body -> world)
  const float w = q[0], x = q[1], y = q[2], z = q[3];
  const float vx = v[0], vy = v[1], vz = v[2];
  const float tx = 2.0f * (y * vz - z * vy), ty = 2.0f * (z * vx - x * vz), tz = 2.0f * (x * vy - y * vx);
  out[0] = vx + w * tx + (y * tz - z * ty);
  out[1] = vy + w * ty + (z * tx - x * tz);
  out[2] = vz + w * tz + (x * ty - y * tx);
}

void Estimator::quatRotateInv(const float q[4], const float v[3], float out[3]) {
  // out = q* v q   (world -> body)
  const float qc[4] = {q[0], -q[1], -q[2], -q[3]};
  quatRotate(qc, v, out);
}

void Estimator::begin() {
  s_ = State();
  P_[0][0] = 1; P_[0][1] = 0; P_[1][0] = 0; P_[1][1] = 1;
  Pw_[0][0] = 1; Pw_[0][1] = 0; Pw_[1][0] = 0; Pw_[1][1] = 1;
  Pn_[0][0] = 1; Pn_[0][1] = 0; Pn_[1][0] = 0; Pn_[1][1] = 1;
}

void Estimator::predict(const ImuSample& imu, float dt, const ThrustRef& thrust) {
  if (dt <= 0 || dt > 0.1f) return;              // guard against a stalled loop
  // ---- 1. gyro integration (bias removed)
  const float wx = imu.gx - s_.gyroBias[0], wy = imu.gy - s_.gyroBias[1], wz = imu.gz - s_.gyroBias[2];
  float dq[4] = {1, 0.5f * wx * dt, 0.5f * wy * dt, 0.5f * wz * dt};
  float qn[4];
  quatMultiply(s_.q, dq, qn);
  float n = sqrtf(qn[0] * qn[0] + qn[1] * qn[1] + qn[2] * qn[2] + qn[3] * qn[3]);
  for (int i = 0; i < 4; ++i) s_.q[i] = qn[i] / n;

  // ---- 2. gravity-direction correction (accelerometer with thrust compensation)
  // The accelerometer measures specific force f = a - g. For a thrust-vectored vehicle the
  // dominant non-gravitational force is the thrust along the gimbaled body axis, so a tilted
  // thrust vector reads as "up" (f is then parallel to the body axis while the vehicle
  // accelerates sideways) and a raw accelerometer would hide exactly the tilt the controller
  // has to remove. Subtract the estimated thrust first; what is left is gravity (+ small drag).
  float fx = imu.ax, fy = imu.ay, fz = imu.az;
  if (thrust.accel > 0.5f) {
    fx -= thrust.accel * thrust.dir_body[0];
    fy -= thrust.accel * thrust.dir_body[1];
    fz -= thrust.accel * thrust.dir_body[2];
  }
  const float amag = sqrtf(fx * fx + fy * fy + fz * fz);
  // Trust the residual only when its magnitude is close to 1 g (free fall, engine-out or a
  // wrong thrust estimate fade the correction out instead of injecting a false direction).
  float trust = 1.0f - clampf(fabsf(amag - G0) / (0.5f * G0), 0.0f, 1.0f);
  s_.accTrust = trust;
  if (amag > 0.1f) {
    float up_pred[3];                               // world up expressed in the body frame
    const float zw[3] = {0, 0, 1};
    quatRotateInv(s_.q, zw, up_pred);
    const float inv = 1.0f / amag;
    const float up_meas[3] = {fx * inv, fy * inv, fz * inv};
    // rotation vector (body) that rotates the predicted up onto the measured up
    const float ex = up_meas[1] * up_pred[2] - up_meas[2] * up_pred[1];
    const float ey = up_meas[2] * up_pred[0] - up_meas[0] * up_pred[2];
    const float ez = up_meas[0] * up_pred[1] - up_meas[1] * up_pred[0];
    const float k = cfg.kp_acc * trust * dt;
    float corr[4] = {1, 0.5f * k * ex, 0.5f * k * ey, 0.5f * k * ez};
    quatMultiply(s_.q, corr, qn);
    n = sqrtf(qn[0] * qn[0] + qn[1] * qn[1] + qn[2] * qn[2] + qn[3] * qn[3]);
    for (int i = 0; i < 4; ++i) s_.q[i] = qn[i] / n;
    // gyro bias in flight: a persistent correction means the gyro is biased (learned slowly from
    // the attitude error). sign: err opposes the uncompensated bias
    const float kb = cfg.ki_acc * trust * dt;
    s_.gyroBias[0] -= kb * ex; s_.gyroBias[1] -= kb * ey; s_.gyroBias[2] -= kb * ez;
  }
  // ---- 2b. static gyro calibration (pre-flight, on the pad)
  // Engine off, accelerometer trusted and no rotation: the gyro is reading its own bias
  // directly, so average it (first-order filter, time constant tau_bias) instead of inferring
  // it slowly and noisily from the attitude error. Converges in ~3·tau_bias; the arming
  // checklist waits for this to settle.
  const float graw[3] = {imu.gx, imu.gy, imu.gz};
  float rate2 = 0.0f;
  for (int i = 0; i < 3; ++i) { const float d = graw[i] - s_.gyroBias[i]; rate2 += d * d; }
  const float corr_rate_dps = sqrtf(rate2) * (180.0f / 3.14159265f);
  s_.isStatic = !(thrust.accel > 0.5f) && trust > 0.95f && corr_rate_dps < 3.0f;
  if (s_.isStatic) {
    const float a = fminf(1.0f, dt / cfg.tau_bias);
    for (int i = 0; i < 3; ++i) s_.gyroBias[i] += (graw[i] - s_.gyroBias[i]) * a;
  }
  // ---- 3. derived
  float zb[3];
  const float zbody[3] = {0, 0, 1};
  quatRotate(s_.q, zbody, zb);
  s_.tilt = acosf(clampf(zb[2], -1.0f, 1.0f));
  // roll about the body z axis (heading-relative): from the body x axis direction
  float xb[3];
  const float xbody[3] = {1, 0, 0};
  quatRotate(s_.q, xbody, xb);
  s_.roll = atan2f(xb[1], xb[0]);
  float aw[3];
  const float ab[3] = {imu.ax, imu.ay, imu.az};
  quatRotate(s_.q, ab, aw);
  s_.aWorld[0] = aw[0]; s_.aWorld[1] = aw[1]; s_.aWorld[2] = aw[2] - G0;   // specific force -> acceleration
  s_.attValid = true;
}

void Estimator::propagateVertical(float az_world, float dt) {
  // [z, vz] += [vz, az] * dt ;  P = F P Fᵀ + Q
  s_.z += s_.vz * dt + 0.5f * az_world * dt * dt;
  s_.vz += az_world * dt;
  const float p00 = P_[0][0], p01 = P_[0][1], p10 = P_[1][0], p11 = P_[1][1];
  P_[0][0] = p00 + dt * (p10 + p01) + dt * dt * p11 + cfg.q_z * dt;
  P_[0][1] = p01 + dt * p11;
  P_[1][0] = p10 + dt * p11;
  P_[1][1] = p11 + cfg.q_v * dt;
}

void Estimator::updateVertical(float z_meas, bool from_rangefinder) {
  const float r = from_rangefinder ? cfg.sigma_range * cfg.sigma_range : cfg.sigma_baro * cfg.sigma_baro;
  const float s = P_[0][0] + r;
  const float k0 = P_[0][0] / s, k1 = P_[1][0] / s;
  const float y = z_meas - s_.z;
  s_.z += k0 * y;
  s_.vz += k1 * y;
  // P = (I - K H) P  with H = [1 0]
  P_[1][1] -= k1 * P_[0][1];
  P_[1][0] = P_[0][1] = P_[0][1] * (1.0f - k0);
  P_[0][0] *= (1.0f - k0);
}

void Estimator::propagateLateral(float ax_world, float ay_world, float dt) {
  const float leak = 1.0f - cfg.leak_lat * dt;
  s_.vx = s_.vx * leak + ax_world * dt;
  s_.vy = s_.vy * leak + ay_world * dt;
  s_.x += s_.vx * dt;
  s_.y += s_.vy * dt;
}

void Estimator::updateLateral(const GpsFix& g) {
  if (!g.valid) return;
  // independent 1-D Kalman per axis with position measurement only
  for (int ax = 0; ax < 2; ++ax) {
    float(&P)[2][2] = ax == 0 ? Pw_ : Pn_;
    float& x = ax == 0 ? s_.x : s_.y;
    float& v = ax == 0 ? s_.vx : s_.vy;
    const float m = ax == 0 ? g.x : g.y;
    const float s = P[0][0] + g.var;
    const float k0 = P[0][0] / s, k1 = P[1][0] / s;
    const float y = m - x;
    x += k0 * y; v += k1 * y;
    P[1][1] -= k1 * P[0][1];
    P[1][0] = P[0][1] = P[0][1] * (1.0f - k0);
    P[0][0] *= (1.0f - k0);
  }
}

void Estimator::zeroAltitude(float z_meas) {
  s_.z = 0; s_.vz = 0;
  P_[0][0] = 0.01f; P_[0][1] = 0; P_[1][0] = 0; P_[1][1] = 0.01f;
  (void)z_meas;
}
