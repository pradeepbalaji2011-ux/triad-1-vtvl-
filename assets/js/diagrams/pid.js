/* =====================================================================
 * diagrams/pid.js — Cascaded Attitude & Altitude Control Loops SVG
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};

  V.diagrams.pid = function () {
    const g = V.store.config().gains;
    const { svgEl, wrapDiagram } = V.diagrams;
    const svg = svgEl('svg', { viewBox: '0 0 820 220' });

    const blocks = [
      { x: 20,  y: 25,  w: 155, h: 62, t: 'Lateral Pos Hold', s: `Kp ${g.kpPosRadPerM} · Kd ${g.kdPosRadSPerM}`, info: `Optional outer loop (max lean ${g.tiltMaxDeg}°). Disabled when posHold = false.` },
      { x: 215, y: 25,  w: 175, h: 62, t: 'Attitude PID (World)', s: `Kp ${g.kpAtt} · Kd ${g.kdAtt} · Ki ${g.kiAtt}`, info: 'Computes world-frame pitch/yaw restoring torque τ_w from lean error and de-biased gyro rate.' },
      { x: 430, y: 25,  w: 170, h: 62, t: 'Roll Rotate (Rᵀ·τ_w)', s: 'World -> Body torque', info: 'Rotates torque command into body frame using estimated quaternion so roll needs no actuator.' },
      { x: 640, y: 25,  w: 160, h: 62, t: 'Thrust-Sched TVC', s: 'δ = -τ_b / (T · L)', info: 'Converts body torque to pitch/yaw gimbal angles clamped to ±6°.' },
      { x: 20,  y: 125, w: 230, h: 62, t: 'Altitude -> Velocity', s: `Kp_z ${g.kpz} 1/s (brake parabola)`, info: 'During DESCENT, limits descent speed to √(2·a_brake·z) for soft touchdown.' },
      { x: 290, y: 125, w: 240, h: 62, t: 'Velocity PI + Mass FF', s: `Kv ${g.kvAlt} · Ki ${g.kiAlt} + m·g0/cos(θ)`, info: 'Tracks v_cmd and compensates propellant burnoff via mass_est.' },
      { x: 570, y: 125, w: 230, h: 62, t: 'Throttle Command', s: '0.30 .. 1.00', info: 'Clamped within engine minimum/maximum throttle authority.' }
    ];

    [[175, 56, 215, 56], [390, 56, 430, 56], [600, 56, 640, 56], [250, 156, 290, 156], [530, 156, 570, 156]].forEach(([x1, y1, x2, y2]) => {
      svg.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: '#22d3ee', 'stroke-width': 2 }));
    });

    blocks.forEach(b => {
      svg.appendChild(svgEl('g', { class: 'comp', 'data-title': b.t, 'data-info': b.info }, [
        svgEl('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 8, class: 'outline comp-body' }),
        svgEl('text', { x: b.x + b.w / 2, y: b.y + 25, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700, class: 'comp-label' }, [document.createTextNode(b.t)]),
        svgEl('text', { x: b.x + b.w / 2, y: b.y + 45, 'text-anchor': 'middle', 'font-size': 10.5 }, [document.createTextNode(b.s)])
      ]));
    });

    return wrapDiagram(svg, 'Cascaded attitude & altitude control loops using current live gains.');
  };
})(typeof window !== 'undefined' ? window : globalThis);
