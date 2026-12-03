/* =====================================================================
 * pages/testing.js — Checklists & Failure Modes and Effects Analysis
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.testing = function (rootEl) {
    const { el, pageHead, panel, table, badge, callout } = V.ui;
    const ck = V.DATA.CHECKLISTS;

    rootEl.appendChild(pageHead('Test & Safety', 'Checklists & FMEA', 'Progressive verification gates (bench -> tether -> free hop) and safety-critical failure modes.'));
    rootEl.appendChild(callout('danger', '<strong>Cryogenic & Pressure Hazard:</strong> Never pressurize LOX tanks indoors or near hydrocarbons. De-energized solenoid vents must fail OPEN.'));

    const mkSteps = (arr) => el('ol', { class: 'steps' }, arr.map(t => el('li', null, el('p', { text: t }))));

    rootEl.appendChild(el('div', { class: 'grid grid-3' },
      panel('1. HIL Bench Gate', mkSteps(ck.bench)),
      panel('2. Pre-Flight Pad Gate', mkSteps(ck.preflight)),
      panel('3. Abort & Safing', mkSteps(ck.abort))
    ));

    rootEl.appendChild(panel('Failure Modes & Effects Analysis (FMEA)', table([
      { label: 'ID', key: 'id' },
      { label: 'Subsystem', key: 'sub' },
      { label: 'Failure Mode', key: 'mode' },
      { label: 'Detection', key: 'detect' },
      { label: 'Autonomous Action', key: 'action' },
      { label: 'Severity', key: 'sev', render: r => badge(r.sev, r.sev === 'Critical' ? 'fail' : r.sev === 'High' ? 'warn' : 'info') }
    ], V.DATA.FMEA)));
  };
})(typeof window !== 'undefined' ? window : globalThis);
