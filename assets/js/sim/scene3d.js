/* =====================================================================
 * sim/scene3d.js — Three.js r158 3D scene for TRIAD-1
 * Uses a z-up worldGroup (rotation.x = -PI/2) matching Dynamics6Dof frames.
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const { DEG } = V;

  function createScene(container, cfg) {
    const T = root.THREE;
    if (!T) return { update() {}, resize() {}, setCamera() {}, dispose() {} };

    let renderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
    } catch (e) {
      const msg = document.createElement('div');
      msg.className = 'sim-msg';
      msg.textContent = 'WebGL unavailable — telemetry plots and 6-DOF physics remain active';
      container.appendChild(msg);
      return { update() {}, resize() {}, setCamera() {}, dispose() {} };
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 400);
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    const scene = new T.Scene();
    scene.background = new T.Color(0x070a10);
    scene.fog = new T.FogExp2(0x070a10, 0.014);

    const camera = new T.PerspectiveCamera(48, (container.clientWidth || 640) / (container.clientHeight || 400), 0.05, 300);
    camera.position.set(2.4, 1.3, 2.4);

    // Z-up physics container
    const world = new T.Group();
    world.rotation.x = -Math.PI / 2;
    scene.add(world);

    // Lights
    const hemi = new T.HemisphereLight(0xdbeafe, 0x1e293b, 0.9);
    scene.add(hemi);
    const sun = new T.DirectionalLight(0xffffff, 1.3);
    sun.position.set(6, 12, 8);
    sun.castShadow = true;
    scene.add(sun);

    // Ground & pad
    const grid = new T.GridHelper(60, 60, 0x334155, 0x1e293b);
    grid.rotation.x = Math.PI / 2;
    world.add(grid);

    const pad = new T.Mesh(
      new T.CylinderGeometry(0.9, 0.95, 0.03, 32),
      new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.7 })
    );
    pad.rotation.x = Math.PI / 2;
    pad.position.z = -0.015;
    pad.receiveShadow = true;
    world.add(pad);

    const padRing = new T.Mesh(
      new T.RingGeometry(0.55, 0.62, 32),
      new T.MeshBasicMaterial({ color: 0xfbbf24, side: T.DoubleSide })
    );
    padRing.position.z = 0.002;
    world.add(padRing);

    // Trajectory trail
    const maxTrail = 600;
    const trailPos = new Float32Array(maxTrail * 3);
    const trailGeo = new T.BufferGeometry();
    trailGeo.setAttribute('position', new T.BufferAttribute(trailPos, 3));
    trailGeo.setDrawRange(0, 0);
    const trail = new T.Line(trailGeo, new T.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.75 }));
    world.add(trail);
    let trailCount = 0;

    // Vehicle group (origin = gimbal pivot)
    const vehicle = new T.Group();
    world.add(vehicle);

    const g = cfg.geometry, d = V.derive(cfg), L = V.LAYOUT;
    const pz = g.pivotZ;

    // Materials
    const matTank = new T.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.32 });
    const matLox = new T.MeshStandardMaterial({ color: 0xbae6fd, metalness: 0.5, roughness: 0.3 });
    const matN2 = new T.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4, roughness: 0.5 });
    const matFrame = new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.3, roughness: 0.6 });
    const matRing = new T.MeshStandardMaterial({ color: 0x8b7cf6, metalness: 0.5, roughness: 0.4 });
    const matCopper = new T.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.25 });

    // Base & top rings
    const ringGeo = new T.TorusGeometry(d.rPodAxis + 0.04, 0.012, 10, 28);
    const baseRing = new T.Mesh(ringGeo, matRing);
    baseRing.position.z = g.baseRingZ - pz;
    vehicle.add(baseRing);

    const topRing = new T.Mesh(ringGeo, matRing);
    topRing.position.z = g.podBottomZ + g.podLength - pz;
    vehicle.add(topRing);

    // 3 Pods (0, 120, 240 deg)
    const tankGeo = new T.CylinderGeometry(cfg.propellant.tankODmm / 2000, cfg.propellant.tankODmm / 2000, g.podLength, 20);
    tankGeo.rotateX(Math.PI / 2);
    L.podAnglesDeg.forEach((deg, idx) => {
      const th = deg * DEG;
      const mat = idx === 0 ? matLox : idx === 1 ? matTank : matN2;
      const pod = new T.Mesh(tankGeo, mat);
      pod.position.set(d.rPodAxis * Math.cos(th), d.rPodAxis * Math.sin(th), g.podBottomZ + g.podLength / 2 - pz);
      pod.castShadow = true;
      vehicle.add(pod);
    });

    // Avionics dome + antenna
    const dome = new T.Mesh(new T.ConeGeometry(0.06, 0.10, 18), matRing);
    dome.rotation.x = Math.PI / 2;
    dome.position.z = g.podBottomZ + g.podLength + 0.05 - pz;
    vehicle.add(dome);

    // 3 Landing legs (60, 180, 300 deg)
    L.legAnglesDeg.forEach(deg => {
      const th = deg * DEG;
      const pTop = new T.Vector3(d.legAttachR * Math.cos(th), d.legAttachR * Math.sin(th), g.baseRingZ - pz);
      const pBot = new T.Vector3(g.footRadius * Math.cos(th), g.footRadius * Math.sin(th), -pz);
      const dir = new T.Vector3().subVectors(pBot, pTop);
      const len = dir.length();
      const leg = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, len, 10), matFrame);
      leg.position.copy(pTop).addScaledVector(dir, 0.5);
      leg.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
      leg.castShadow = true;
      vehicle.add(leg);

      const foot = new T.Mesh(new T.CylinderGeometry(0.032, 0.036, 0.014, 14), matFrame);
      foot.rotation.x = Math.PI / 2;
      foot.position.copy(pBot).setZ(-pz + 0.007);
      vehicle.add(foot);
    });

    // Gimballed engine + flame plume
    const gimbalGroup = new T.Group();
    gimbalGroup.rotation.order = 'YXZ';
    vehicle.add(gimbalGroup);

    const nozzle = new T.Mesh(new T.CylinderGeometry(0.024, 0.018, L.nozzleExitBelowPivotM, 18), matCopper);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.z = -L.nozzleExitBelowPivotM / 2;
    gimbalGroup.add(nozzle);

    const plumeMat = new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
    const plume = new T.Mesh(new T.ConeGeometry(0.045, 0.45, 16), plumeMat);
    plume.rotation.x = -Math.PI / 2; // tip pointing downward (-z)
    plume.position.z = -L.nozzleExitBelowPivotM - 0.22;
    plume.visible = false;
    gimbalGroup.add(plume);

    const plumeLight = new T.PointLight(0x60a5fa, 0, 8);
    plumeLight.position.z = -L.nozzleExitBelowPivotM - 0.1;
    gimbalGroup.add(plumeLight);

    // Camera orbit controls (lightweight built-in drag)
    let camMode = 'chase', yaw = 0.7, pitch = 0.35, dist = 3.2, dragging = false, lx = 0, ly = 0;
    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; });
    window.addEventListener('pointerup', () => { dragging = false; });
    window.addEventListener('pointermove', e => {
      if (!dragging) return;
      yaw -= (e.clientX - lx) * 0.008;
      pitch = Math.max(-0.2, Math.min(1.3, pitch + (e.clientY - ly) * 0.008));
      lx = e.clientX; ly = e.clientY;
    });
    dom.addEventListener('wheel', e => {
      e.preventDefault();
      dist = Math.max(1.2, Math.min(18, dist + e.deltaY * 0.003));
    }, { passive: false });

    function setCamera(mode) { camMode = mode || 'chase'; }
    function resize() {
      const w = container.clientWidth || 640, h = container.clientHeight || 400;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }

    function update(sim) {
      const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
      scene.background.setHex(isDark ? 0x070a10 : 0xcfe6f7);
      scene.fog.color.setHex(isDark ? 0x070a10 : 0xcfe6f7);

      const pl = sim.plant;
      vehicle.position.set(pl.p[0], pl.p[1], pl.p[2]);
      vehicle.quaternion.set(pl.q[1], pl.q[2], pl.q[3], pl.q[0]);

      const gp = pl.actuator.pitch * DEG, gy = pl.actuator.yaw * DEG;
      gimbalGroup.rotation.set(gy, gp, 0, 'YXZ');

      const thrFrac = pl.thrust / Math.max(1, sim.cfg.engine.thrustN);
      const ign = sim.ctrl.out().igniter;
      if (thrFrac > 0.02 || ign) {
        plume.visible = true;
        const s = Math.max(0.25, thrFrac);
        const flicker = 0.92 + Math.random() * 0.16;
        plume.scale.set(0.6 + 0.5 * s, s * flicker * (ign && thrFrac < 0.1 ? 0.35 : 1.1), 0.6 + 0.5 * s);
        plumeMat.color.setHex(ign && thrFrac < 0.1 ? 0xfbbf24 : 0x38bdf8);
        plumeLight.intensity = 2.5 * s;
      } else {
        plume.visible = false;
        plumeLight.intensity = 0;
      }

      if (sim.t < 0.01 && trailCount > 1) {
        trailCount = 0;
        trailGeo.setDrawRange(0, 0);
      } else if (pl.airborne && sim.stepCount % 8 === 0 && trailCount < maxTrail) {
        trailPos[trailCount * 3] = pl.p[0];
        trailPos[trailCount * 3 + 1] = pl.p[1];
        trailPos[trailCount * 3 + 2] = pl.p[2];
        trailCount++;
        trailGeo.attributes.position.needsUpdate = true;
        trailGeo.setDrawRange(0, trailCount);
      }

      // Three.js camera targets (y-up)
      const tx = pl.p[0], ty = pl.p[2] + 0.25, tz = -pl.p[1];
      if (camMode === 'top') {
        camera.position.set(tx, ty + Math.max(4, dist * 2), tz + 0.01);
        camera.lookAt(tx, ty, tz);
      } else if (camMode === 'pad') {
        camera.position.set(Math.cos(yaw) * dist, 1.1 + pitch * 2, Math.sin(yaw) * dist);
        camera.lookAt(tx, Math.max(0.4, ty), tz);
      } else {
        camera.position.set(
          tx + dist * Math.cos(pitch) * Math.cos(yaw),
          Math.max(0.2, ty + dist * Math.sin(pitch)),
          tz + dist * Math.cos(pitch) * Math.sin(yaw)
        );
        camera.lookAt(tx, ty, tz);
      }
      renderer.render(scene, camera);
    }

    return {
      update, resize, setCamera,
      dispose() { renderer.dispose(); if (dom.parentNode) dom.parentNode.removeChild(dom); }
    };
  }

  V.scene3d = { createScene };
})(typeof window !== 'undefined' ? window : globalThis);
