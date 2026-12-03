/* =====================================================================
 * pages/overview.js — Landing overview & quick navigation
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.overview = function (rootEl) {
    const { el, pageHead, panel, kpiStrip, callout } = V.ui;
    const c = V.store.config(), d = V.store.derive();

    rootEl.appendChild(pageHead(
      'TRIAD-1 · Reference VTVL Hopper',
      `${c.meta.vehicleName} Build Guide, 6-DOF Simulator & Verification`,
      'Educational reference design for a reusable 320 N LOX/ethanol VTVL hopper powered by a Teensy 4.1 flight controller and dual-servo TVC gimbal.'
    ));

    rootEl.appendChild(callout('warn', '<strong>Educational reference design — not flight hardware.</strong> LOX and high-pressure N2 systems carry severe hazard. Review the <a href="#/analysis">Analysis Report</a> and <a href="#/testing">Safety Checklists</a> before hardware fabrication.'));

    rootEl.appendChild(kpiStrip([
      { label: 'Liftoff Mass', value: V.fmt(d.m0, 2), unit: 'kg' },
      { label: 'Nominal Thrust', value: V.fmt(c.engine.thrustN, 0), unit: 'N' },
      { label: 'Liftoff T/W', value: V.fmt(d.twLiftoff, 2), tone: d.twLiftoff >= 1.35 ? 'ok' : 'warn' },
      { label: 'Isp (Sea Level)', value: V.fmt(d.isp, 1), unit: 's' },
      { label: 'Burn Time', value: V.fmt(d.burnTime, 1), unit: 's' },
      { label: 'Hover Throttle', value: V.pct(d.hoverThrottleLiftoff) }
    ]));

    const quick = el('div', { class: 'row mt' },
      el('a', { href: '#/sim', class: 'btn btn-primary', text: 'Launch 3D Flight Simulator' }),
      el('a', { href: '#/hil', class: 'btn', text: 'Open HIL Tilt Bench' }),
      el('a', { href: '#/verification', class: 'btn', text: 'Run Design Verification' }),
      el('a', { href: '#/analysis', class: 'btn', text: 'View Project Analysis Report' })
    );
    rootEl.appendChild(quick);

    rootEl.appendChild(el('div', { class: 'grid grid-side mt' },
      panel('System Block Architecture', V.diagrams.block()),
      panel('General Arrangement', V.diagrams.ga())
    ));

    rootEl.appendChild(panel('Cascaded Control Architecture', V.diagrams.pid()));
  };
})(typeof window !== 'undefined' ? window : globalThis);
