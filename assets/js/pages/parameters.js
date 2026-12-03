/* =====================================================================
 * pages/parameters.js — Live editable design defaults (V.CONFIG_SCHEMA)
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.parameters = function (rootEl) {
    const { el, pageHead, panel, kpiStrip, toast } = V.ui;
    const cfg = V.store.config();

    rootEl.appendChild(pageHead(
      'Design Configuration',
      'Vehicle Parameters',
      'Changes here update V.derive() immediately across all calculators, diagrams, verification checks, and 6-DOF simulations (persisted in localStorage).'
    ));

    const kpiHost = el('div');
    function refreshKpis() {
      const d = V.store.derive(), c = V.store.config();
      kpiHost.innerHTML = '';
      kpiHost.appendChild(kpiStrip([
        { label: 'Liftoff Mass', value: V.fmt(d.m0, 2), unit: 'kg' },
        { label: 'Liftoff T/W', value: V.fmt(d.twLiftoff, 2), tone: d.twLiftoff >= 1.35 ? 'ok' : 'warn' },
        { label: 'Lever Arm', value: V.fmt(d.leverArm, 3), unit: 'm' },
        { label: 'Pitch Inertia J', value: V.fmt(d.J, 3), unit: 'kg·m²' },
        { label: 'Ideal Δv', value: V.fmt(d.deltaV, 0), unit: 'm/s' },
        { label: 'Link Margin', value: V.fmt(d.linkMarginDb, 1), unit: 'dB', tone: d.linkMarginDb >= c.mission.requiredMarginDb ? 'ok' : 'warn' }
      ]));
    }
    refreshKpis();
    rootEl.appendChild(kpiHost);

    const groups = new Map();
    V.CONFIG_SCHEMA.forEach(item => {
      if (!groups.has(item.group)) groups.set(item.group, []);
      groups.get(item.group).push(item);
    });

    groups.forEach((items, gName) => {
      const grid = el('div', { class: 'form-grid' });
      items.forEach(it => {
        const cur = V.getPath(cfg, it.path);
        let input;
        if (it.type === 'select') {
          input = el('select', {}, it.options.map(opt => el('option', { value: opt, selected: cur === opt, text: opt })));
          input.addEventListener('change', () => { V.store.set(`config.${it.path}`, input.value); refreshKpis(); });
        } else if (it.type === 'text') {
          input = el('input', { type: 'text', value: cur ?? '' });
          input.addEventListener('change', () => { V.store.set(`config.${it.path}`, input.value); refreshKpis(); });
        } else {
          input = el('input', { type: 'number', min: it.min, max: it.max, step: it.step, value: cur });
          input.addEventListener('change', () => {
            const v = parseFloat(input.value);
            if (!Number.isFinite(v)) return;
            V.store.set(`config.${it.path}`, v);
            refreshKpis();
          });
        }
        grid.appendChild(el('div', { class: 'field' },
          el('label', null, el('span', { text: it.label }), it.unit ? el('b', { text: it.unit }) : null),
          input
        ));
      });
      rootEl.appendChild(panel(gName, grid));
    });

    const expBtn = el('button', { type: 'button', class: 'btn mt', text: 'Export config JSON' });
    expBtn.addEventListener('click', () => {
      V.download('triad1-config.json', JSON.stringify(V.store.config(), null, 2), 'application/json');
      toast('Exported triad1-config.json');
    });
    rootEl.appendChild(expBtn);
  };
})(typeof window !== 'undefined' ? window : globalThis);
