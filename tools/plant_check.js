// Quick physics sanity checks (pad rest, atmosphere, wind) — run: node scripts/plant_check.js
const path = require('path');
const base = require('path').join(__dirname, '..', 'assets', 'js');
['core/format.js', 'core/config.js', 'control/gimbal.js', 'physics/atmosphere.js', 'physics/massprops.js', 'physics/dynamics6dof.js'].forEach(f => require(path.join(base, f)));
const V = globalThis.VTVL;
const d = V.derive(V.DEFAULT_CONFIG);
const p = new V.Dynamics6Dof(V.DEFAULT_CONFIG);
console.log('points', p.points.map(x => x.name).join(', '));
console.log('reset p', p.p.map(x => x.toFixed(4)).join(','), 'mass', p.props.mass.toFixed(3), 'lever', p.props.lever.toFixed(4), 'J', p.props.J.toFixed(4), 'Izz', p.props.Izz.toFixed(4));
const o = { throttle: 0, gimbalPitchDeg: 0, gimbalYawDeg: 0, loxMain: false, fuelMain: false, pressurant: false, ventLox: true, ventFuel: true };
for (let i = 0; i < 2000; i++) p.step(o, { wind: [2, 0, 0] }, 1 / 400);
console.log('after 5 s rest: p', p.p.map(x => x.toFixed(5)).join(','), 'v', Math.hypot(...p.vcg).toExponential(2), 'tilt', p.tiltDeg().toFixed(4), 'contacts', p.contactsActive,
  'legLoad', p.legLoad.map(x => x.toFixed(1)).join(','), 'sum', p.legLoad.reduce((a, b) => a + b, 0).toFixed(1), 'weight', (p.props.mass * 9.80665).toFixed(1));
const imu = p.imu(0, 0);
console.log('imu at rest', imu.ax.toFixed(3), imu.ay.toFixed(3), imu.az.toFixed(3));
console.log('range', JSON.stringify(p.range(0)), 'baro', p.baro(0, 0).toFixed(3));
console.log('isa0', JSON.stringify(V.isa(0)), 'isa5000', JSON.stringify(V.isa(5000)));
const w = V.createWind({ windMps: 2, gustMps: 6, gustAtS: 8 });
let t = 0, mx = 0; for (let i = 0; i < 6000; i++) { const v = w.at(t, 1 / 400); t += 1 / 400; mx = Math.max(mx, Math.hypot(v[0], v[1])); }
console.log('wind max', mx.toFixed(2), 'speed(9.5)', w.speed(9.5).toFixed(2));
// drop test from 0.5 m: touchdown speed and leg loads
p.reset({}); p.cg[2] += 0.5;
let maxLoad = 0; for (let i = 0; i < 1600; i++) { p.step(o, { wind: [0, 0, 0] }, 1 / 400); maxLoad = Math.max(maxLoad, ...p.legLoad); }
console.log('drop 0.5 m: touchdown vz', p.stats.touchdownVz && p.stats.touchdownVz.toFixed(3), 'max leg load', maxLoad.toFixed(0), 'yielded', p.legYielded.join(','), 'final tilt', p.tiltDeg().toFixed(2), 'landed', p.landed);
p.reset({}); p.cg[2] += 3.0; maxLoad = 0;
for (let i = 0; i < 2400; i++) { p.step(o, { wind: [0, 0, 0] }, 1 / 400); maxLoad = Math.max(maxLoad, ...p.legLoad); }
console.log('drop 3 m: touchdown vz', p.stats.touchdownVz && p.stats.touchdownVz.toFixed(3), 'max leg load', maxLoad.toFixed(0), 'yielded', p.legYielded.join(','), 'final tilt', p.tiltDeg().toFixed(2));
