/* =====================================================================
 * diagrams/wiring.js — Teensy 4.1 Avionics & Power Harness SVG
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};

  V.diagrams.wiring = function () {
    const { svgEl, wrapDiagram } = V.diagrams;
    const svg = svgEl('svg', { viewBox: '0 0 820 300' });

    const nodes = [
      { x: 310, y: 95,  w: 200, h: 120, t: 'Teensy 4.1 FC', s: '400 Hz Loop · SD Log', info: 'ARM Cortex-M7 @ 600 MHz. Note: resolve Pin 14 (GPS_TX vs ADC_VBAT) conflict before adding GPS.' },
      { x: 30,  y: 25,  w: 190, h: 52,  t: 'ICM-42688-P IMU', s: 'SPI0: CS10 INT9 1kHz', info: 'Primary 6-axis IMU on SPI0 (MOSI 11, MISO 12, SCK 13).' },
      { x: 30,  y: 95,  w: 190, h: 52,  t: 'BMP390 + TFmini-S', s: 'I2C0 (18/19) · UART2 (7/8)', info: 'Barometer at 0x76 (50 Hz) + LiDAR rangefinder on Serial2 (100 Hz).' },
      { x: 30,  y: 165, w: 190, h: 52,  t: 'Pressure + Vbat ADC', s: 'A0..A3 (Pins 14..17)', info: '0.5–4.5 V ratiometric transducers via 10k/20k divider; 2S Vbat via 10k/3.3k divider.' },
      { x: 30,  y: 235, w: 190, h: 48,  t: '2S LiPo 1300 mAh', s: '7.4 V + 5V/6V BEC', info: 'Powers Teensy 5 V rail, 6 V servo rail, and 7.4 V valve/igniter drivers.' },
      { x: 600, y: 25,  w: 190, h: 52,  t: 'RFD900x Radio', s: 'Serial1 (Pins 0/1)', info: '915 MHz 50 Hz telemetry downlink + ASCII command uplink.' },
      { x: 600, y: 95,  w: 190, h: 52,  t: 'TVC Servos (P/Y)', s: 'PWM Pins 2, 3 (6 V)', info: 'DS3218 digital servos driven via 20 mm horn / 35 mm lever kinematics.' },
      { x: 600, y: 165, w: 190, h: 52,  t: 'Valves & Igniter', s: 'Pins 28..33 (High-side)', info: 'LOX/Fuel mains (28,29), Press (30), Vents (31,32 fail-open), Igniter (33).' },
      { x: 600, y: 235, w: 190, h: 48,  t: 'Arm Plug & Buzzer', s: 'Pin 34 (LOW=Arm) · Pin 6', info: 'Pulling arm plug immediately triggers hardware abort & disarm.' }
    ];

    const wires = [
      { d: 'M220,51 L310,120', c: '#22d3ee', info: 'SPI0 (Pins 9, 10, 11, 12, 13)' },
      { d: 'M220,121 L310,145', c: '#34d399', info: 'I2C0 (18/19) & UART2 (7/8)' },
      { d: 'M220,191 L310,175', c: '#fbbf24', info: 'ADC A0..A3 (Pins 14..17)' },
      { d: 'M510,120 L600,51', c: '#8b7cf6', info: 'Serial1 TX1/RX1 (Pins 0, 1 @ 115200 baud)' },
      { d: 'M510,145 L600,121', c: '#60a5fa', info: 'PWM Servo outputs (Pins 2, 3)' },
      { d: 'M510,175 L600,191', c: '#f87171', info: 'Valve & Igniter MOSFET drivers (Pins 28..33)' },
      { d: 'M510,200 L600,259', c: '#fbbf24', info: 'ARM_SENSE (34) + Buzzer (6)' }
    ];

    wires.forEach(w => {
      svg.appendChild(svgEl('path', { d: w.d, class: 'wire-hit', 'data-title': 'Harness Bus', 'data-info': w.info }));
      svg.appendChild(svgEl('path', { d: w.d, class: 'wire', stroke: w.c }));
    });

    nodes.forEach(n => {
      svg.appendChild(svgEl('g', { class: 'comp', 'data-title': n.t, 'data-info': n.info }, [
        svgEl('rect', { x: n.x, y: n.y, width: n.w, height: n.h, rx: 8, class: 'outline comp-body' }),
        svgEl('text', { x: n.x + n.w / 2, y: n.y + 22, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700, class: 'comp-label' }, [document.createTextNode(n.t)]),
        svgEl('text', { x: n.x + n.w / 2, y: n.y + 40, 'text-anchor': 'middle', 'font-size': 10.5 }, [document.createTextNode(n.s)])
      ]));
    });

    return wrapDiagram(svg, 'Click any avionics block or harness line to inspect pin assignments.');
  };
})(typeof window !== 'undefined' ? window : globalThis);
