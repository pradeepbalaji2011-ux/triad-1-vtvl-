/* =====================================================================
 * diagrams/block.js — flight system architecture & state machine SVG
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};

  V.diagrams.block = function () {
    const { svgEl, wrapDiagram } = V.diagrams;
    const svg = svgEl('svg', { viewBox: '0 0 840 270' });

    const boxes = [
      { x: 20,  y: 30,  w: 165, h: 66, title: 'Sensors (Teensy)', sub: 'IMU 1kHz · TFmini 100Hz · Baro 50Hz', info: 'ICM-42688-P (SPI0), BMP390 (I2C0), TFmini-S (UART2), 3x pressure ADC.' },
      { x: 230, y: 30,  w: 175, h: 66, title: 'Estimator (400 Hz)', sub: 'Quat filter + 2-state Alt KF', info: 'Thrust-compensated gravity correction + static gyro-bias averaging on pad.' },
      { x: 450, y: 30,  w: 185, h: 66, title: 'Controller & Failsafes', sub: 'Cascaded PID + 9-state FSM', info: 'SAFE -> ARMED -> IGNITION -> BURN -> HOVER -> DESCENT -> LANDING -> SAFE.' },
      { x: 675, y: 30,  w: 145, h: 66, title: 'Actuators', sub: '2x TVC + 5 Valves + Ign', info: 'Pushrod gimbal ±6°, LOX/Fuel main valves, N2 press, fail-open vents.' },
      { x: 230, y: 155, w: 390, h: 80, title: '6-DOF Plant / Vehicle Hardware', sub: 'Rigid body + depleting mass/CG + ground contact', info: 'Closed-loop dynamics at 400 Hz; shared bit-for-bit control logic between C++ and JS.' }
    ];

    const arrows = [
      [185, 63, 230, 63], [405, 63, 450, 63], [635, 63, 675, 63],
      [748, 96, 748, 195], [748, 195, 620, 195],
      [230, 195, 102, 195], [102, 195, 102, 96]
    ];
    arrows.forEach(([x1, y1, x2, y2]) => {
      svg.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: '#60a5fa', 'stroke-width': 2 }));
    });

    boxes.forEach(b => {
      const g = svgEl('g', { class: 'comp', 'data-title': b.title, 'data-info': b.info }, [
        svgEl('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 8, class: 'outline comp-body' }),
        svgEl('text', { x: b.x + b.w / 2, y: b.y + 27, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, class: 'comp-label' }, [document.createTextNode(b.title)]),
        svgEl('text', { x: b.x + b.w / 2, y: b.y + 47, 'text-anchor': 'middle', 'font-size': 10.5 }, [document.createTextNode(b.sub)])
      ]);
      svg.appendChild(g);
    });

    return wrapDiagram(svg, 'Closed-loop 400 Hz architecture (hover/click any block).');
  };
})(typeof window !== 'undefined' ? window : globalThis);
