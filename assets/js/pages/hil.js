/* =====================================================================
 * pages/hil.js — Hardware-in-the-Loop tilt pad (ST_BENCH) & terminal
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.hil = function (rootEl) {
    const { el, pageHead, panel, kpiStrip, callout } = V.ui;
    const sim = new V.Simulation();
    sim.enterBench();

    rootEl.appendChild(pageHead(
      'HIL Bench Mode',
      'Interactive Tilt Board (ST_BENCH)',
      'Drag the virtual vehicle tilt puck to feed attitude directly into the controller in BENCH state (valves closed, hover-thrust gimbal scaling).'
    ));
    rootEl.appendChild(callout('info', 'In <code>ST_BENCH</code>, the controller disables valves and runs <code>runAttitude()</code> at 400 Hz using thrust = 0.6 · T_max. Dragging right (+X lean) commands negative pitch gimbal to push the nose back upright.'));

    const disc = el('div', { class: 'disc', text: '0°, 0°' });
    const puck = el('div', { class: 'board-puck' },
      el('div', { class: 'grid-l' }),
      el('div', { class: 'cross' }),
      el('div', { class: 'cross h' }),
      disc
    );

    const kpiHost = el('div');
    const term = el('div', { class: 'term' });
    const centerBtn = el('button', { type: 'button', class: 'btn btn-sm', text: 'Center (0°, 0°)' });

    let leanX = 0, leanY = 0, dragging = false;
    function setLean(nx, ny) {
      leanX = V.clamp(nx, -20, 20);
      leanY = V.clamp(ny, -20, 20);
      disc.style.left = `${50 + (leanX / 20) * 40}%`;
      disc.style.top = `${50 - (leanY / 20) * 40}%`;
      disc.textContent = `${V.fmt(leanX, 1)}°, ${V.fmt(leanY, 1)}°`;
      sim.setBenchLean(leanX, leanY);
    }

    function fromPointer(e) {
      const r = puck.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width - 0.5) / 0.4 * 20;
      const y = (0.5 - (e.clientY - r.top) / r.height) / 0.4 * 20;
      setLean(x, y);
    }
    puck.addEventListener('pointerdown', e => { dragging = true; puck.setPointerCapture(e.pointerId); fromPointer(e); });
    puck.addEventListener('pointermove', e => { if (dragging) fromPointer(e); });
    puck.addEventListener('pointerup', () => { dragging = false; });
    centerBtn.addEventListener('click', () => setLean(0, 0));

    rootEl.appendChild(el('div', { class: 'grid grid-side' },
      panel('Tilt Pad (±20°)', [puck, el('div', { class: 'row mt' }, centerBtn)]),
      panel('Controller Outputs & Telemetry Stream', [kpiHost, el('div', { class: 'mt' }, term)])
    ));

    let alive = true, raf = 0, tick = 0;
    const lines = [];
    function loop() {
      if (!alive) return;
      for (let i = 0; i < 6; i++) sim.step();
      const o = sim.ctrl.out();
      const st = sim.ctrl.estimator().s;
      kpiHost.innerHTML = '';
      kpiHost.appendChild(kpiStrip([
        { label: 'State', value: V.ST_NAMES[o.state] },
        { label: 'Gimbal Pitch', value: V.fmt(o.gimbalPitchDeg, 2), unit: '°' },
        { label: 'Gimbal Yaw', value: V.fmt(o.gimbalYawDeg, 2), unit: '°' },
        { label: 'Est Tilt', value: V.fmt(st.tilt * V.RAD, 2), unit: '°' }
      ]));
      if (++tick % 8 === 0) {
        lines.push(`t=${V.fmt(sim.t, 2).padStart(6)}s  lean=(${V.fmt(leanX, 1)},${V.fmt(leanY, 1)})°  cmd=(P ${V.fmt(o.gimbalPitchDeg, 2)}°, Y ${V.fmt(o.gimbalYawDeg, 2)}°)  tau=(${V.fmt(o.tauCmdX, 2)}, ${V.fmt(o.tauCmdY, 2)}) Nm`);
        if (lines.length > 24) lines.shift();
        term.textContent = lines.join('\n');
        term.scrollTop = term.scrollHeight;
      }
      raf = requestAnimationFrame(loop);
    }
    setLean(5, 0);
    raf = requestAnimationFrame(loop);

    return () => { alive = false; cancelAnimationFrame(raf); };
  };
})(typeof window !== 'undefined' ? window : globalThis);
