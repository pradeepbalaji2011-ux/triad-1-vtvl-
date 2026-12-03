/* =====================================================================
 * diagrams/ga.js — General Arrangement (side elevation + dimensions)
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};

  V.diagrams.ga = function () {
    const c = V.store.config(), d = V.store.derive(), g = c.geometry;
    const { svgEl, wrapDiagram, dimLine } = V.diagrams;
    const svg = svgEl('svg', { viewBox: '0 0 640 420' });

    const scale = 280; // px per meter
    const yGround = 370;
    const xCenter = 310;
    const zToY = z => yGround - z * scale;

    // Ground line & centerline
    svg.appendChild(svgEl('line', { x1: 60, y1: yGround, x2: 560, y2: yGround, stroke: '#475569', 'stroke-width': 2 }));
    svg.appendChild(svgEl('line', { x1: xCenter, y1: 30, x2: xCenter, y2: yGround + 15, class: 'center' }));

    // Legs (2 visible splayed struts from baseRingZ to footRadius)
    const rAttachPx = d.legAttachR * scale;
    const rFootPx = g.footRadius * scale;
    const yRing = zToY(g.baseRingZ);
    [-1, 1].forEach(side => {
      svg.appendChild(svgEl('line', {
        x1: xCenter + side * rAttachPx, y1: yRing,
        x2: xCenter + side * rFootPx, y2: yGround,
        stroke: '#94a3b8', 'stroke-width': 5, 'stroke-linecap': 'round'
      }));
      svg.appendChild(svgEl('circle', { cx: xCenter + side * rFootPx, cy: yGround - 3, r: 6, class: 'outline' }));
    });

    // Propellant pod
    const podW = d.bodyWidth * scale;
    const podTopY = zToY(g.podBottomZ + g.podLength);
    const podBotY = zToY(g.podBottomZ);
    svg.appendChild(svgEl('g', {
      class: 'comp', 'data-title': 'Propellant & Pressurant Pods',
      'data-info': `3-pod cluster: 2× ${c.propellant.tankVolumeL} L tanks + ${c.propellant.bottleL} L N2 bottle. Pod length ${V.fmt(g.podLength * 1000, 0)} mm.`
    }, [
      svgEl('rect', { x: xCenter - podW / 2, y: podTopY, width: podW, height: podBotY - podTopY, rx: 14, class: 'outline comp-body' }),
      svgEl('text', { x: xCenter, y: (podTopY + podBotY) / 2, 'text-anchor': 'middle', 'font-size': 12, class: 'comp-label' }, [document.createTextNode('LOX / EtOH / N2 Pods')])
    ]));

    // Engine & nozzle
    const yPivot = zToY(g.pivotZ);
    const yExit = zToY(g.pivotZ - V.LAYOUT.nozzleExitBelowPivotM);
    svg.appendChild(svgEl('g', {
      class: 'comp', 'data-title': '320 N Gimballed Engine',
      'data-info': `Gimbal pivot z = ${g.pivotZ} m, ±${c.tvc.rangeDeg}° range, liftoff lever arm ${V.fmt(d.leverArm, 3)} m.`
    }, [
      svgEl('polygon', {
        points: `${xCenter - 16},${yPivot} ${xCenter + 16},${yPivot} ${xCenter + 22},${yExit} ${xCenter - 22},${yExit}`,
        class: 'cut comp-body'
      }),
      svgEl('circle', { cx: xCenter, cy: yPivot, r: 5, fill: '#fbbf24' })
    ]));

    // CG & CP markers
    const yCg = zToY(d.zCgLiftoff);
    const yCp = zToY(g.cpZ);
    svg.appendChild(svgEl('circle', { cx: xCenter, cy: yCg, r: 6, fill: '#22d3ee' }));
    svg.appendChild(svgEl('text', { x: xCenter + 12, y: yCg + 4, 'font-size': 11, fill: '#22d3ee' }, [document.createTextNode(`CG (${V.fmt(d.zCgLiftoff, 3)} m)`)]));
    svg.appendChild(svgEl('circle', { cx: xCenter, cy: yCp, r: 5, fill: '#f87171' }));
    svg.appendChild(svgEl('text', { x: xCenter + 12, y: yCp + 4, 'font-size': 11, fill: '#f87171' }, [document.createTextNode(`CP (${V.fmt(g.cpZ, 2)} m)`)]));

    // Dimensions
    svg.appendChild(dimLine(xCenter - rFootPx, yGround + 22, xCenter + rFootPx, yGround + 22, `Footprint Ø ${V.fmt(d.footprintDiameter, 2)} m`, xCenter, yGround + 38));
    svg.appendChild(dimLine(95, yGround, 95, podTopY, `Pod top ${V.fmt(g.podBottomZ + g.podLength, 2)} m`, 60, (yGround + podTopY) / 2));

    return wrapDiagram(svg, `General arrangement scaled from live parameters (lever arm ${V.fmt(d.leverArm, 3)} m, tip-over ${V.fmt(d.tipOverDeg, 1)}°).`);
  };
})(typeof window !== 'undefined' ? window : globalThis);
