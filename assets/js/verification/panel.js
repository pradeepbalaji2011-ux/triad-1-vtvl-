/* =====================================================================
 * verification/panel.js — renders readiness ring and grouped check list
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};

  function renderPanel(simResults) {
    const { el } = V.ui;
    const res = V.verify.evaluateAll(simResults);
    const color = res.fail > 0 ? 'var(--fail)' : res.warn > 0 ? 'var(--warn)' : 'var(--ok)';

    const ring = el('div', { class: 'score-ring' },
      el('div', { class: 'ring', style: { '--score': res.scorePct, '--score-color': color } },
        el('span', { text: `${res.scorePct}%` })
      ),
      el('div', null,
        el('h3', { text: 'Design Readiness' }),
        el('div', { class: 'small text2', text: `${res.pass} pass · ${res.warn} warn · ${res.fail} fail (${res.total} rules)` })
      )
    );

    const groups = new Map();
    res.rules.forEach(r => {
      if (!groups.has(r.group)) groups.set(r.group, []);
      groups.get(r.group).push(r);
    });

    const list = el('div', { class: 'checks' });
    groups.forEach((items, gName) => {
      const gWrap = el('div', { class: 'check-group' },
        el('div', { class: 'g-head' }, el('span', { text: gName }), el('span', { text: `${items.filter(i => i.status === 'pass').length}/${items.length}` }))
      );
      items.forEach(it => {
        const row = el('div', { class: `check ${it.status}` },
          el('span', { class: 'led' }),
          el('div', null,
            el('span', { class: 'name why', text: it.name }),
            el('span', { class: 'val', text: it.val }),
            el('span', { class: 'formula', text: it.formula })
          ),
          el('span', { class: 'status', text: it.status.toUpperCase() }),
          el('div', { class: 'why-pop', text: it.why })
        );
        row.addEventListener('click', () => row.classList.toggle('open'));
        gWrap.appendChild(row);
      });
      list.appendChild(gWrap);
    });

    return { root: el('div', { class: 'stack' }, ring, list), summary: res };
  }

  V.verifyPanel = { renderPanel };
})(typeof window !== 'undefined' ? window : globalThis);
