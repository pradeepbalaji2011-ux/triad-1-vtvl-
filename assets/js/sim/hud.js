/* =====================================================================
 * sim/hud.js — telemetry HUD overlay + state ladder
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};

  function createHud() {
    const { el } = V.ui;
    const stateEl = el('div', { class: 'state', text: 'SAFE' });
    const rows = [
      ['ALT', 'alt'], ['VEL Z', 'vz'], ['TILT', 'tilt'], ['GIMBAL', 'gimbal'],
      ['THRUST', 'thrust'], ['PROP', 'prop'], ['WIND', 'wind'], ['TIME', 't']
    ];
    const refs = {};
    const rootEl = el('div', { class: 'hud' }, stateEl);
    rows.forEach(([label, key]) => {
      const vEl = el('span', { class: 'v', text: '–' });
      refs[key] = vEl;
      rootEl.appendChild(el('span', { class: 'k', text: label }));
      rootEl.appendChild(vEl);
    });

    function update(sim) {
      const o = sim.ctrl.out(), pl = sim.plant;
      const stName = V.ST_NAMES[o.state] || 'SAFE';
      const flagNames = Object.keys(V.FS).filter(k => k !== 'NONE' && (o.flags & V.FS[k]));
      stateEl.textContent = flagNames.length ? `${stName} · ${flagNames.join(',')}` : stName;
      stateEl.classList.toggle('abort', o.state === V.ST.ABORT || (o.flags & ~V.FS.PROP_LOW) !== 0);

      refs.alt.textContent = `${V.fmt(pl.footClearance(), 2)} m`;
      refs.vz.textContent = `${V.fmt(pl.vcg[2], 2)} m/s`;
      refs.tilt.textContent = `${V.fmt(pl.tiltDeg(), 2)}°`;
      refs.gimbal.textContent = `${V.fmt(pl.actuator.pitch, 1)} / ${V.fmt(pl.actuator.yaw, 1)}°`;
      refs.thrust.textContent = `${V.fmt(pl.thrust, 0)} N`;
      refs.prop.textContent = `${V.fmt(pl.props.mProp, 2)} kg`;
      refs.wind.textContent = `${V.fmt(Math.hypot(sim.windNow[0], sim.windNow[1]), 1)} m/s`;
      refs.t.textContent = `${V.fmt(sim.t, 1)} s`;
    }

    return { el: rootEl, update };
  }

  function createStateLadder() {
    const { el } = V.ui;
    const items = {};
    const ladder = el('div', { class: 'state-ladder' });
    V.ST_NAMES.forEach((name, idx) => {
      const pill = el('span', { class: 'st' + (idx === V.ST.ABORT ? ' abort' : ''), text: name });
      items[idx] = pill;
      ladder.appendChild(pill);
    });
    return {
      el: ladder,
      update(state) {
        Object.entries(items).forEach(([idx, node]) => node.classList.toggle('on', Number(idx) === state));
      }
    };
  }

  V.hud = { createHud, createStateLadder };
})(typeof window !== 'undefined' ? window : globalThis);
