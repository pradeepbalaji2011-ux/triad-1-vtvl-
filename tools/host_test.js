#!/usr/bin/env node
/* =====================================================================
 * host_test.js — headless unit test for the browser control code.
 *
 * Re-implements firmware/../host_test.cpp (attitude loop on a double-
 * integrator plant) with the SAME JavaScript modules the simulator uses
 * (control/estimator.js + control/controller.js). Run it with:
 *
 *   node tools/host_test.js [out_js.csv]
 *
 * It prints the tilt/gimbal/rate trace every 0.1 s and the final state
 * and flags. Compare with the C++ harness trace to confirm the port.
 * ===================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');

// ---- load the plain-script modules (they attach to globalThis.VTVL)
const base = path.join(__dirname, '..', 'assets', 'js');
['core/format.js', 'core/config.js', 'control/gimbal.js', 'control/estimator.js', 'control/controller.js']
  .forEach(f => require(path.join(base, f)));
const V = globalThis.VTVL;

const G0 = 9.80665, DEG = Math.PI / 180;
function qmul(a, b) {
  return [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
}
function qrot(q, v) { return V.quat.rotate(q, v); }

function run(label, cfg) {
  const cfgIn = cfg || V.controllerConfigFrom(V.DEFAULT_CONFIG);
  const cfgFull = Object.assign({}, cfgIn, { lever: 0.234 });   // controller.h stores the derived lever arm rounded (config.js derive → 0.2340)
  const c = new V.Controller(cfgFull);
  // plant: tilt 5 deg about world y (leans +x), zero rate, J = 0.421, T = 0.6*320, L = 0.234
  const a = 5 * DEG;
  let q = [Math.cos(a / 2), 0, Math.sin(a / 2), 0];
  let w = [0, 0, 0];
  const J = 0.421, T = 0.6 * 320, L = 0.234, dt = 1 / 400;
  let gp = 0, gy = 0;
  const rows = ['t,tilt_deg,gp,gy,w_y'];
  const steps = parseInt(process.argv[3] || '1200', 10);   // 1200 steps = 3 s at 400 Hz
  const biasDps = parseFloat(process.argv[4] || '0');        // injected gyro bias (deg/s) on x and y
  const bx = biasDps * DEG;
  for (let i = 0; i < steps; i++) {
    const aw = qrot(q, w);
    const gq = [q[0], -q[1], -q[2], -q[3]];
    const ab = qrot(gq, [0, 0, G0]);
    const imu = { gx: aw[0] + bx, gy: aw[1] + bx, gz: aw[2], ax: ab[0], ay: ab[1], az: ab[2] };
    const s = { imuOk: true, pLoxBar: 20, pFuelBar: 20, pChamberBar: 0, vbat: 12, propRemaining: 1 };
    const fb = { pitch: gp, yaw: gy };
    c.enterBench();
    c.update(imu, s, fb, { valid: false }, false, 0, false, 0, dt);
    const o = c.out();
    const rate = 200 * dt;
    gp += Math.max(-rate, Math.min(rate, o.gimbalPitchDeg - gp));
    gy += Math.max(-rate, Math.min(rate, o.gimbalYawDeg - gy));
    const tau = V.Gimbal.torque(gp * DEG, gy * DEG, T, L);
    for (let k = 0; k < 3; k++) w[k] += tau[k] / J * dt;
    const qn = qmul(q, [1, 0.5 * w[0] * dt, 0.5 * w[1] * dt, 0.5 * w[2] * dt]);
    const n = Math.hypot(qn[0], qn[1], qn[2], qn[3]);
    q = qn.map(x => x / n);
    if (i % (steps > 1200 ? 400 : 40) === 0) {
      const zb = qrot(q, [0, 0, 1]);
      rows.push([(i * dt).toFixed(3), (Math.acos(Math.max(-1, Math.min(1, zb[2]))) / DEG).toFixed(5), gp.toFixed(5), gy.toFixed(5), w[1].toFixed(5)].join(','));
    }
  }
  const zbEnd = qrot(q, [0, 0, 1]);
  const tiltEnd = Math.acos(Math.max(-1, Math.min(1, zbEnd[2]))) / DEG;
  const st = c.estimator().s;
  console.log(`[${label}] state=${c.out().state} (${V.ST_NAMES[c.out().state]}) flags=0x${c.out().flags.toString(16)} | final tilt ${tiltEnd.toFixed(3)} deg | gyro-bias estimate x ${(st.gyroBias[0] / DEG).toFixed(3)} deg/s (injected ${biasDps}) | est tilt ${(st.tilt / DEG).toFixed(3)} deg`);
  return rows;
}

const rows = run('JS port', V.controllerConfigFrom(V.DEFAULT_CONFIG));
const out = process.argv[2] || path.join(__dirname, '..', '..', 'work', 'fwtest', 'out_js.csv');
fs.writeFileSync(out, rows.join('\n') + '\n');
console.log('wrote', out);
