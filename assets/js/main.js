/* =====================================================================
 * main.js — application bootstrap
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark');
  }

  function updateReadinessChip() {
    const chip = document.getElementById('readinessChip');
    const val = document.getElementById('readinessValue');
    if (!chip || !val || !V.verify) return;
    const summary = V.verify.evaluateAll();
    val.textContent = `${summary.scorePct}% (${summary.pass}/${summary.total})`;
    chip.classList.remove('is-pass', 'is-warn', 'is-fail');
    chip.classList.add(summary.fail > 0 ? 'is-fail' : summary.warn > 0 ? 'is-warn' : 'is-pass');
  }

  function boot() {
    V.store.load();
    applyTheme(V.store.state.ui.theme);

    const themeBtn = document.getElementById('themeBtn');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = V.store.state.ui.theme === 'dark' ? 'light' : 'dark';
        V.store.set('ui.theme', next);
        applyTheme(next);
      });
    }

    const menuBtn = document.getElementById('menuBtn');
    const sb = document.getElementById('sidebar');
    const scrim = document.getElementById('scrim');
    if (menuBtn && sb && scrim) {
      menuBtn.addEventListener('click', () => {
        const open = !sb.classList.contains('open');
        sb.classList.toggle('open', open);
        scrim.hidden = !open;
        menuBtn.setAttribute('aria-expanded', String(open));
      });
      scrim.addEventListener('click', () => V.router.closeDrawer());
    }

    const resetBtn = document.getElementById('resetParamsBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        V.store.resetConfig();
        V.store.resetSim();
        V.ui.toast('Parameters reset to documented defaults');
        V.router.navigate();
      });
    }

    V.store.subscribe(() => updateReadinessChip());
    updateReadinessChip();
    V.router.init();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
