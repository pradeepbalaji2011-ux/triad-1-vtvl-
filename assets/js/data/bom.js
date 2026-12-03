/* =====================================================================
 * data/bom.js — reference Bill of Materials (educational baseline)
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.DATA = V.DATA || {};

  V.DATA.BOM = [
    { sub: 'Avionics', part: 'Teensy 4.1 (ARM Cortex-M7)', qty: 1, massKg: 0.02, costUsd: 32, crit: true, note: '400 Hz flight loop + microSD logger' },
    { sub: 'Avionics', part: 'ICM-42688-P 6-axis IMU breakout', qty: 1, massKg: 0.01, costUsd: 18, crit: true, note: 'SPI0 @ 1 kHz, ±8 g / ±2000 dps' },
    { sub: 'Avionics', part: 'BMP390 barometric altimeter', qty: 1, massKg: 0.01, costUsd: 12, crit: false, note: 'I2C0 (0x76) @ 50 Hz fallback' },
    { sub: 'Avionics', part: 'TFmini-S LiDAR rangefinder (12 m)', qty: 1, massKg: 0.05, costUsd: 40, crit: true, note: 'UART2 @ 100 Hz, 0.30 m pad offset' },
    { sub: 'Avionics', part: 'RFD900x 915 MHz telemetry modem', qty: 2, massKg: 0.06, costUsd: 180, crit: true, note: 'Air + ground link, 50 Hz binary packets' },
    { sub: 'Electrical', part: '2S LiPo 1300 mAh pack + main fuse', qty: 1, massKg: 0.09, costUsd: 24, crit: true, note: 'Min abort threshold 6.6 V' },
    { sub: 'Electrical', part: '5 V / 6 V dual BEC + harness', qty: 1, massKg: 0.16, costUsd: 35, crit: false, note: 'Isolated servo rail + high-side valve drivers' },
    { sub: 'TVC', part: 'DS3218-style digital servo (20 kg·cm)', qty: 2, massKg: 0.14, costUsd: 40, crit: true, note: 'Pushrod 20 mm horn / 35 mm nozzle lever' },
    { sub: 'TVC', part: '2-axis gimbal yoke + bearings + pushrods', qty: 1, massKg: 0.36, costUsd: 95, crit: true, note: '±6° mechanical stops' },
    { sub: 'Propulsion', part: 'C11000 copper regen chamber + nozzle', qty: 1, massKg: 2.40, costUsd: 450, crit: true, note: '320 N @ 15 bar, ε = 3.0' },
    { sub: 'Propulsion', part: 'Main ball valves + N2 solenoid + vents + igniter', qty: 1, massKg: 1.80, costUsd: 380, crit: true, note: 'De-energized open vents (fail-safe)' },
    { sub: 'Propellant', part: '6061-T6 welded propellant tanks (4.2 L)', qty: 2, massKg: 2.70, costUsd: 420, crit: true, note: 'LOX + ethanol, 22 bar MEOP, LOX-clean' },
    { sub: 'Propellant', part: '300 bar N2 COPV bottle (2.0 L) + reg', qty: 1, massKg: 1.60, costUsd: 260, crit: true, note: 'Regulated 20 bar feed' },
    { sub: 'Structure', part: 'Carbon fiber tubes + Al base/top rings + feet', qty: 1, massKg: 3.20, costUsd: 290, crit: true, note: '3-pod truss, 2500 N/leg allowable' }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
