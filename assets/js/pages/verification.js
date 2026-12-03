/* =====================================================================
 * pages/verification.js — Design rule checks & batch closed-loop V&V
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.verification = function (rootEl) {
    const { el, pageHead, panel, table, badge, toast } = V.ui;

    rootEl.appendChild(pageHead(
      'Verification & Validation',
      'Design Rules & Closed-Loop Suite',
      'Static engineering checks against live parameters plus browser-executed 6-DOF closed-loop scenario verification.'
    ));

    const panelHost = el('div');
    const simHost = el('div');
    let simResults = null;

    function renderChecks() {
      panelHost.innerHTML = '';
      panelHost.appendChild(panel('Design Readiness Rules (Click a row for rationale)', V.verifyPanel.renderPanel(simResults).root));
    }

    const runBtn = el('button', { type: 'button', class: 'btn btn-primary', text: 'Run All 6 Closed-Loop Scenarios' });
    runBtn.addEventListener('click', () => {
      const rows = [];
      simResults = {};
      V.SCENARIOS.forEach(sc => {
        const sim = new V.Simulation();
        sim.setScenario(sc.id);
        sim.start();
        let n = 0;
        while (!sim.done && n < 400 * 160) { sim.step(); n++; }
        const r = sim.result();
        simResults[sc.id] = r;
        rows.push({
          name: sc.name,
          expect: sc.expect,
          state: r.stateName,
          flags: r.abortNames.join(', ') || 'None',
          alt: `${V.fmt(r.maxAlt, 2)} m`,
          tilt: `${V.fmt(r.maxTiltDeg, 2)}°`,
          tdVz: r.touchdownVz !== null ? `${V.fmt(r.touchdownVz, 2)} m/s` : '–',
          load: `${V.fmt(r.maxLegLoadN, 0)} N`
        });
      });
      simHost.innerHTML = '';
      simHost.appendChild(table([
        { label: 'Scenario', key: 'name' },
        { label: 'Expect', key: 'expect', render: r => badge(r.expect, r.expect === 'PASS' ? 'pass' : r.expect === 'WARN' ? 'warn' : 'fail') },
        { label: 'Final State', key: 'state' },
        { label: 'Failsafes', key: 'flags' },
        { label: 'Max Alt', key: 'alt', num: true },
        { label: 'Max Tilt', key: 'tilt', num: true },
        { label: 'TD Vz', key: 'tdVz', num: true },
        { label: 'Peak Leg Load', key: 'load', num: true }
      ], rows));
      renderChecks();
      toast('Completed all 6 closed-loop 6-DOF scenarios');
    });

    renderChecks();
    rootEl.appendChild(panelHost);
    rootEl.appendChild(panel('Closed-Loop 6-DOF Scenario Runner', [runBtn, el('div', { class: 'mt' }, simHost)]));
  };
})(typeof window !== 'undefined' ? window : globalThis);
