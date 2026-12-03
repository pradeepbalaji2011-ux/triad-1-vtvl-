/* =====================================================================
 * pages/sim.js — Interactive 3D 6-DOF Closed-Loop Flight Simulator
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.sim = function (rootEl) {
    const { el, pageHead, panel, ctlSlider } = V.ui;
    const sim = new V.Simulation();
    const hud = V.hud.createHud();
    const ladder = V.hud.createStateLadder();

    rootEl.appendChild(pageHead(
      '6-DOF Closed-Loop Simulator',
      '3D Flight Simulation',
      'Runs the ported C++ estimator, cascaded PID controller, and failsafes at 400 Hz against the 6-DOF rigid-body plant.'
    ));

    // Stage + HUD + camera buttons
    const stage = el('div', { class: 'sim-stage' });
    const scene = V.scene3d.createScene(stage, sim.cfg);
    stage.appendChild(hud.el);

    const camBar = el('div', { class: 'sim-cam' });
    ['chase', 'pad', 'top'].forEach(mode => {
      const b = el('button', { type: 'button', class: 'btn btn-sm' + (mode === 'chase' ? ' is-on' : ''), text: mode.toUpperCase() });
      b.addEventListener('click', () => {
        camBar.querySelectorAll('button').forEach(x => x.classList.remove('is-on'));
        b.classList.add('is-on');
        scene.setCamera(mode);
      });
      camBar.appendChild(b);
    });
    stage.appendChild(camBar);

    const statusMsg = el('div', { class: 'sim-msg', text: 'Select a scenario and press Launch (includes 6 s pad gyro-bias hold)' });
    stage.appendChild(statusMsg);

    // Controls panel
    const launchBtn = el('button', { type: 'button', class: 'btn btn-primary', text: 'Launch' });
    const pauseBtn = el('button', { type: 'button', class: 'btn', text: 'Pause' });
    const resetBtn = el('button', { type: 'button', class: 'btn', text: 'Reset' });
    const abortBtn = el('button', { type: 'button', class: 'btn btn-danger', text: 'Abort' });

    launchBtn.addEventListener('click', () => { sim.start(); statusMsg.textContent = 'Running 6 s pad hold -> arm -> flight...'; });
    pauseBtn.addEventListener('click', () => {
      if (sim.running) { sim.pause(); pauseBtn.textContent = 'Resume'; }
      else { sim.resume(); pauseBtn.textContent = 'Pause'; }
    });
    resetBtn.addEventListener('click', () => { sim.reset(); pauseBtn.textContent = 'Pause'; statusMsg.textContent = 'Reset to pad.'; updatePlots(); });
    abortBtn.addEventListener('click', () => sim.abort());

    const scenBtns = el('div', { class: 'scenario-list' });
    const sliders = el('div', { class: 'ctl-rows mt' });
    const windCtl = ctlSlider('Wind (m/s)', sim.params.windMps, 0, 15, 0.5, 'm/s', v => sim.setParams({ windMps: v }, { reset: false }));
    const gustCtl = ctlSlider('Gust (m/s)', sim.params.gustMps, 0, 15, 0.5, 'm/s', v => sim.setParams({ gustMps: v }, { reset: false }));
    const speedCtl = ctlSlider('Sim Speed', sim.params.speed, 0.25, 4, 0.25, '×', v => { sim.params.speed = v; });
    const posHoldSwitch = el('label', { class: 'switch mt' },
      el('input', { type: 'checkbox', checked: !!sim.params.posHold }),
      el('span', { class: 'track' }),
      el('span', { text: 'Position Hold (GPS)' })
    );
    posHoldSwitch.querySelector('input').addEventListener('change', e => sim.setParams({ posHold: e.target.checked }));
    sliders.append(windCtl.row, gustCtl.row, speedCtl.row, posHoldSwitch);

    V.SCENARIOS.forEach(sc => {
      const b = el('button', { type: 'button', class: 'btn btn-sm' + (sc.id === sim.params.scenario ? ' is-on' : ''), text: `${sc.name} (${sc.expect})` });
      b.addEventListener('click', () => {
        scenBtns.querySelectorAll('button').forEach(x => x.classList.remove('is-on'));
        b.classList.add('is-on');
        sim.setScenario(sc.id);
        windCtl.setValue(sim.params.windMps);
        gustCtl.setValue(sim.params.gustMps);
        statusMsg.textContent = sc.desc;
        updatePlots();
      });
      scenBtns.appendChild(b);
    });

    const eventLog = el('div', { class: 'term mt' });
    sim.on((type) => {
      if (type === 'event' || type === 'done' || type === 'reset') {
        eventLog.textContent = sim.events.map(e => `${V.fmt(e.t, 1).padStart(5)}s  ${e.text}`).join('\n') || 'Ready on pad.';
        eventLog.scrollTop = eventLog.scrollHeight;
        if (type === 'done') {
          const r = sim.result();
          statusMsg.textContent = `${r.stateName} · maxAlt ${V.fmt(r.maxAlt, 2)} m · td ${V.fmt(r.touchdownVz, 2)} m/s · drift ${V.fmt(r.lateralDriftM, 1)} m`;
        }
      }
    });

    const ctrlPanel = panel('Flight Controls & Scenarios', [
      el('div', { class: 'row' }, launchBtn, pauseBtn, resetBtn, abortBtn),
      el('div', { class: 'mt' }, ladder.el),
      el('div', { class: 'mt' }, scenBtns),
      sliders,
      eventLog
    ]);

    rootEl.appendChild(el('div', { class: 'sim-layout' }, stage, ctrlPanel));

    // Telemetry Plots
    const pAlt = V.charts.createPlotCard('Altitude (m)', [{ label: 'Alt' }, { label: 'Est', dash: [4, 3] }]);
    const pTilt = V.charts.createPlotCard('Tilt (deg)', [{ label: 'Tilt' }, { label: 'Est', dash: [4, 3] }]);
    const pGim = V.charts.createPlotCard('Gimbal (deg)', [{ label: 'Pitch' }, { label: 'Yaw' }]);
    const pThr = V.charts.createPlotCard('Thrust (N)', [{ label: 'Thrust' }]);
    const pVz = V.charts.createPlotCard('Vertical Vel (m/s)', [{ label: 'vz' }, { label: 'cmd', dash: [4, 3] }]);
    const pPc = V.charts.createPlotCard('Chamber P (bar)', [{ label: 'Pc' }]);

    const plots = [pAlt, pTilt, pGim, pThr, pVz, pPc];
    rootEl.appendChild(panel('Live Telemetry (50 Hz)', el('div', { class: 'plots' }, plots.map(p => p.card))));

    function updatePlots() {
      const log = sim.log;
      pAlt.update(log, s => s.t, [s => s.alt, s => s.zEst], 'm');
      pTilt.update(log, s => s.t, [s => s.tilt, s => s.tiltEst], '°');
      pGim.update(log, s => s.t, [s => s.gp, s => s.gy], '°');
      pThr.update(log, s => s.t, [s => s.thrust], 'N');
      pVz.update(log, s => s.t, [s => s.vz, s => s.vCmd], 'm/s');
      pPc.update(log, s => s.t, [s => s.pChamber], 'bar');
    }

    let alive = true, raf = 0, lastTs = performance.now(), frame = 0;
    const onResize = () => scene.resize();
    window.addEventListener('resize', onResize);

    function tick(now) {
      if (!alive) return;
      const dtReal = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      sim.advance(dtReal);
      scene.update(sim);
      hud.update(sim);
      ladder.update(sim.ctrl.out().state);
      if (sim.running && ++frame % 6 === 0) updatePlots();
      raf = requestAnimationFrame(tick);
    }
    scene.resize();
    raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      plots.forEach(p => p.destroy());
      scene.dispose();
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
