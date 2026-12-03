/* =====================================================================
 * ui/charts.js — Chart.js v4 helpers for telemetry & analysis plots
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};

  function themeColors() {
    const cs = getComputedStyle(document.documentElement);
    return {
      text: cs.getPropertyValue('--muted').trim() || '#8592a8',
      grid: cs.getPropertyValue('--border').trim() || '#243042',
      accent: cs.getPropertyValue('--accent').trim() || '#8b7cf6',
      accent2: cs.getPropertyValue('--accent2').trim() || '#22d3ee',
      accent3: cs.getPropertyValue('--accent3').trim() || '#fbbf24',
      ok: cs.getPropertyValue('--ok').trim() || '#34d399',
      fail: cs.getPropertyValue('--fail').trim() || '#f87171'
    };
  }

  function makeLineChart(canvas, seriesDefs, opts = {}) {
    if (!root.Chart || !canvas) return null;
    const tc = themeColors();
    const datasets = seriesDefs.map((s, idx) => ({
      label: s.label,
      data: s.data || [],
      borderColor: s.color || [tc.accent2, tc.accent, tc.accent3, tc.ok, tc.fail][idx % 5],
      backgroundColor: 'transparent',
      borderWidth: s.width || 1.8,
      borderDash: s.dash || [],
      pointRadius: 0,
      tension: 0.15
    }));
    return new root.Chart(canvas.getContext('2d'), {
      type: 'line',
      data: { labels: opts.labels || [], datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: !!opts.legend, labels: { color: tc.text, boxWidth: 10, font: { size: 11 } } },
          tooltip: { enabled: opts.tooltip !== false }
        },
        scales: {
          x: {
            type: opts.xType || 'linear',
            ticks: { color: tc.text, maxTicksLimit: 5, font: { size: 10 } },
            grid: { color: tc.grid }
          },
          y: {
            ticks: { color: tc.text, maxTicksLimit: 4, font: { size: 10 } },
            grid: { color: tc.grid },
            title: opts.yTitle ? { display: true, text: opts.yTitle, color: tc.text, font: { size: 10 } } : undefined
          }
        }
      }
    });
  }

  function createPlotCard(title, seriesDefs) {
    const { el } = V.ui;
    const valEl = el('span', { class: 'pv', text: '–' });
    const canvas = el('canvas');
    const card = el('div', { class: 'plot' },
      el('span', { class: 'pt', text: title }),
      valEl,
      canvas
    );
    let chart = null;
    return {
      card,
      setValue(txt) { valEl.textContent = txt; },
      init() {
        if (!chart) chart = makeLineChart(canvas, seriesDefs, { tooltip: false });
      },
      update(log, xFn, yFns, unit = '') {
        if (!chart) this.init();
        if (!chart) return;
        chart.data.datasets.forEach((ds, i) => {
          ds.data = log.map(s => ({ x: xFn(s), y: yFns[i](s) }));
        });
        chart.update('none');
        if (log.length) {
          const last = yFns[0](log[log.length - 1]);
          valEl.textContent = `${V.fmt(last, 2)}${unit ? ' ' + unit : ''}`;
        } else {
          valEl.textContent = '–';
        }
      },
      destroy() { if (chart) { chart.destroy(); chart = null; } }
    };
  }

  V.charts = { themeColors, makeLineChart, createPlotCard };
})(typeof window !== 'undefined' ? window : globalThis);
