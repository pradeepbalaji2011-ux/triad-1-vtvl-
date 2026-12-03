/* =====================================================================
 * pages/build.js — Step-by-step assembly guide + joining-component visuals
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  function jointDiagramPodsLegs() {
    const { svgEl, wrapDiagram, dimLine } = V.diagrams;
    const svg = svgEl('svg', { viewBox: '0 0 760 280' });

    // Left: Top-down 0/120/240 pod & 60/180/300 leg pattern
    const cx = 175, cy = 140, rRing = 64, rPod = 42, rFoot = 110;
    svg.appendChild(svgEl('circle', { cx, cy, r: rRing, class: 'outline' }));
    svg.appendChild(svgEl('text', { x: cx, y: 24, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700 }, [document.createTextNode('Top View: 0/120/240° Pods & 60/180/300° Legs')]));

    [0, 120, 240].forEach((deg, idx) => {
      const a = deg * Math.PI / 180;
      const px = cx + rPod * Math.cos(a), py = cy + rPod * Math.sin(a);
      const labels = ['LOX Pod (0°)', 'EtOH Pod (120°)', 'N2 COPV (240°)'];
      svg.appendChild(svgEl('g', {
        class: 'comp', 'data-title': labels[idx],
        'data-info': 'Clamped between base ring (z=0.30 m) and top ring (z=0.825 m) via 2× 6061-T6 saddle clamps + M5 socket cap bolts.'
      }, [
        svgEl('circle', { cx: px, cy: py, r: 28, class: 'cut comp-body' }),
        svgEl('text', { x: px, y: py + 4, 'text-anchor': 'middle', 'font-size': 9.5, class: 'comp-label' }, [document.createTextNode(['LOX', 'EtOH', 'N2'][idx])])
      ]));
    });

    [60, 180, 300].forEach((deg, idx) => {
      const a = deg * Math.PI / 180;
      const x1 = cx + (rRing - 4) * Math.cos(a), y1 = cy + (rRing - 4) * Math.sin(a);
      const x2 = cx + rFoot * Math.cos(a), y2 = cy + rFoot * Math.sin(a);
      svg.appendChild(svgEl('g', {
        class: 'comp', 'data-title': `Leg ${idx + 1} (${deg}°)`,
        'data-info': '22/18 mm CFRP strut bolted to base-ring clevis (M6 shoulder bolt) and splayed 54.8° out to 0.50 m foot radius.'
      }, [
        svgEl('line', { x1, y1, x2, y2, stroke: '#94a3b8', 'stroke-width': 6, 'stroke-linecap': 'round', class: 'comp-body' }),
        svgEl('circle', { cx: x2, cy: y2, r: 9, class: 'outline comp-body' })
      ]));
    });

    // Right: Side cross-section of Leg Clevis + Foot Pad joint
    svg.appendChild(svgEl('text', { x: 545, y: 24, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700 }, [document.createTextNode('Detail: Clevis Bracket & Foot Pad Joint')]));
    svg.appendChild(svgEl('rect', { x: 405, y: 60, width: 85, height: 22, rx: 4, class: 'outline' }));
    svg.appendChild(svgEl('text', { x: 447, y: 75, 'text-anchor': 'middle', 'font-size': 10 }, [document.createTextNode('Al Base Ring')]));
    svg.appendChild(svgEl('g', {
      class: 'comp', 'data-title': 'M6 Clevis & Epoxy Insert',
      'data-info': 'Machined 6061-T6 insert bonded 35 mm into 22/18 mm CFRP tube with structural epoxy (DP420); pinned with M6 shoulder bolt + nyloc nut.'
    }, [
      svgEl('rect', { x: 470, y: 64, width: 34, height: 32, rx: 4, class: 'cut comp-body' }),
      svgEl('circle', { cx: 487, cy: 80, r: 5, fill: '#fbbf24' }),
      svgEl('line', { x1: 495, y1: 88, x2: 640, y2: 215, stroke: '#94a3b8', 'stroke-width': 12, 'stroke-linecap': 'round', class: 'comp-body' })
    ]));
    svg.appendChild(svgEl('g', {
      class: 'comp', 'data-title': 'Damped Foot Pad (40 mm stroke)',
      'data-info': 'Ball-joint foot cup + neoprene/sorbothane energy pad rated to 2500 N allowable load per leg.'
    }, [
      svgEl('rect', { x: 615, y: 215, width: 54, height: 18, rx: 6, class: 'outline comp-body' }),
      svgEl('text', { x: 642, y: 250, 'text-anchor': 'middle', 'font-size': 10 }, [document.createTextNode('Foot Pad')])
    ]));
    svg.appendChild(dimLine(495, 195, 640, 195, 'Splay 54.8° (L = 521 mm)', 568, 188));

    return wrapDiagram(svg, 'Click or hover any pod, leg strut, or clevis joint to inspect fastener & bonding details.');
  }

  function jointDiagramGimbal() {
    const { svgEl, wrapDiagram } = V.diagrams;
    const svg = svgEl('svg', { viewBox: '0 0 760 250' });

    svg.appendChild(svgEl('text', { x: 380, y: 22, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700 }, [document.createTextNode('TVC 2-Axis Gimbal Yoke & Servo Pushrod Linkage')]));

    // Base ring mount + servo
    svg.appendChild(svgEl('g', {
      class: 'comp', 'data-title': 'DS3218 Digital Servo + Horn',
      'data-info': 'Mounted to base ring underside; 20 mm Al servo horn rotates ±10.5° to drive ±6° nozzle gimbal.'
    }, [
      svgEl('rect', { x: 80, y: 65, width: 95, height: 55, rx: 6, class: 'outline comp-body' }),
      svgEl('text', { x: 127, y: 97, 'text-anchor': 'middle', 'font-size': 11, class: 'comp-label' }, [document.createTextNode('DS3218 Servo')]),
      svgEl('rect', { x: 175, y: 84, width: 32, height: 12, rx: 3, class: 'cut comp-body' })
    ]));

    // Pushrod + ball links
    svg.appendChild(svgEl('g', {
      class: 'comp', 'data-title': 'M3 Threaded Pushrod + Ball Links',
      'data-info': 'Zero-backlash M3 rod-end bearings connect 20 mm servo horn to 35 mm nozzle lever arm (1.75:1 mechanical advantage).'
    }, [
      svgEl('line', { x1: 207, y1: 90, x2: 430, y2: 145, stroke: '#22d3ee', 'stroke-width': 4, class: 'comp-body' }),
      svgEl('circle', { cx: 207, cy: 90, r: 6, fill: '#fbbf24' }),
      svgEl('circle', { cx: 430, cy: 145, r: 6, fill: '#fbbf24' }),
      svgEl('text', { x: 318, y: 105, 'text-anchor': 'middle', 'font-size': 10.5 }, [document.createTextNode('M3 Pushrod (Ball-End)')])
    ]));

    // Gimbal yoke + copper engine
    svg.appendChild(svgEl('g', {
      class: 'comp', 'data-title': '2-Axis Gimbal Yoke & Copper Nozzle',
      'data-info': 'Crossed-pin Cardan yoke with flanged ball bearings (ABEC-5) at z = 0.215 m; nozzle lever arm l_n = 35 mm below pivot.'
    }, [
      svgEl('rect', { x: 430, y: 45, width: 120, height: 22, rx: 4, class: 'outline' }),
      svgEl('circle', { cx: 490, cy: 95, r: 16, class: 'cut comp-body' }),
      svgEl('polygon', { points: '462,95 518,95 530,210 450,210', class: 'cut comp-body' }),
      svgEl('text', { x: 490, y: 170, 'text-anchor': 'middle', 'font-size': 11, class: 'comp-label' }, [document.createTextNode('Regen Engine')])
    ]));

    // Plumbing flex hoses note
    svg.appendChild(svgEl('g', {
      class: 'comp', 'data-title': 'Braided PTFE Flex Lines',
      'data-info': 'AN-4 braided stainless/PTFE loops route LOX and Ethanol across the gimbal pivot with minimal spring stiffness.'
    }, [
      svgEl('path', { d: 'M590,60 C660,60 660,130 524,130', fill: 'none', stroke: '#f59e0b', 'stroke-width': 4, class: 'wire' }),
      svgEl('text', { x: 640, y: 98, 'font-size': 10.5 }, [document.createTextNode('AN-4 Flex Loop')])
    ]));

    return wrapDiagram(svg, 'Click or hover the servo, pushrod, Cardan yoke, or flex hose to see joining hardware.');
  }

  V.pages.build = function (rootEl) {
    const { el, pageHead, panel, callout } = V.ui;

    rootEl.appendChild(pageHead(
      'Step-by-Step Assembly Manual',
      'Complete Build & Joining Guide',
      'End-to-end build sequence from raw tubes and machined rings to avionics harness, pressure proof testing, and HIL bench sign-off.'
    ));

    rootEl.appendChild(callout('info', 'Pair this guide with the interactive <a href="#/design3d">3D Design Viewer</a> (use Exploded View) to inspect how every part seats together.'));

    rootEl.appendChild(panel('Visual 1 — Structural Rings, 3-Pod Cluster & Landing Leg Joinery', jointDiagramPodsLegs()));
    rootEl.appendChild(panel('Visual 2 — TVC Gimbal Yoke, Servo Pushrods & Flex Plumbing', jointDiagramGimbal()));

    const phases = [
      {
        title: 'Phase 1 — Frame, Rings & Landing Gear Assembly',
        steps: [
          { t: 'Machine & deburr Al 6061-T6 base and top rings', d: 'Cut 0°/120°/240° pod saddle cutouts and 60°/180°/300° leg clevis pockets. Test-fit M5/M6 hardware.' },
          { t: 'Bond CFRP landing struts to Al inserts', d: 'Scuff-sand the inner 35 mm of each 22/18 mm CFRP tube, degrease with acetone, and bond machined clevis/foot inserts with DP420 structural epoxy. Cure 24 h in alignment jig.' },
          { t: 'Bolt legs & damped foot pads to base ring', d: 'Pin each strut to the base ring clevis with M6 shoulder bolts and nyloc nuts; attach 40 mm stroke rubberized foot pads.' }
        ]
      },
      {
        title: 'Phase 2 — Propellant Tanks, N2 COPV & Plumbing Manifold',
        steps: [
          { t: 'LOX-clean all oxidizer-wetted hardware', d: 'Clean the LOX tank, fittings, ball valve, and braided flex line per ASTM G93 / CGA 4.1 Level I. Bag until assembly.' },
          { t: 'Hydrostatic proof test tanks to 1.5× MEOP (33 bar)', d: 'Fill with water, bleed air, pressurize to 33 bar for 5 min, and inspect welded 2:1 elliptical domes for zero permanent deformation.' },
          { t: 'Mount pods & manifold onto rings', d: 'Seat the LOX tank (0°), Ethanol tank (120°), and 300 bar N2 COPV (240°) into the base/top ring saddles and torque M5 clamp bolts. Install 20 bar regulator, 24 bar relief valves, and fail-open vent solenoids.' }
        ]
      },
      {
        title: 'Phase 3 — Copper Engine, TVC Gimbal & Pushrod Linkage',
        steps: [
          { t: 'Assemble 2-axis Cardan gimbal yoke', d: 'Press flanged bearings into the gimbal ring and bolt the yoke carrier beneath the base ring at z = 0.215 m pivot height.' },
          { t: 'Attach DS3218 servos & zero-backlash pushrods', d: 'Center both servos at 90° PWM, install 20 mm horns perpendicular to the pushrods, and adjust M3 ball links to the 35 mm nozzle lever arms so ±10.5° servo travel yields ±6° nozzle gimbal.' },
          { t: 'Connect AN-4 braided flex lines & torch igniter', d: 'Route LOX and Ethanol flex loops with slack around the pivot so gimbal travel exerts minimal restoring torque. Verify free ±6° sweep by hand.' }
        ]
      },
      {
        title: 'Phase 4 — Avionics Bay, Wiring & Firmware Verification',
        steps: [
          { t: 'Populate Teensy 4.1 carrier & sensor bus', d: 'Wire ICM-42688-P on SPI0 (CS 10, INT 9), BMP390 on I2C0 (18/19), TFmini-S on UART2 (7/8), RFD900x on Serial1 (0/1), and pressure transducers on A1..A3 (pins 15..17).' },
          { t: 'Wire high-side MOSFET valve drivers & arm plug', d: 'Connect LOX/Fuel/Press/Vents/Igniter to pins 28..33 and physical arm plug to pin 34 (LOW = armed). Verify vents open immediately when unpowered or arm plug is pulled.' },
          { t: 'Flash firmware & run HIL Bench Gate', d: 'Upload Teensy 4.1 firmware, enter BENCH mode (B), tilt vehicle ±10° to verify restoring gimbal direction, and verify 50 Hz telemetry + microSD flight.csv logging before any cold-flow or hot-fire test.' }
        ]
      }
    ];

    phases.forEach(ph => {
      const ol = el('ol', { class: 'steps' }, ph.steps.map(s =>
        el('li', null, el('b', { text: s.t }), el('p', { text: s.d }))
      ));
      rootEl.appendChild(panel(ph.title, ol));
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
