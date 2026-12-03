/* =====================================================================
 * pages/resources.js — CLI commands, references & glossary
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.resources = function (rootEl) {
    const { el, pageHead, panel, table, codeBlock } = V.ui;

    rootEl.appendChild(pageHead('Resources & Reference', 'CLI Tools & Glossary', 'Headless Node, Python, and C++ host verification commands plus engineering definitions.'));

    const cmds = [
      '# Run physics sanity checks (pad rest, ISA, wind, leg drop tests)',
      'node tools/plant_check.js',
      '',
      '# Run all 6 closed-loop 6-DOF scenarios',
      'node tools/flight_test.js',
      '',
      '# Run JS attitude host test with 1.0 deg/s injected gyro bias',
      'node tools/host_test.js out_js.csv 8000 1.0',
      '',
      '# Print vehicle sizing calculations',
      'python tools/sizing.py',
      '',
      '# Compile and run C++ firmware host test (requires g++)',
      'g++ -O2 -std=c++17 -Wall -Iassets/firmware tools/host_test.cpp assets/firmware/controller.cpp assets/firmware/estimator.cpp assets/firmware/failsafe.cpp -o host_test && ./host_test 1.0 8000'
    ].join('\n');

    rootEl.appendChild(panel('Headless Verification Commands', codeBlock('cli-commands.sh', 'bash', cmds)));

    rootEl.appendChild(panel('Engineering Glossary', table([
      { label: 'Term', key: 'term' },
      { label: 'Definition', key: 'def' }
    ], V.DATA.GLOSSARY)));
  };
})(typeof window !== 'undefined' ? window : globalThis);
