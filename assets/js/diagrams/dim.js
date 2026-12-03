/* =====================================================================
 * diagrams/dim.js — SVG helper primitives & interactive wrapper
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs = {}, children = []) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    });
    children.forEach(c => c && node.appendChild(c));
    return node;
  }

  function wrapDiagram(svg, defaultInfo = 'Hover or click a component to inspect.') {
    const { el } = V.ui;
    const info = el('div', { class: 'diag-info', text: defaultInfo });
    const wrap = el('div', { class: 'diag-wrap' }, svg, info);

    svg.querySelectorAll('.comp, .wire-hit').forEach(node => {
      const desc = node.getAttribute('data-info');
      const title = node.getAttribute('data-title');
      if (!desc && !title) return;
      const activate = () => {
        svg.querySelectorAll('.hl').forEach(x => x.classList.remove('hl'));
        node.classList.add('hl');
        info.innerHTML = title ? `<b>${V.escapeHtml(title)}</b> <span>${V.escapeHtml(desc || '')}</span>` : V.escapeHtml(desc);
      };
      node.addEventListener('mouseenter', activate);
      node.addEventListener('click', activate);
    });
    return wrap;
  }

  function dimLine(x1, y1, x2, y2, label, tx, ty) {
    return svgEl('g', {}, [
      svgEl('line', { x1, y1, x2, y2, class: 'dim-line' }),
      svgEl('text', { x: tx ?? (x1 + x2) / 2, y: ty ?? (y1 + y2) / 2 - 4, class: 'dim-text', 'text-anchor': 'middle' }, [document.createTextNode(label)])
    ]);
  }

  V.diagrams = V.diagrams || {};
  V.diagrams.svgEl = svgEl;
  V.diagrams.wrapDiagram = wrapDiagram;
  V.diagrams.dimLine = dimLine;
})(typeof window !== 'undefined' ? window : globalThis);
