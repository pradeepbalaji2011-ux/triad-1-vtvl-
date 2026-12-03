/* =====================================================================
 * pages/bom.js — Bill of Materials & mass/cost rollup
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.bom = function (rootEl) {
    const { el, pageHead, panel, table, badge, kpiStrip } = V.ui;
    const rows = V.DATA.BOM.map(r => Object.assign({}, r, { _crit: r.crit }));
    const totalMass = rows.reduce((s, r) => s + r.massKg, 0);
    const totalCost = rows.reduce((s, r) => s + r.costUsd, 0);

    rootEl.appendChild(pageHead('Bill of Materials', 'Hardware BOM & Rollup', 'Baseline components for the TRIAD-1 hopper. Click column headers to sort.'));
    rootEl.appendChild(kpiStrip([
      { label: 'Line Items', value: String(rows.length) },
      { label: 'Est. Hardware Mass', value: V.fmt(totalMass, 2), unit: 'kg' },
      { label: 'Est. Baseline Cost', value: `$${V.fmt(totalCost, 0)}`, unit: 'USD' }
    ]));

    const csvBtn = el('button', { type: 'button', class: 'btn btn-sm', text: 'Export CSV' });
    csvBtn.addEventListener('click', () => {
      const data = [['Subsystem', 'Part', 'Qty', 'Mass (kg)', 'Est Cost (USD)', 'Critical', 'Notes']]
        .concat(rows.map(r => [r.sub, r.part, r.qty, r.massKg, r.costUsd, r.crit ? 'Yes' : 'No', r.note]));
      V.download('triad1-bom.csv', V.toCsv(data), 'text/csv');
    });

    rootEl.appendChild(panel('Parts List', table([
      { label: 'Subsystem', key: 'sub' },
      { label: 'Component', key: 'part' },
      { label: 'Qty', key: 'qty', num: true },
      { label: 'Mass (kg)', key: 'massKg', num: true, render: r => V.fmt(r.massKg, 2) },
      { label: 'Est ($)', key: 'costUsd', num: true, render: r => V.fmt(r.costUsd, 0) },
      { label: 'Crit', key: 'crit', render: r => r.crit ? badge('CRIT', 'fail') : badge('STD') },
      { label: 'Notes', key: 'note' }
    ], rows, {
      foot: ['Total', '', '', V.fmt(totalMass, 2), `$${V.fmt(totalCost, 0)}`, '', '']
    }), { tools: csvBtn }));
  };
})(typeof window !== 'undefined' ? window : globalThis);
