/* =====================================================================
 * store.js — single source of truth + publish/subscribe.
 *  config : editable design defaults (persisted to localStorage)
 *  sim    : simulation-run parameters (wind, noise, failures, scenario)
 *  ui     : transient UI state (theme, active scenario)
 * Every set() recomputes the derived quantities (V.derive) once, so all
 * calculators, diagrams and verification rules see the same numbers.
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const LS_KEY = 'vtvl.triad.config.v1';
  const hasLS = typeof localStorage !== 'undefined';

  /** Simulation-run parameters (scenario presets live in sim/simulation.js → V.SCENARIOS) */
  const SIM_DEFAULTS = V.SIM_DEFAULTS = {
    windMps: 2, gustMps: 6, gustAtS: 8, turbulence: 0.3, noiseScale: 1, imuBiasDps: 0.2,
    gimbalFail: false, gimbalFailAxis: 'yaw', engineOutAtS: 0, rollTorqueNm: 0,
    initialTiltDeg: 0, initialRateDps: 0, thrustScale: 1, massScale: 1,
    speed: 1, night: true, scenario: 'nominal', posHold: false, camera: 'chase', exploded: false, cutaway: false
  };
  const state = {
    config: V.deepClone(V.DEFAULT_CONFIG),
    sim: V.deepClone(SIM_DEFAULTS),
    ui: { theme: 'dark', page: 'overview' }
  };
  const listeners = new Set();
  let derived = V.derive(state.config);

  function load() {
    if (!hasLS) return;
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      // merge so new fields added in later revisions keep their defaults
      const merge = (dst, src) => { Object.keys(src || {}).forEach(k => { if (dst[k] && typeof dst[k] === 'object' && !Array.isArray(dst[k])) merge(dst[k], src[k]); else if (src[k] !== undefined) dst[k] = src[k]; }); };
      merge(state.config, saved.config);
      merge(state.sim, saved.sim);
      if (saved.theme) state.ui.theme = saved.theme;
    } catch (e) { /* corrupt storage: fall back to defaults */ }
  }
  function persist() {
    if (!hasLS) return;
    try { localStorage.setItem(LS_KEY, JSON.stringify({ config: state.config, sim: state.sim, theme: state.ui.theme })); } catch (e) { /* storage full: ignore */ }
  }

  function notify(path) {
    derived = V.derive(state.config);
    listeners.forEach(fn => { try { fn(path, state); } catch (e) { console.error('store listener failed', e); } });
    persist();
  }
  const store = {
    state,
    listeners,
    /** derived quantities for the current config (recomputed on every change) */
    derive() { return derived; },
    config() { return state.config; },
    sim() { return state.sim; },
    set(path, value) {
      const cur = V.getPath(state, path);
      if (cur === value) return;
      V.setPath(state, path, value);
      notify(path);
    },
    /** bulk update: several paths then one notification */
    setAll(entries) {
      let changed = false;
      entries.forEach(([p, v]) => { if (V.getPath(state, p) !== v) { V.setPath(state, p, v); changed = true; } });
      if (changed) notify(entries.length === 1 ? entries[0][0] : '*');
    },
    resetConfig() { state.config = V.deepClone(V.DEFAULT_CONFIG); notify('config'); },
    resetSim() { state.sim = V.deepClone(SIM_DEFAULTS); notify('sim'); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    load, persist
  };
  V.store = store;
})(typeof window !== 'undefined' ? window : globalThis);
