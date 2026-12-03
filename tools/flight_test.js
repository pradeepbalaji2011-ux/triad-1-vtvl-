// Closed-loop flight test of the JS port running against the 6-DOF plant.
// usage: node scripts/flight_test.js [scenarioId] [--trace]
const path = require('path');
const base = require('path').join(__dirname, '..', 'assets', 'js');
['core/format.js', 'core/config.js', 'control/gimbal.js', 'control/estimator.js', 'control/controller.js',
  'physics/atmosphere.js', 'physics/massprops.js', 'physics/dynamics6dof.js', 'sim/simulation.js'].forEach(f => require(path.join(base, f)));
const V = globalThis.VTVL;
const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null;
const trace = process.argv.includes('--trace');
const f = (x, n = 2) => (x === null || x === undefined ? '   -  ' : x.toFixed(n));

function run(id) {
  const sim = new V.Simulation(V.DEFAULT_CONFIG);
  sim.setScenario(id);
  const d = sim.d;
  sim.start();
  let n = 0;
  const rows = [];
  let lastPrint = -1;
  while (!sim.done && n < 400 * 160) {
    sim.step(); n++;
    const s = sim.plant;
    if (trace && Math.floor(sim.t * 2) !== lastPrint && Math.floor(sim.t * 2) % 2 === 0) {
      lastPrint = Math.floor(sim.t * 2);
      rows.push(`${f(s.t, 1).padStart(6)} ${V.ST_NAMES[sim.ctrl.out().state].padEnd(8)} alt ${f(s.footClearance()).padStart(6)} vz ${f(s.vcg[2]).padStart(6)} tilt ${f(s.tiltDeg()).padStart(5)} gp ${f(s.actuator.pitch).padStart(5)} gy ${f(s.actuator.yaw).padStart(5)} thr ${f(s.thrust, 0).padStart(4)} u ${f(s.throttle).padStart(5)} prop ${f(s.props.mProp)} zEst ${f(sim.ctrl.estimator().s.z)} tiltEst ${f(sim.ctrl.estimator().s.tilt * 180 / Math.PI)} bias ${f(sim.ctrl.estimator().s.gyroBias[0] * 180 / Math.PI, 3)} wind ${f(Math.hypot(...sim.windNow))}`);
    }
  }
  if (trace) console.log(rows.join('\n'));
  const r = sim.result();
  console.log(`\n=== ${id} (${sim.scenario.name}, expect ${sim.scenario.expect}) steps ${n} t ${f(r.t, 1)} s`);
  console.log(`  state ${r.stateName} flags 0x${r.flags.toString(16)} ${r.abortNames.join(', ') || '-'}  landed ${r.landed} crashed ${r.crashed} tipOver ${r.tipOver}`);
  console.log(`  maxAlt ${f(r.maxAlt)} m  hoverRms ${f(r.hoverRmsM, 3)} m  maxTilt ${f(r.maxTiltDeg)} deg  maxGimbal ${f(r.maxGimbalDeg)} deg  maxSpeed ${f(r.maxSpeed)} m/s`);
  console.log(`  touchdown vz ${f(r.touchdownVz)} vx ${f(r.touchdownVx)} tilt ${f(r.touchdownTiltDeg)} deg  maxLegLoad ${f(r.maxLegLoadN, 0)} N  legsYielded ${r.legsYielded}  drift ${f(r.lateralDriftM)} m`);
  console.log(`  throttle fly [${f(r.minThrottleFly)}, ${f(r.maxThrottle)}]  propUsed ${f(r.propUsed)} kg  maxWind ${f(r.maxWindMps)}  mah ${f(r.mahUsed, 1)}`);
  console.log('  events: ' + sim.events.map(e => `${f(e.t, 1)}s ${e.text}`).join(' | '));
  const y = sim.plant.cg;
  console.log(`  final pos x ${f(y[0], 3)} y ${f(y[1], 3)} z ${f(y[2], 3)} tilt ${f(sim.plant.tiltDeg(), 2)} vbat ${f(sim.battery.vbat)} V`);
  return r;
}

if (only) run(only);
else V.SCENARIOS.forEach(s => run(s.id));
