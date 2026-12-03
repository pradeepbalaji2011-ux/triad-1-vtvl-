/* =====================================================================
 * pages/analysis.js — Project Analysis Report & Audit Findings
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.analysis = function (rootEl) {
    const { el, pageHead, panel, table, badge, callout } = V.ui;

    rootEl.appendChild(pageHead(
      'Engineering Audit',
      'Project Analysis Report',
      'Findings from code review and live 6-DOF verification across the TRIAD-1 firmware, physics model, and vehicle sizing.'
    ));

    rootEl.appendChild(callout('ok', '<strong>Core Simulation & Sizing Verified:</strong> <code>tools/plant_check.js</code>, all 6 scenarios in <code>tools/flight_test.js</code>, <code>tools/host_test.js</code>, and <code>tools/sizing.py</code> pass cleanly.'));

    rootEl.appendChild(panel('Firmware & Control Audit Findings', table([
      { label: 'Severity', key: 'sev', render: r => badge(r.sev, r.tone) },
      { label: 'Location', key: 'loc' },
      { label: 'Finding', key: 'desc' },
      { label: 'Recommended Fix', key: 'fix' }
    ], [
      { sev: 'HIGH', tone: 'fail', loc: 'assets/firmware/sensors.cpp:100', desc: 'Compile blocker: references Pins::ADC_P_CHAMBER instead of Pins::ADC_P_CHAM defined in config.h.', fix: 'Rename to Pins::ADC_P_CHAM.' },
      { sev: 'HIGH', tone: 'fail', loc: 'assets/firmware/config.h:22,34', desc: 'Pin 14 conflict: both Pins::GPS_TX and Pins::ADC_VBAT are assigned to pin 14.', fix: 'Move GPS or ADC_VBAT to an unused Teensy 4.1 pin.' },
      { sev: 'HIGH', tone: 'warn', loc: 'assets/firmware/main.cpp:97', desc: 'snap.imu_ok = snap.imu_ok && newImu bypasses the 20 ms IMU timeout watchdog in readHousekeeping().', fix: 'Keep the timeout flag from readHousekeeping() rather than ANDing single-tick newImu.' },
      { sev: 'HIGH', tone: 'warn', loc: 'assets/firmware/actuators.cpp:35', desc: 'Actuators::feedback() echoes the rate-limited command rather than real servo position, masking servo jams.', fix: 'Add servo pot feedback wire or separate electrical continuity check.' },
      { sev: 'MED', tone: 'warn', loc: 'estimator.cpp:142 / estimator.js:109', desc: 'propagateLateral() never propagates Pw/Pn covariance matrices, causing GPS update gain to collapse over time.', fix: 'Propagate Pw/Pn with process noise Q_lat when GPS is enabled.' },
      { sev: 'LOW', tone: 'info', loc: 'assets/firmware/sensors.cpp:68-89', desc: 'TFmini-S UART parser does not check the 9th-byte frame checksum.', fix: 'Verify sum(bytes[0..7]) & 0xFF == bytes[8] before accepting distance.' },
      { sev: 'LOW', tone: 'info', loc: 'config.h:45 vs controller.js:31', desc: 'Minor parameter drift: att_i_limit is 3° in C++ vs 6° in JS; bottleL is 2.0 L in config.js vs 1.5 L in sizing.py.', fix: 'Align constants across sizing.py, config.js, and config.h.' }
    ])));

    rootEl.appendChild(panel('Open Engineering Notes (from STATUS.md)', [
      el('p', { class: 'text2', text: '• Wind-gust with position hold enabled can saturate the 6° gimbal if lean command reaches 10° — clamp tiltMaxDeg ≤ rangeDeg minus control margin before enabling GPS hold.' }),
      el('p', { class: 'text2', text: '• Without position hold (baseline BOM has no GPS), the vehicle drifts ~17 m downwind over a 25 s flight in a 2 m/s breeze (expected physics).' }),
      el('p', { class: 'text2', text: '• Teensy 4.1 firmware has only been host-tested; vendor library APIs (SparkFun ICM-42688-P, Adafruit BMP3XX) must be compiled and bench-verified before flight.' })
    ]));
  };
})(typeof window !== 'undefined' ? window : globalThis);
