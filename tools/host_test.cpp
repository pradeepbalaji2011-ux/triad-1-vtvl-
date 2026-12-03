// Host unit test for the pure firmware logic: attitude loop on a double-integrator plant.
#include "controller.h"
#include <cstdio>
#include <cmath>
#include <vector>
static constexpr float G0 = 9.80665f;
static void qmul(const float a[4], const float b[4], float o[4]) {
  o[0]=a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3]; o[1]=a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2];
  o[2]=a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1]; o[3]=a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]; }
static void qrot(const float q[4], const float v[3], float o[3]) {
  float t[3]={2*(q[2]*v[2]-q[3]*v[1]),2*(q[3]*v[0]-q[1]*v[2]),2*(q[1]*v[1]-q[2]*v[0])};
  o[0]=v[0]+q[0]*t[0]+(q[2]*t[2]-q[3]*t[1]); o[1]=v[1]+q[0]*t[1]+(q[3]*t[0]-q[1]*t[2]); o[2]=v[2]+q[0]*t[2]+(q[1]*t[1]-q[2]*t[0]); }
int main(int argc, char** argv) {
  const float bias = (argc > 1) ? atof(argv[1]) * 0.01745329252f : 0.0f;   // injected gyro bias (deg/s) on x and y
  Controller c; c.begin();
  // plant: tilt 5 deg about world y (leans +x), zero rate, J = 0.421, T = 0.6*320, L = 0.234
  float q[4]; { float a = 5.0f*0.01745329252f; q[0]=cosf(a/2); q[1]=0; q[2]=sinf(a/2); q[3]=0; }
  float w[3]={0,0,0}; const float J=0.421f, T=0.6f*320.0f, L=0.234f, dt=1.0f/400.0f;
  float gp=0, gy=0; // actual gimbal (deg), rate-limited 200 deg/s
  FILE* f = fopen("out_cpp.csv","w");
  fprintf(f,"t,tilt_deg,gp,gy,w_y\n");
  const int steps = (argc > 2) ? atoi(argv[2]) : 1200;
  for (int i=0;i<steps;i++) {
    // sensors: gyro = w, accel = R^T * [0,0,g]
    float aw[3]; qrot(q,w,aw); float gq[4]={q[0],-q[1],-q[2],-q[3]}; float up[3]={0,0,G0}; float ab[3]; qrot(gq,up,ab);
    ImuSample imu{aw[0]+bias,aw[1]+bias,aw[2],ab[0],ab[1],ab[2],(uint32_t)i};
    SensorSnapshot s; s.imu_ok=true; ActuatorFeedback fb{gp,gy}; GpsFix gps{false,0,0,1};
    c.enterBench();
    c.update(imu,s,fb,gps,false,0,false,0,dt);
    // actuator: rate limit toward the command (deg/s)
    const float rate = 200.0f*dt;
    gp += fmaxf(-rate, fminf(rate, c.out().gimbal_pitch_deg - gp));
    gy += fmaxf(-rate, fminf(rate, c.out().gimbal_yaw_deg  - gy));
    // torque = (pivot - cg) x T*dir ; dir = Ry(dp)*Rx(dy)*z
    float dp=gp*0.01745329252f, dy=gy*0.01745329252f;
    float v1[3]={0,-sinf(dy),cosf(dy)}; float Ry[3][3]={{cosf(dp),0,sinf(dp)},{0,1,0},{-sinf(dp),0,cosf(dp)}};
    float dir[3]={Ry[0][0]*v1[0]+Ry[0][2]*v1[2], v1[1], Ry[2][0]*v1[0]+Ry[2][2]*v1[2]};
    float r[3]={0,0,-L}; float tau[3]={r[1]*dir[2]-r[2]*dir[1], r[2]*dir[0]-r[0]*dir[2], r[0]*dir[1]-r[1]*dir[0]};
    for(int k=0;k<3;k++) w[k]+=T*tau[k]/J*dt;
    float dq[4]={1,0.5f*w[0]*dt,0.5f*w[1]*dt,0.5f*w[2]*dt}; float qn[4]; qmul(q,dq,qn);
    float n=sqrtf(qn[0]*qn[0]+qn[1]*qn[1]+qn[2]*qn[2]+qn[3]*qn[3]); for(int k=0;k<4;k++) q[k]=qn[k]/n;
    if(i%(steps>1200?400:40)==0){ float zb[3]; float zz[3]={0,0,1}; qrot(q,zz,zb); fprintf(f,"%.3f,%.5f,%.5f,%.5f,%.5f\n", i*dt, acosf(fmaxf(-1,fminf(1,zb[2])))*57.29578f, gp, gy, w[1]); }
  }
  fclose(f);
  float zb[3]; float zz[3]={0,0,1}; qrot(q,zz,zb);
  printf("state=%u flags=%u | final tilt %.3f deg | gyro-bias estimate x %.3f deg/s (injected %.1f) | est tilt %.3f deg\n", c.out().state, c.out().flags, acosf(fmaxf(-1,fminf(1,zb[2])))*57.29578f, c.estimator().state().gyroBias[0]*57.29578f, bias*57.29578f, c.estimator().state().tilt*57.29578f);
  return 0; }
