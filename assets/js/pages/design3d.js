/* =====================================================================
 * pages/design3d.js — High-detail interactive 3D CAD / Assembly Viewer
 * Exploded view, X-ray tank cutaway, camera presets, and part inspector.
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};
  const { DEG } = V;

  V.pages.design3d = function (rootEl) {
    const { el, pageHead, panel, ctlSlider, kpiStrip } = V.ui;
    const c = V.store.config(), d = V.store.derive(), g = c.geometry, L = V.LAYOUT;

    rootEl.appendChild(pageHead(
      '3D Mechanical & CAD Design',
      'Detailed 3D Vehicle Model',
      'Inspect every structural ring, elliptical tank dome, COPV regulator, 2-axis TVC gimbal pushrod linkage, copper regen chamber, and avionics bay. Drag to orbit, scroll to zoom.'
    ));

    const stage = el('div', { class: 'sim-stage', style: { minHeight: '520px' } });
    const partInfo = el('div', { class: 'callout info mt', html: '<strong>Inspector:</strong> Select a subsystem or camera preset to inspect dimensions, materials, and fasteners.' });
    const camBar = el('div', { class: 'sim-cam' });

    const T = root.THREE;
    if (!T) {
      stage.appendChild(el('div', { class: 'sim-msg', text: 'Three.js not loaded' }));
      rootEl.appendChild(stage);
      return;
    }

    let renderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true });
    } catch (e) {
      stage.appendChild(el('div', { class: 'sim-msg', text: 'WebGL unavailable in this browser context.' }));
      rootEl.appendChild(stage);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(stage.clientWidth || 800, stage.clientHeight || 520);
    renderer.shadowMap.enabled = true;
    stage.appendChild(renderer.domElement);

    const scene = new T.Scene();
    scene.background = new T.Color(0x090d14);

    const camera = new T.PerspectiveCamera(42, (stage.clientWidth || 800) / (stage.clientHeight || 520), 0.02, 50);
    // Z-up container
    const world = new T.Group();
    world.rotation.x = -Math.PI / 2;
    scene.add(world);

    // Studio lighting
    scene.add(new T.HemisphereLight(0xe2e8f0, 0x1e293b, 0.95));
    const key = new T.DirectionalLight(0xffffff, 1.4);
    key.position.set(3, 5, 4);
    key.castShadow = true;
    scene.add(key);
    const rim = new T.DirectionalLight(0x38bdf8, 0.55);
    rim.position.set(-3, 2, -3);
    scene.add(rim);

    // Reference pad disk
    const pad = new T.Mesh(new T.CylinderGeometry(0.65, 0.68, 0.015, 48), new T.MeshStandardMaterial({ color: 0x18202c, metalness: 0.3, roughness: 0.8 }));
    pad.rotation.x = Math.PI / 2;
    pad.position.z = -0.0075;
    pad.receiveShadow = true;
    world.add(pad);
    const grid = new T.GridHelper(3, 30, 0x334155, 0x1e293b);
    grid.rotation.x = Math.PI / 2;
    world.add(grid);

    // Materials
    const mAl = new T.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.78, roughness: 0.28 });
    const mAlDark = new T.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.35 });
    const mAnodize = new T.MeshStandardMaterial({ color: 0x7c3aed, metalness: 0.65, roughness: 0.32 });
    const mCfrp = new T.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.25, roughness: 0.55 });
    const mRubber = new T.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.05, roughness: 0.9 });
    const mCopper = new T.MeshStandardMaterial({ color: 0xd97706, metalness: 0.88, roughness: 0.22 });
    const mBrass = new T.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.25 });
    const mSteel = new T.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 });
    const mPcb = new T.MeshStandardMaterial({ color: 0x059669, metalness: 0.2, roughness: 0.5 });
    const mLoxShell = new T.MeshStandardMaterial({ color: 0xbae6fd, metalness: 0.55, roughness: 0.28, transparent: true, opacity: 1.0 });
    const mFuelShell = new T.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.28, transparent: true, opacity: 1.0 });
    const mLoxLiq = new T.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.1 });
    const mFuelLiq = new T.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2, metalness: 0.1 });
    const mN2 = new T.MeshStandardMaterial({ color: 0x111827, metalness: 0.35, roughness: 0.45 });

    const explodedParts = []; // { obj, base: [x,y,z], dir: [dx,dy,dz] }
    function track(obj, dir) {
      explodedParts.push({ obj, base: [obj.position.x, obj.position.y, obj.position.z], dir });
      return obj;
    }

    // ---- 1. Base & Top Structural Rings + Bolt Bosses
    const ringR = d.rPodAxis + 0.042;
    const baseRingG = new T.Group();
    const basePlate = new T.Mesh(new T.CylinderGeometry(ringR + 0.02, ringR + 0.02, 0.016, 40), mAlDark);
    basePlate.rotation.x = Math.PI / 2;
    baseRingG.add(basePlate);
    for (let i = 0; i < 12; i++) {
      const a = (i * 30) * DEG;
      const bolt = new T.Mesh(new T.CylinderGeometry(0.004, 0.004, 0.022, 8), mSteel);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set((ringR + 0.005) * Math.cos(a), (ringR + 0.005) * Math.sin(a), 0);
      baseRingG.add(bolt);
    }
    baseRingG.position.z = g.baseRingZ;
    world.add(track(baseRingG, [0, 0, -0.08]));

    const topRingG = new T.Group();
    const topPlate = new T.Mesh(new T.TorusGeometry(ringR - 0.01, 0.014, 14, 36), mAnodize);
    topRingG.add(topPlate);
    topRingG.position.z = g.podBottomZ + g.podLength;
    world.add(track(topRingG, [0, 0, 0.12]));

    // ---- 2. 3-Pod Cluster (LOX, Ethanol, N2 COPV + Regulator)
    const tankR = c.propellant.tankODmm / 2000;
    const cylLen = d.tankCylLen;
    L.podAnglesDeg.forEach((deg, idx) => {
      const th = deg * DEG;
      const px = d.rPodAxis * Math.cos(th), py = d.rPodAxis * Math.sin(th);
      const podG = new T.Group();
      podG.position.set(px, py, g.podBottomZ + g.podLength / 2);

      if (idx < 2) {
        const shellMat = idx === 0 ? mLoxShell : mFuelShell;
        const cyl = new T.Mesh(new T.CylinderGeometry(tankR, tankR, cylLen, 28), shellMat);
        cyl.rotation.x = Math.PI / 2;
        podG.add(cyl);

        // 2:1 elliptical domes
        [1, -1].forEach(s => {
          const dome = new T.Mesh(new T.SphereGeometry(tankR, 24, 14), shellMat);
          dome.scale.set(1, 1, 0.5);
          dome.position.z = s * (cylLen / 2);
          podG.add(dome);
        });

        // Internal liquid level visible in cutaway
        const fill = idx === 0 ? (1 - d.ullageLox) : (1 - d.ullageFuel);
        const liqH = cylLen * fill;
        const liq = new T.Mesh(new T.CylinderGeometry(tankR * 0.9, tankR * 0.9, liqH, 20), idx === 0 ? mLoxLiq : mFuelLiq);
        liq.rotation.x = Math.PI / 2;
        liq.position.z = -cylLen / 2 + liqH / 2;
        podG.add(liq);

        // Top AN bulkhead fitting
        const fit = new T.Mesh(new T.CylinderGeometry(0.01, 0.012, 0.025, 12), mBrass);
        fit.rotation.x = Math.PI / 2;
        fit.position.z = cylLen / 2 + tankR * 0.5 + 0.01;
        podG.add(fit);
      } else {
        // 300 bar N2 COPV + regulator
        const copv = new T.Mesh(new T.CylinderGeometry(tankR * 0.88, tankR * 0.88, cylLen * 0.85, 24), mN2);
        copv.rotation.x = Math.PI / 2;
        podG.add(copv);
        [1, -1].forEach(s => {
          const dSph = new T.Mesh(new T.SphereGeometry(tankR * 0.88, 20, 12), mN2);
          dSph.position.z = s * (cylLen * 0.85 / 2);
          podG.add(dSph);
        });
        const reg = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.045, 14), mBrass);
        reg.rotation.x = Math.PI / 2;
        reg.position.z = -cylLen * 0.42 - 0.06;
        podG.add(reg);
      }

      world.add(track(podG, [0.16 * Math.cos(th), 0.16 * Math.sin(th), 0.02]));
    });

    // ---- 3. 3 Landing Legs + Clevis Brackets + Foot Pads
    L.legAnglesDeg.forEach(deg => {
      const th = deg * DEG;
      const legG = new T.Group();
      const pTop = new T.Vector3(d.legAttachR * Math.cos(th), d.legAttachR * Math.sin(th), g.baseRingZ);
      const pBot = new T.Vector3(g.footRadius * Math.cos(th), g.footRadius * Math.sin(th), 0.012);
      const dir = new T.Vector3().subVectors(pBot, pTop);
      const len = dir.length();

      const tube = new T.Mesh(new T.CylinderGeometry(g.legODmm / 2000, g.legODmm / 2000, len, 14), mCfrp);
      tube.position.copy(pTop).addScaledVector(dir, 0.5);
      tube.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
      tube.castShadow = true;
      legG.add(tube);

      const clevis = new T.Mesh(new T.BoxGeometry(0.032, 0.032, 0.032), mAlDark);
      clevis.position.copy(pTop);
      legG.add(clevis);

      const foot = new T.Mesh(new T.CylinderGeometry(0.036, 0.044, 0.018, 18), mRubber);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(pBot.x, pBot.y, 0.009);
      legG.add(foot);

      world.add(track(legG, [0.18 * Math.cos(th), 0.18 * Math.sin(th), -0.05]));
    });

    // ---- 4. Copper Engine + 2-Axis Gimbal Yoke + Digital Servos + Pushrods
    const engG = new T.Group();
    engG.position.z = g.pivotZ;

    // Outer gimbal ring
    const yoke = new T.Mesh(new T.TorusGeometry(0.045, 0.006, 10, 24), mAnodize);
    engG.add(yoke);

    // Copper combustion chamber + throat + bell nozzle
    const chamber = new T.Mesh(new T.CylinderGeometry(d.dc / 2, d.dc / 2, d.lc, 24), mCopper);
    chamber.rotation.x = Math.PI / 2;
    chamber.position.z = 0.02;
    engG.add(chamber);

    const nozzle = new T.Mesh(new T.CylinderGeometry(d.dt / 2, d.de / 2, L.nozzleExitBelowPivotM * 0.75, 24), mCopper);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.z = -L.nozzleExitBelowPivotM * 0.55;
    engG.add(nozzle);

    // 2 TVC Servos + horns + pushrods (mounted on baseRing offset)
    [0, 90].forEach(sDeg => {
      const a = sDeg * DEG;
      const sx = 0.095 * Math.cos(a), sy = 0.095 * Math.sin(a);
      const servo = new T.Mesh(new T.BoxGeometry(0.04, 0.02, 0.04), mAlDark);
      servo.position.set(sx, sy, 0.065);
      engG.add(servo);

      const horn = new T.Mesh(new T.BoxGeometry(0.025, 0.006, 0.008), mBrass);
      horn.position.set(sx * 0.85, sy * 0.85, 0.05);
      engG.add(horn);

      const pRodStart = new T.Vector3(sx * 0.8, sy * 0.8, 0.048);
      const pRodEnd = new T.Vector3(0.035 * Math.cos(a), 0.035 * Math.sin(a), -0.02);
      const rDir = new T.Vector3().subVectors(pRodEnd, pRodStart);
      const rod = new T.Mesh(new T.CylinderGeometry(0.0022, 0.0022, rDir.length(), 8), mSteel);
      rod.position.copy(pRodStart).addScaledVector(rDir, 0.5);
      rod.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), rDir.clone().normalize());
      engG.add(rod);
    });

    world.add(track(engG, [0, 0, -0.18]));

    // ---- 5. Avionics Deck + Teensy 4.1 PCB + TFmini-S + Telemetry Antenna
    const avG = new T.Group();
    avG.position.z = g.podBottomZ + g.podLength + 0.035;

    const avDome = new T.Mesh(new T.CylinderGeometry(0.055, ringR - 0.005, 0.055, 24), mAlDark);
    avDome.rotation.x = Math.PI / 2;
    avG.add(avDome);

    const pcb = new T.Mesh(new T.BoxGeometry(0.062, 0.022, 0.004), mPcb);
    pcb.position.set(0, 0, 0.028);
    avG.add(pcb);

    const antenna = new T.Mesh(new T.CylinderGeometry(0.003, 0.004, g.antennaHeightM, 10), mRubber);
    antenna.rotation.x = Math.PI / 2;
    antenna.position.set(0.03, 0, 0.03 + g.antennaHeightM / 2);
    avG.add(antenna);

    world.add(track(avG, [0, 0, 0.24]));

    // ---- 6. Plumbing Valves Block (on base ring)
    const valveG = new T.Group();
    valveG.position.set(0, 0, g.baseRingZ + 0.03);
    [35, 145, 255].forEach(aDeg => {
      const a = aDeg * DEG;
      const vBody = new T.Mesh(new T.BoxGeometry(0.028, 0.028, 0.034), mBrass);
      vBody.position.set(0.075 * Math.cos(a), 0.075 * Math.sin(a), 0);
      valveG.add(vBody);
    });
    world.add(track(valveG, [0, 0, 0.05]));

    // Camera orbit + smooth preset lerp
    let yaw = 0.75, pitch = 0.35, dist = 1.45;
    let targetLook = new T.Vector3(0, 0.45, 0);
    let dragging = false, lx = 0, ly = 0;

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; });
    window.addEventListener('pointerup', () => { dragging = false; });
    window.addEventListener('pointermove', e => {
      if (!dragging) return;
      yaw -= (e.clientX - lx) * 0.009;
      pitch = Math.max(-0.4, Math.min(1.4, pitch + (e.clientY - ly) * 0.009));
      lx = e.clientX; ly = e.clientY;
    });
    dom.addEventListener('wheel', e => {
      e.preventDefault();
      dist = Math.max(0.35, Math.min(4.0, dist + e.deltaY * 0.0012));
    }, { passive: false });

    const presets = [
      { id: 'full', label: 'Full Vehicle', yaw: 0.75, pitch: 0.35, dist: 1.45, y: 0.45, info: '<strong>Full TRIAD-1 Assembly:</strong> 19.72 kg liftoff mass, Ø ' + V.fmt(d.footprintDiameter, 2) + ' m footprint, ' + V.fmt(d.vehicleHeight, 2) + ' m height.' },
      { id: 'gimbal', label: 'Gimbal & Engine', yaw: 0.5, pitch: 0.1, dist: 0.55, y: g.pivotZ, info: '<strong>TVC & Copper Regen Engine:</strong> ±' + c.tvc.rangeDeg + '° gimbal yoke, 2× DS3218 servos (20 mm horn / 35 mm lever), ' + V.fmt(d.dt * 1000, 1) + ' mm throat.' },
      { id: 'legs', label: 'Base Ring & Legs', yaw: 1.0, pitch: 0.2, dist: 0.85, y: 0.18, info: '<strong>3-Leg Carbon Truss:</strong> ' + g.legODmm + '/' + g.legIDmm + ' mm CFRP tubes splayed ' + V.fmt(d.legSplayDeg, 1) + '°, Euler Pcr = ' + V.fmt(d.legPcr, 0) + ' N.' },
      { id: 'tanks', label: 'Tanks & Valves', yaw: 2.1, pitch: 0.25, dist: 0.9, y: 0.52, info: '<strong>Propellant Pods:</strong> 2× ' + c.propellant.tankVolumeL + ' L 6061-T6 tanks (22 bar MEOP) + ' + c.propellant.bottleL + ' L 300 bar N2 COPV.' },
      { id: 'avionics', label: 'Avionics Bay', yaw: 0.8, pitch: 0.75, dist: 0.55, y: g.podBottomZ + g.podLength + 0.06, info: '<strong>Avionics Bay:</strong> Teensy 4.1 @ 400 Hz, ICM-42688-P (1 kHz), BMP390, TFmini-S, 915 MHz RFD900x.' }
    ];

    presets.forEach((p, idx) => {
      const b = el('button', { type: 'button', class: 'btn btn-sm' + (idx === 0 ? ' is-on' : ''), text: p.label });
      b.addEventListener('click', () => {
        camBar.querySelectorAll('button').forEach(x => x.classList.remove('is-on'));
        b.classList.add('is-on');
        yaw = p.yaw; pitch = p.pitch; dist = p.dist;
        targetLook.set(0, p.y, 0);
        partInfo.innerHTML = p.info;
      });
      camBar.appendChild(b);
    });
    stage.appendChild(camBar);

    let explodeFrac = 0;
    const explodeCtl = ctlSlider('Exploded View', 0, 0, 100, 1, '%', v => {
      explodeFrac = v / 100;
      explodedParts.forEach(ep => {
        ep.obj.position.set(
          ep.base[0] + ep.dir[0] * explodeFrac,
          ep.base[1] + ep.dir[1] * explodeFrac,
          ep.base[2] + ep.dir[2] * explodeFrac
        );
      });
    });

    const xraySwitch = el('label', { class: 'switch' },
      el('input', { type: 'checkbox' }),
      el('span', { class: 'track' }),
      el('span', { text: 'Cutaway / X-Ray Tanks (show liquid levels)' })
    );
    xraySwitch.querySelector('input').addEventListener('change', e => {
      const op = e.target.checked ? 0.32 : 1.0;
      mLoxShell.opacity = op;
      mFuelShell.opacity = op;
    });

    const spinSwitch = el('label', { class: 'switch' },
      el('input', { type: 'checkbox', checked: true }),
      el('span', { class: 'track' }),
      el('span', { text: 'Auto-orbit turntable' })
    );
    let autoSpin = true;
    spinSwitch.querySelector('input').addEventListener('change', e => { autoSpin = e.target.checked; });

    rootEl.appendChild(kpiStrip([
      { label: 'Footprint Ø', value: V.fmt(d.footprintDiameter, 2), unit: 'm' },
      { label: 'Total Height', value: V.fmt(d.vehicleHeight, 2), unit: 'm' },
      { label: 'Tank OD / Wall', value: `${c.propellant.tankODmm} / ${c.propellant.tankWallMm}`, unit: 'mm' },
      { label: 'Leg Tube', value: `${g.legODmm} / ${g.legIDmm}`, unit: 'mm' },
      { label: 'Throat / Exit', value: `${V.fmt(d.dt * 1000, 1)} / ${V.fmt(d.de * 1000, 1)}`, unit: 'mm' }
    ]));

    rootEl.appendChild(panel('3D CAD Assembly Viewport', [
      stage,
      el('div', { class: 'ctl-rows mt' }, explodeCtl.row),
      el('div', { class: 'row mt' }, xraySwitch, spinSwitch),
      partInfo
    ]));

    let alive = true, raf = 0;
    const onResize = () => {
      const w = stage.clientWidth || 800, h = stage.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    function renderLoop() {
      if (!alive) return;
      if (autoSpin && !dragging) yaw += 0.004;
      camera.position.set(
        targetLook.x + dist * Math.cos(pitch) * Math.cos(yaw),
        Math.max(0.05, targetLook.y + dist * Math.sin(pitch)),
        targetLook.z + dist * Math.cos(pitch) * Math.sin(yaw)
      );
      camera.lookAt(targetLook);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(renderLoop);
    }
    onResize();
    raf = requestAnimationFrame(renderLoop);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
