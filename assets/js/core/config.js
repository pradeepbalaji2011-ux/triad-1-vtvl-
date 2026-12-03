/* =====================================================================
 * config.js — EDITABLE DEFAULTS for the TRIAD-1 reference design.
 *
 * Every number here is a design assumption or a first-order sizing result
 * (see tools/sizing.py / docs), NOT a measurement of any real vehicle.
 * Change a value in the "Parameters" page (or any calculator) and every
 * calculator, diagram, simulation and verification rule re-computes.
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const { G0, DEG, RAD, clamp } = V;

  V.MATERIALS = {
    // Yield / ultimate at room temperature. Hot strength is lower: the thermal
    // check in the verification panel warns about that separately.
    chamber: {
      'C11000 copper (annealed)': { name: 'C11000 copper (annealed)', yield: 70e6, ultimate: 220e6, k: 390, note: 'Excellent conductivity, low hot strength; anneals further when hot.' },
      'C18150 CuCrZr': { name: 'C18150 CuCrZr', yield: 350e6, ultimate: 450e6, k: 320, note: 'Precipitation-hardened copper: best compromise for regen chambers.' },
      '304 stainless': { name: '304 stainless', yield: 215e6, ultimate: 505e6, k: 16, note: 'Cheap and easy to weld; poor conductivity -> needs film cooling or ablative liner.' },
      'Inconel 718': { name: 'Inconel 718', yield: 1030e6, ultimate: 1240e6, k: 11, note: 'Very strong when hot, expensive, hard to machine; low conductivity.' }
    },
    tank: {
      '6061-T6 (as-welded)': { name: '6061-T6 (as-welded)', yield: 165e6, ultimate: 230e6, note: 'Use the heat-affected-zone strength for TIG-welded domes.' },
      '6061-T6 (unwelded)': { name: '6061-T6 (unwelded)', yield: 276e6, ultimate: 310e6, note: 'Only valid if the pressure boundary is seamless (no welds).' },
      '5083-H116 (as-welded)': { name: '5083-H116 (as-welded)', yield: 228e6, ultimate: 310e6, note: 'Marine alloy, weldable without large strength loss; heavier.' },
      'CFRP over aluminium liner': { name: 'CFRP over aluminium liner', yield: 600e6, ultimate: 1200e6, note: 'Composite overwrap: light, but needs liner, proof testing and process control.' }
    },
    frame: {
      'Carbon fiber (pultruded tube)': { E: 120e9, density: 1600, note: 'Pultruded CFRP tube, longitudinal modulus ~120 GPa (typical vendor data).' },
      '6061-T6 aluminium tube': { E: 69e9, density: 2700, note: 'Cheaper, heavier, easy to machine; good for the first article.' },
      '4130 steel tube (normalized)': { E: 205e9, density: 7850, note: 'Very stiff and tough; heaviest option.' }
    }
  };

  V.DEFAULT_CONFIG = {
    meta: { vehicleName: 'TRIAD-1', revision: '0.3.0', region: 'US (FAA)' },
    engine: {
      thrustN: 320, pcBar: 15, expansionRatio: 3.0, gamma: 1.22, cstar: 1680, cstarEfficiency: 0.95,
      chamberToThroat: 3.0, lstar: 1.2, nozzleLengthMm: 25, wallMm: 2.0, material: 'C11000 copper (annealed)',
      injectorDropBar: 3.0, minThrottle: 0.30, maxThrottle: 1.0, responseTau: 0.12, igniterLeadS: 0.6,
      cooling: 'Regenerative (ethanol)', chamberTempC: 2900, coolantH: 6000, hotStrengthFrac: 0.35,
      misalignmentMm: 1
    },
    propellant: {
      of: 1.35, loxMassKg: 3.5, fuelMassKg: 2.6, loxDensity: 1141, fuelDensity: 789,
      pressurant: 'N2', bottleL: 2.0, bottleBar: 300, regulatorBar: 20, meopBar: 22, reliefBar: 24,
      tankODmm: 110, tankWallMm: 2.0, tankVolumeL: 4.2, tankMaterial: '6061-T6 (as-welded)', cleaning: 'LOX-clean (ASTM G93 / CGA 4.1, Level I)'
    },
    masses: { // dry masses in kg; scale is a global multiplier used by the simulator mass slider
      structure: 3.2, tanks: 4.3, engine: 2.4, plumbing: 1.8, avionics: 1.4, tvc: 0.5, scale: 1.0
    },
    stations: { // z of each mass group above the foot plane (m)
      engine: 0.20, plumbing: 0.35, structure: 0.40, tanks: 0.545, bottle: 0.70, avionics: 0.45
    },
    geometry: {
      frameMaterial: 'Carbon fiber (pultruded tube)', baseRingZ: 0.30, podBottomZ: 0.31, podLength: 0.515, pivotZ: 0.215,
      footRadius: 0.50, legODmm: 22, legIDmm: 18, legK: 1.0, legAllowLoadN: 2500, landingStrokeM: 0.04,
      cpZ: 0.50, sideAreaM2: 0.14, frontAreaM2: 0.045, cd: 1.1, antennaHeightM: 0.15
    },
    tvc: {
      rangeDeg: 6, actuator: 'DS3218-style digital servo (20 kg·cm, 0.15 s/60°) + pushrod',
      hornRadiusMm: 20, leverArmMm: 35, servoTorqueKgCm: 20, servoSpeedS60: 0.15, servoBandwidthHz: 8, deadbandDeg: 0.1
    },
    avionics: {
      fc: 'Teensy 4.1', imu: 'ICM-42688-P', imuRateHz: 1000, baro: 'BMP390', baroRateHz: 50,
      rangeFinder: 'TFmini-S (12 m)', rangeRateHz: 100, rangeMaxM: 12, loopRateHz: 400, telemetryRateHz: 50,
      radio: 'RFD900x (915 MHz, diversity)', positionSource: 'none'
    },
    electrical: {
      battery: '2S LiPo 1300 mAh', cellsS: 2, capacitymAh: 1300, missionMinutes: 20, reserveFrac: 0.4,
      harnessLengthM: 1.0, fuseMainA: 10, reg5VA: 5, reg3V3A: 0.5, minVoltageV: 6.6, servoRailV: 6.0,
      loads: { fc: 0.15, sensors: 0.20, radioRx: 0.30, radioTx: 1.2, gps: 0.05, servoEachAvg: 0.4, servoEachPeak: 2.5, servoCount: 2,
        valveEach: 1.0, valveCount: 3, valveMoveS: 1.5, igniter: 3.0, igniterS: 2.0 }
    },
    mission: {
      hoverAltM: 5, hoverTimeS: 15, descentRateMps: 0.8, maxWindMps: 8, tempMinC: 5, tempMaxC: 35, siteAltitudeM: 0,
      maxRangeKm: 1.0, freqMHz: 915, txPowerDbm: 20, txGainDbi: 2, rxGainDbi: 3, cableLossDb: 2, rxSensitivityDbm: -100, requiredMarginDb: 20
    },
    gains: {
      kpAtt: 26, kdAtt: 5.5, kiAtt: 2, kpz: 1.0, kvAlt: 3.0, kiAlt: 0.5,
      kpPosRadPerM: 0.0255, kdPosRadSPerM: 0.0815, tiltMaxDeg: 10, tiltAbortDeg: 20, posHold: false
    }
  };

  /** Editor schema: drives the Parameters page (grouped numeric fields). */
  V.CONFIG_SCHEMA = [
    { group: 'Vehicle', path: 'meta.vehicleName', label: 'Vehicle name', type: 'text' },
    { group: 'Vehicle', path: 'meta.region', label: 'Regulatory region', type: 'select', options: ['US (FAA)', 'UK (CAA)', 'EU (national space authority)', 'Other (check local rules)'] },
    { group: 'Engine', path: 'engine.thrustN', label: 'Nominal thrust', unit: 'N', min: 50, max: 3000, step: 5 },
    { group: 'Engine', path: 'engine.pcBar', label: 'Chamber pressure', unit: 'bar', min: 2, max: 100, step: 0.5 },
    { group: 'Engine', path: 'engine.expansionRatio', label: 'Nozzle area ratio ε = Ae/At', unit: '', min: 1.2, max: 20, step: 0.1 },
    { group: 'Engine', path: 'engine.gamma', label: 'Ratio of specific heats γ', unit: '', min: 1.1, max: 1.4, step: 0.01 },
    { group: 'Engine', path: 'engine.cstar', label: 'Characteristic velocity c* (theoretical)', unit: 'm/s', min: 1200, max: 1900, step: 5 },
    { group: 'Engine', path: 'engine.cstarEfficiency', label: 'c* combustion efficiency η', unit: '', min: 0.7, max: 1.0, step: 0.01 },
    { group: 'Engine', path: 'engine.chamberToThroat', label: 'Contraction ratio Ac/At', unit: '', min: 1.5, max: 8, step: 0.1 },
    { group: 'Engine', path: 'engine.lstar', label: 'Characteristic chamber length L*', unit: 'm', min: 0.5, max: 3, step: 0.05 },
    { group: 'Engine', path: 'engine.wallMm', label: 'Chamber wall thickness', unit: 'mm', min: 0.5, max: 8, step: 0.1 },
    { group: 'Engine', path: 'engine.material', label: 'Chamber material', type: 'select', options: Object.keys(V.MATERIALS.chamber) },
    { group: 'Engine', path: 'engine.injectorDropBar', label: 'Injector pressure drop ΔP', unit: 'bar', min: 0, max: 30, step: 0.1 },
    { group: 'Engine', path: 'engine.minThrottle', label: 'Minimum throttle', unit: '', min: 0.1, max: 0.8, step: 0.01 },
    { group: 'Engine', path: 'engine.responseTau', label: 'Thrust response time constant', unit: 's', min: 0.02, max: 1, step: 0.01 },
    { group: 'Engine', path: 'engine.chamberTempC', label: 'Adiabatic flame temperature (est.)', unit: '°C', min: 1800, max: 3400, step: 10 },
    { group: 'Engine', path: 'engine.misalignmentMm', label: 'Thrust misalignment offset', unit: 'mm', min: 0, max: 10, step: 0.1 },
    { group: 'Propellant & tanks', path: 'propellant.of', label: 'Mixture ratio O/F (design)', unit: '', min: 0.8, max: 2.5, step: 0.01 },
    { group: 'Propellant & tanks', path: 'propellant.loxMassKg', label: 'LOX load', unit: 'kg', min: 0.2, max: 60, step: 0.05 },
    { group: 'Propellant & tanks', path: 'propellant.fuelMassKg', label: 'Ethanol load', unit: 'kg', min: 0.2, max: 60, step: 0.05 },
    { group: 'Propellant & tanks', path: 'propellant.pressurant', label: 'Pressurant', type: 'select', options: ['N2', 'He'] },
    { group: 'Propellant & tanks', path: 'propellant.bottleL', label: 'Pressurant bottle volume', unit: 'L', min: 0.2, max: 20, step: 0.1 },
    { group: 'Propellant & tanks', path: 'propellant.bottleBar', label: 'Bottle charge pressure', unit: 'bar', min: 50, max: 450, step: 5 },
    { group: 'Propellant & tanks', path: 'propellant.regulatorBar', label: 'Regulated tank pressure', unit: 'bar', min: 5, max: 60, step: 0.5 },
    { group: 'Propellant & tanks', path: 'propellant.meopBar', label: 'Tank MEOP', unit: 'bar', min: 5, max: 80, step: 0.5 },
    { group: 'Propellant & tanks', path: 'propellant.reliefBar', label: 'Tank relief valve set pressure', unit: 'bar', min: 5, max: 120, step: 0.5 },
    { group: 'Propellant & tanks', path: 'propellant.tankODmm', label: 'Tank outer diameter', unit: 'mm', min: 40, max: 300, step: 1 },
    { group: 'Propellant & tanks', path: 'propellant.tankWallMm', label: 'Tank wall thickness', unit: 'mm', min: 0.5, max: 10, step: 0.1 },
    { group: 'Propellant & tanks', path: 'propellant.tankVolumeL', label: 'Tank internal volume (each)', unit: 'L', min: 0.3, max: 60, step: 0.1 },
    { group: 'Propellant & tanks', path: 'propellant.tankMaterial', label: 'Tank material', type: 'select', options: Object.keys(V.MATERIALS.tank) },
    { group: 'Mass budget', path: 'masses.structure', label: 'Structure (frame, rings, legs)', unit: 'kg', min: 0.5, max: 100, step: 0.05 },
    { group: 'Mass budget', path: 'masses.tanks', label: 'Tanks + pressurant bottle', unit: 'kg', min: 0.2, max: 100, step: 0.05 },
    { group: 'Mass budget', path: 'masses.engine', label: 'Engine + mount', unit: 'kg', min: 0.2, max: 100, step: 0.05 },
    { group: 'Mass budget', path: 'masses.plumbing', label: 'Plumbing + valves', unit: 'kg', min: 0.1, max: 100, step: 0.05 },
    { group: 'Mass budget', path: 'masses.avionics', label: 'Avionics + battery + harness', unit: 'kg', min: 0.1, max: 100, step: 0.05 },
    { group: 'Mass budget', path: 'masses.tvc', label: 'TVC actuators', unit: 'kg', min: 0.05, max: 50, step: 0.01 },
    { group: 'Geometry & legs', path: 'geometry.footRadius', label: 'Foot radius (axle to foot pad)', unit: 'm', min: 0.2, max: 2.5, step: 0.01 },
    { group: 'Geometry & legs', path: 'geometry.baseRingZ', label: 'Base ring height above foot plane', unit: 'm', min: 0.1, max: 1.5, step: 0.01 },
    { group: 'Geometry & legs', path: 'geometry.podLength', label: 'Pod length', unit: 'm', min: 0.2, max: 3, step: 0.01 },
    { group: 'Geometry & legs', path: 'geometry.pivotZ', label: 'Gimbal pivot height', unit: 'm', min: 0.05, max: 1, step: 0.005 },
    { group: 'Geometry & legs', path: 'geometry.legODmm', label: 'Leg tube OD', unit: 'mm', min: 6, max: 60, step: 0.5 },
    { group: 'Geometry & legs', path: 'geometry.legIDmm', label: 'Leg tube ID', unit: 'mm', min: 4, max: 55, step: 0.5 },
    { group: 'Geometry & legs', path: 'geometry.frameMaterial', label: 'Frame / leg material', type: 'select', options: Object.keys(V.MATERIALS.frame) },
    { group: 'Geometry & legs', path: 'geometry.legAllowLoadN', label: 'Allowable load per leg (fitting/bond)', unit: 'N', min: 200, max: 20000, step: 50 },
    { group: 'Geometry & legs', path: 'geometry.landingStrokeM', label: 'Landing energy stroke (pad + soil)', unit: 'm', min: 0.005, max: 0.3, step: 0.005 },
    { group: 'Geometry & legs', path: 'geometry.cpZ', label: 'Aerodynamic centre of pressure z', unit: 'm', min: 0.1, max: 2, step: 0.01 },
    { group: 'Geometry & legs', path: 'geometry.sideAreaM2', label: 'Lateral wind area', unit: 'm²', min: 0.01, max: 2, step: 0.005 },
    { group: 'Geometry & legs', path: 'geometry.cd', label: 'Drag coefficient', unit: '', min: 0.3, max: 2, step: 0.05 },
    { group: 'TVC', path: 'tvc.rangeDeg', label: 'Gimbal range (±)', unit: '°', min: 2, max: 15, step: 0.5 },
    { group: 'TVC', path: 'tvc.hornRadiusMm', label: 'Servo horn radius', unit: 'mm', min: 5, max: 60, step: 1 },
    { group: 'TVC', path: 'tvc.leverArmMm', label: 'Nozzle lever arm (pivot to pushrod)', unit: 'mm', min: 10, max: 150, step: 1 },
    { group: 'TVC', path: 'tvc.servoTorqueKgCm', label: 'Servo stall torque', unit: 'kg·cm', min: 1, max: 100, step: 0.5 },
    { group: 'TVC', path: 'tvc.servoSpeedS60', label: 'Servo speed (60° no load)', unit: 's', min: 0.03, max: 1, step: 0.01 },
    { group: 'TVC', path: 'tvc.servoBandwidthHz', label: 'Servo bandwidth (est.)', unit: 'Hz', min: 1, max: 30, step: 0.5 },
    { group: 'Avionics', path: 'avionics.fc', label: 'Flight computer', type: 'select', options: ['Teensy 4.1', 'STM32F405 / STM32F765', 'Other'] },
    { group: 'Avionics', path: 'avionics.imu', label: 'IMU', type: 'select', options: ['ICM-42688-P', 'BNO085', 'ICM-42688-P + BNO085 (redundant)'] },
    { group: 'Avionics', path: 'avionics.imuRateHz', label: 'IMU sample rate', unit: 'Hz', min: 50, max: 8000, step: 10 },
    { group: 'Avionics', path: 'avionics.baro', label: 'Barometer', type: 'select', options: ['BMP390', 'BMP280', 'MS5611'] },
    { group: 'Avionics', path: 'avionics.baroRateHz', label: 'Barometer rate', unit: 'Hz', min: 5, max: 200, step: 5 },
    { group: 'Avionics', path: 'avionics.rangeFinder', label: 'Rangefinder', type: 'select', options: ['TFmini-S (12 m)', 'VL53L1X (4 m)', 'None'] },
    { group: 'Avionics', path: 'avionics.loopRateHz', label: 'Control loop rate', unit: 'Hz', min: 50, max: 2000, step: 10 },
    { group: 'Avionics', path: 'avionics.telemetryRateHz', label: 'Telemetry rate', unit: 'Hz', min: 1, max: 200, step: 1 },
    { group: 'Electrical', path: 'electrical.cellsS', label: 'Battery cells (LiPo S count)', unit: 'S', min: 2, max: 12, step: 1 },
    { group: 'Electrical', path: 'electrical.capacitymAh', label: 'Battery capacity', unit: 'mAh', min: 100, max: 20000, step: 50 },
    { group: 'Electrical', path: 'electrical.missionMinutes', label: 'Mission + pad time', unit: 'min', min: 2, max: 180, step: 1 },
    { group: 'Electrical', path: 'electrical.reserveFrac', label: 'Required reserve', unit: '', min: 0, max: 0.7, step: 0.05 },
    { group: 'Electrical', path: 'electrical.fuseMainA', label: 'Main fuse', unit: 'A', min: 1, max: 60, step: 1 },
    { group: 'Electrical', path: 'electrical.reg5VA', label: '5 V regulator current rating', unit: 'A', min: 0.5, max: 30, step: 0.5 },
    { group: 'Electrical', path: 'electrical.reg3V3A', label: '3.3 V rail budget', unit: 'A', min: 0.1, max: 3, step: 0.1 },
    { group: 'Electrical', path: 'electrical.harnessLengthM', label: 'Typical harness run (one way)', unit: 'm', min: 0.1, max: 10, step: 0.1 },
    { group: 'Mission', path: 'mission.hoverAltM', label: 'Target hover altitude', unit: 'm', min: 1, max: 50, step: 0.5 },
    { group: 'Mission', path: 'mission.hoverTimeS', label: 'Hover duration', unit: 's', min: 1, max: 300, step: 1 },
    { group: 'Mission', path: 'mission.descentRateMps', label: 'Commanded descent rate', unit: 'm/s', min: 0.2, max: 3, step: 0.1 },
    { group: 'Mission', path: 'mission.maxWindMps', label: 'Max allowable wind', unit: 'm/s', min: 0, max: 30, step: 0.5 },
    { group: 'Mission', path: 'mission.tempMinC', label: 'Minimum ambient temperature', unit: '°C', min: -30, max: 20, step: 1 },
    { group: 'Mission', path: 'mission.tempMaxC', label: 'Maximum ambient temperature', unit: '°C', min: 0, max: 60, step: 1 },
    { group: 'Mission', path: 'mission.siteAltitudeM', label: 'Launch site altitude', unit: 'm', min: 0, max: 5000, step: 10 },
    { group: 'Telemetry link', path: 'mission.maxRangeKm', label: 'Max slant range', unit: 'km', min: 0.1, max: 100, step: 0.1 },
    { group: 'Telemetry link', path: 'mission.txPowerDbm', label: 'Transmit power', unit: 'dBm', min: -10, max: 30, step: 1 },
    { group: 'Telemetry link', path: 'mission.rxSensitivityDbm', label: 'Receiver sensitivity', unit: 'dBm', min: -120, max: -60, step: 1 },
    { group: 'Telemetry link', path: 'mission.requiredMarginDb', label: 'Required link margin', unit: 'dB', min: 5, max: 40, step: 1 },
    { group: 'Control gains', path: 'gains.kpAtt', label: 'Attitude Kp', unit: 'N·m/rad', min: 0, max: 500, step: 0.5 },
    { group: 'Control gains', path: 'gains.kdAtt', label: 'Attitude Kd', unit: 'N·m·s/rad', min: 0, max: 100, step: 0.1 },
    { group: 'Control gains', path: 'gains.kiAtt', label: 'Attitude Ki', unit: 'N·m/rad·s', min: 0, max: 50, step: 0.1 },
    { group: 'Control gains', path: 'gains.kpz', label: 'Altitude → velocity gain Kp_z', unit: '1/s', min: 0, max: 5, step: 0.05 },
    { group: 'Control gains', path: 'gains.kvAlt', label: 'Velocity → acceleration gain Kv', unit: '1/s', min: 0, max: 30, step: 0.1 },
    { group: 'Control gains', path: 'gains.kiAlt', label: 'Velocity integral Ki', unit: '1/s²', min: 0, max: 30, step: 0.1 },
    { group: 'Control gains', path: 'gains.tiltMaxDeg', label: 'Max commanded lean', unit: '°', min: 1, max: 30, step: 0.5 },
    { group: 'Control gains', path: 'gains.tiltAbortDeg', label: 'Tilt abort limit', unit: '°', min: 5, max: 60, step: 1 }
  ];

  /** Supersonic Mach number for a given area ratio (bisection). */
  function machFromAreaRatio(er, g) {
    let lo = 1.0001, hi = 50;
    for (let i = 0; i < 80; i++) {
      const m = 0.5 * (lo + hi);
      const f = (1 / m) * Math.pow((2 / (g + 1)) * (1 + (g - 1) / 2 * m * m), (g + 1) / (2 * (g - 1)));
      if (f > er) hi = m; else lo = m;
    }
    return 0.5 * (lo + hi);
  }

  /** All quantities that follow from the editable defaults. */
  V.derive = function (c) {
    const e = c.engine, p = c.propellant, g = c.geometry, m = c.masses;
    const d = {};
    const pc = e.pcBar * 1e5, pa = 101325 * Math.pow(1 - 2.25577e-5 * c.mission.siteAltitudeM, 5.25588);
    // --- nozzle / performance (1-D isentropic relations, Sutton ch. 3)
    const me = machFromAreaRatio(e.expansionRatio, e.gamma);
    const pe = pc * Math.pow(1 + (e.gamma - 1) / 2 * me * me, -e.gamma / (e.gamma - 1));
    const gm = e.gamma;
    const cfMom = Math.sqrt(2 * gm * gm / (gm - 1) * Math.pow(2 / (gm + 1), (gm + 1) / (gm - 1)) * (1 - Math.pow(pe / pc, (gm - 1) / gm)));
    d.cf = cfMom + e.expansionRatio * (pe - pa) / pc;
    d.machExit = me; d.peBar = pe / 1e5; d.ambientPa = pa;
    d.cstarEff = e.cstar * e.cstarEfficiency;
    d.isp = d.cstarEff * d.cf / G0;                     // s, sea level (or site altitude)
    d.mdot = e.thrustN / (d.isp * G0);                  // kg/s at full throttle
    d.at = d.mdot * d.cstarEff / pc;                    // throat area m2
    d.dt = Math.sqrt(4 * d.at / Math.PI);
    d.de = d.dt * Math.sqrt(e.expansionRatio);
    d.dc = e.chamberToThroat * d.dt;
    d.vc = e.lstar * d.at;
    d.ac = Math.PI * d.dc * d.dc / 4;
    const lConv = 0.35 * d.dc, vConv = Math.PI * lConv / 12 * (d.dc * d.dc + d.dc * d.dt + d.dt * d.dt);
    d.lc = Math.max(0.01, (d.vc - vConv) / d.ac);
    d.massFlowOx = d.mdot * p.of / (1 + p.of);
    d.massFlowFuel = d.mdot / (1 + p.of);
    d.exitMachOverexpanded = pe < pa;
    // --- propellant volumes and loads
    d.mLox = p.loxMassKg; d.mFuel = p.fuelMassKg; d.mProp = d.mLox + d.mFuel;
    d.ofActual = d.mLox / d.mFuel;
    d.vLox = d.mLox / p.loxDensity; d.vFuel = d.mFuel / p.fuelDensity;
    d.ullageLox = 1 - d.vLox / (p.tankVolumeL / 1000); d.ullageFuel = 1 - d.vFuel / (p.tankVolumeL / 1000);
    // (propellant centroid is computed after the tank geometry below — see zPropFull)
    const podTank = p.tankVolumeL / 1000, ri = p.tankODmm / 2000 - p.tankWallMm / 1000;
    const vDome = 2 / 3 * Math.PI * Math.pow(ri, 3);
    d.tankCylLen = Math.max(0.01, (podTank - 2 * vDome) / (Math.PI * ri * ri));
    d.tankLength = d.tankCylLen + 2 * ri + 2 * p.tankWallMm / 1000;
    d.tankShellMass = (Math.PI * p.tankODmm / 1000 * d.tankCylLen + 2.2 * Math.PI * ri * ri) * p.tankWallMm / 1000 * 2700 + 0.35;
    // pressurant (isothermal, ideal gas): pressurise both tanks to MEOP + follow propellant out
    const n2need = (2 * podTank * p.meopBar + (d.vLox + d.vFuel) * p.meopBar) * 1000; // bar·L
    const usable = p.bottleL * (p.bottleBar - p.meopBar * 1.1);
    d.pressurantNeededBarL = n2need; d.pressurantUsableBarL = usable; d.pressurantMargin = usable / n2need;
    // --- masses
    const sc = m.scale;
    d.mDryGroups = { structure: m.structure * sc, tanks: m.tanks * sc, engine: m.engine * sc, plumbing: m.plumbing * sc, avionics: m.avionics * sc, tvc: m.tvc * sc };
    d.mDry = Object.values(d.mDryGroups).reduce((a, b) => a + b, 0);
    d.m0 = d.mDry + d.mProp;
    d.twLiftoff = e.thrustN / (d.m0 * G0);
    d.twBurnout = e.thrustN / (d.mDry * G0);
    d.hoverThrottleLiftoff = 1 / d.twLiftoff; d.hoverThrottleBurnout = 1 / d.twBurnout;
    d.burnTime = d.mProp / d.mdot;
    d.hoverTime = d.isp * G0 / G0 * Math.log(d.m0 / d.mDry);   // s at T = mg (Isp·g0/g · ln(m0/mf))
    d.deltaV = d.isp * G0 * Math.log(d.m0 / d.mDry);
    // --- mass properties (z above the foot plane)
    const st = c.stations;
    // tank shells sit at the pod mid-height, the pressurant bottle (remainder of the group) near the pod top
    const tankShellShare = Math.min(1, 2 * d.tankShellMass / Math.max(0.01, d.mDryGroups.tanks));   // both shells incl. fittings
    // liquid centroid in one tank with hemispherical ends: bottom dome (centroid 3R/8 above its flat face) + cylinder part
    const tankLiquidZ = (vol) => {
      const hCyl = Math.max(0, (vol - vDome) / (Math.PI * ri * ri));
      const zDome = g.podBottomZ + ri - 0.375 * ri;
      if (vol <= vDome) return zDome;
      return (vDome * zDome + (vol - vDome) * (g.podBottomZ + ri + hCyl / 2)) / vol;
    };
    d.zLox = tankLiquidZ(d.vLox); d.zFuel = tankLiquidZ(d.vFuel);
    d.zPropFull = (d.mLox * d.zLox + d.mFuel * d.zFuel) / d.mProp;
    d.propCentroidFrac = (d.zPropFull - g.podBottomZ) / g.podLength;   // fraction of the pod height
    // shared with physics/massprops.js: dry mass items [mass, z, name] and the liquid-centroid helper
    d.massItems = [['engine', d.mDryGroups.engine + d.mDryGroups.tvc, st.engine], ['plumbing', d.mDryGroups.plumbing, st.plumbing],
      ['structure', d.mDryGroups.structure, st.structure], ['tank shells', d.mDryGroups.tanks * tankShellShare, st.tanks],
      ['pressurant bottle', d.mDryGroups.tanks * (1 - tankShellShare), st.bottle], ['avionics', d.mDryGroups.avionics, st.avionics]];
    d.tankLiquidZ = tankLiquidZ; d.vDome = vDome; d.ri = ri;
    const items = d.massItems.map(it => [it[1], it[2]]);
    let mz = 0; items.forEach(it => { mz += it[0] * it[1]; });
    d.zCgDry = mz / d.mDry;
    d.zCgLiftoff = (mz + d.mProp * d.zPropFull) / d.m0;
    d.zCgBurnout = d.zCgDry;
    d.leverArm = d.zCgLiftoff - g.pivotZ;
    d.leverArmBurnout = d.zCgDry - g.pivotZ;
    let J = 0; items.forEach(it => { J += it[0] * Math.pow(it[1] - d.zCgLiftoff, 2); });
    J += d.mProp * Math.pow(d.zPropFull - d.zCgLiftoff, 2);
    d.J = J * 1.15; // +15% for lateral mass offsets and the leg tubes
    d.JBurnout = (() => { let j = 0; items.forEach(it => { j += it[0] * Math.pow(it[1] - d.zCgDry, 2); }); return j * 1.15; })();
    // --- legs
    const rPod = p.tankODmm / 1000 / Math.sqrt(3);
    d.bodyWidth = 2 * (rPod + p.tankODmm / 2000);
    d.rPodAxis = rPod;
    d.legAttachR = rPod + 0.011;
    d.legRun = g.footRadius - d.legAttachR; d.legRise = g.baseRingZ;
    d.legLength = Math.hypot(d.legRun, d.legRise);
    d.legSplayDeg = Math.atan2(d.legRun, d.legRise) * RAD;
    d.footprintDiameter = 2 * g.footRadius;
    d.tipOverDeg = Math.atan((g.footRadius / 2) / d.zCgLiftoff) * RAD;   // worst case: about the edge between two feet
    d.vehicleHeight = g.baseRingZ + g.podLength + 0.01 + g.antennaHeightM;
    const D = g.legODmm / 1000, di = g.legIDmm / 1000;
    d.legI = Math.PI / 64 * (Math.pow(D, 4) - Math.pow(di, 4));
    const E = (V.MATERIALS.frame[g.frameMaterial] || {}).E || 120e9;
    d.legE = E;
    d.legPcr = Math.PI * Math.PI * E * d.legI / Math.pow(g.legK * d.legLength, 2);
    const a = Math.pow(1.0, 2) / (2 * g.landingStrokeM);
    d.legLoadAt1mps = d.mDry * (G0 + a) / 3 / Math.cos(d.legSplayDeg * DEG);
    d.vMaxLeg = Math.sqrt(Math.max(0, 2 * g.landingStrokeM * (3 * g.legAllowLoadN * Math.cos(d.legSplayDeg * DEG) / d.mDry - G0)));
    // --- aero
    d.windForceAtMax = 0.5 * 1.225 * Math.pow(c.mission.maxWindMps, 2) * g.cd * g.sideAreaM2;
    d.tiltForMaxWindDeg = Math.atan(d.windForceAtMax / (d.mDry * G0)) * RAD;
    d.cpCgMargin = d.zCgLiftoff - g.cpZ; // positive = CG ahead (below) CP -> statically stable in the pitch sense
    // --- TVC
    const t = c.tvc;
    d.tvcTorquePerRad = e.thrustN * d.leverArm;
    d.tvcTorqueMax = e.thrustN * d.leverArm * Math.sin(t.rangeDeg * DEG);
    d.angAccMax = d.tvcTorqueMax / d.J;
    d.hingeTorqueMax = t.servoTorqueKgCm * 0.0980665 * (t.leverArmMm / t.hornRadiusMm);
    d.gimbalRateMaxDeg = (60 / t.servoSpeedS60) * (t.hornRadiusMm / t.leverArmMm);
    d.misalignTorque = e.thrustN * e.misalignmentMm / 1000;
    d.gimbalForMisalignDeg = Math.atan(d.misalignTorque / d.tvcTorquePerRad) * RAD;
    // --- link budget (Friis)
    const fspl = 20 * Math.log10(Math.max(0.001, c.mission.maxRangeKm)) + 20 * Math.log10(c.mission.freqMHz) + 32.44;
    d.fspl = fspl;
    d.prxDbm = c.mission.txPowerDbm + c.mission.txGainDbi + c.mission.rxGainDbi - c.mission.cableLossDb - fspl;
    d.linkMarginDb = d.prxDbm - c.mission.rxSensitivityDbm;
    // --- attitude loop (linearised): wn, zeta, crossover
    const wn = Math.sqrt(c.gains.kpAtt / d.J);
    d.wnAtt = wn; d.zetaAtt = c.gains.kdAtt / (2 * Math.sqrt(c.gains.kpAtt * d.J));
    d.wnAlt = Math.sqrt(c.gains.kpz * c.gains.kvAlt); d.zetaAlt = Math.sqrt(c.gains.kvAlt / c.gains.kpz) / 2;
    return d;
  };

  /**
   * Fixed layout of TRIAD-1 (azimuths in degrees, counter-clockwise from +x, seen from above).
   * Three pods on a 0/120/240 pattern; each leg is a two-strut truss that runs between two
   * adjacent pods down to a foot on the 60/180/300 pattern, so the feet sit between the pods.
   */
  V.LAYOUT = {
    podAnglesDeg: [0, 120, 240],
    legAnglesDeg: [60, 180, 300],
    nozzleExitBelowPivotM: 0.125,   // nozzle exit plane is 0.125 m below the gimbal pivot (0.09 m above the foot plane)
    rangeMountAbovePivotM: 0.085    // rangefinder on the base ring: 0.30 m above the foot plane
  };

  /** Deep clone + path helpers used by the store and the editors */
  V.deepClone = o => JSON.parse(JSON.stringify(o));
  V.getPath = function (o, path) { return path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o); };
  V.setPath = function (o, path, v) { const ks = path.split('.'); const k = ks.pop(); let t = o; ks.forEach(x => { t = t[x]; }); t[k] = v; };
})(typeof window !== 'undefined' ? window : globalThis);
