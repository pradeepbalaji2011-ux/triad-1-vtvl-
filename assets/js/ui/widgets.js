/* =====================================================================
 * ui/widgets.js — reusable DOM builders matching assets/css/style.css
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const { escapeHtml } = V;

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs && typeof attrs === 'object' && !(attrs instanceof Node)) {
      Object.entries(attrs).forEach(([k, v]) => {
        if (v === undefined || v === null || v === false) return;
        if (k === 'class' || k === 'className') node.className = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k === 'text') node.textContent = v;
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else node.setAttribute(k, v === true ? '' : String(v));
      });
    } else if (attrs !== undefined && attrs !== null) {
      children.unshift(attrs);
    }
    children.flat(Infinity).forEach(ch => {
      if (ch === null || ch === undefined || ch === false) return;
      node.appendChild(ch instanceof Node ? ch : document.createTextNode(String(ch)));
    });
    return node;
  }

  function pageHead(eyebrow, title, lead) {
    return el('header', { class: 'page-head' },
      el('div', { class: 'eyebrow', text: eyebrow }),
      el('h1', { text: title }),
      lead ? el('p', { class: 'lead', text: lead }) : null
    );
  }

  function panel(title, body, opts = {}) {
    const p = el('section', { class: 'panel' + (opts.flush ? ' flush' : '') + (opts.cls ? ' ' + opts.cls : '') });
    if (title) {
      const t = el('div', { class: 'panel-title' }, el('span', { text: title }));
      if (opts.tools) {
        const tools = el('div', { class: 'tools' });
        (Array.isArray(opts.tools) ? opts.tools : [opts.tools]).forEach(x => x && tools.appendChild(x));
        t.appendChild(tools);
      }
      p.appendChild(t);
    }
    if (Array.isArray(body)) body.forEach(b => b && p.appendChild(b instanceof Node ? b : el('p', { text: b })));
    else if (body) p.appendChild(body instanceof Node ? body : el('p', { text: body }));
    return p;
  }

  function kpiStrip(items) {
    return el('div', { class: 'kpi-strip' }, items.map(it =>
      el('div', { class: 'stat' + (it.tone ? ' ' + it.tone : '') },
        el('span', { class: 'l', text: it.label }),
        el('span', { class: 'v' }, it.value, it.unit ? el('small', { text: it.unit }) : null)
      )
    ));
  }

  function badge(text, tone = '') {
    return el('span', { class: 'badge' + (tone ? ' ' + tone : ''), text });
  }

  function callout(tone, htmlOrText) {
    const c = el('div', { class: 'callout ' + (tone || 'info') });
    if (typeof htmlOrText === 'string') c.innerHTML = `<p>${htmlOrText}</p>`;
    else c.appendChild(htmlOrText);
    return c;
  }

  function table(cols, rows, opts = {}) {
    let sortCol = opts.sortCol ?? -1, sortDir = 1;
    const wrap = el('div', { class: 'table-wrap' });
    const tbl = el('table', { class: 'table' + (opts.compact ? ' compact' : '') });
    const thead = el('thead'), tbody = el('tbody');
    const hdrRow = el('tr');
    cols.forEach((c, idx) => {
      const th = el('th', { class: (c.num ? 'num ' : '') + (opts.sortable !== false ? 'sortable' : ''), text: c.label });
      if (opts.sortable !== false) {
        th.addEventListener('click', () => {
          sortDir = sortCol === idx ? -sortDir : 1;
          sortCol = idx;
          renderRows();
        });
      }
      hdrRow.appendChild(th);
    });
    thead.appendChild(hdrRow);

    function renderRows() {
      tbody.innerHTML = '';
      const sorted = rows.slice();
      if (sortCol >= 0) {
        const key = cols[sortCol].key;
        sorted.sort((a, b) => {
          const va = typeof key === 'function' ? key(a) : a[key];
          const vb = typeof key === 'function' ? key(b) : b[key];
          if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * sortDir;
          return String(va ?? '').localeCompare(String(vb ?? '')) * sortDir;
        });
      }
      sorted.forEach(r => {
        const tr = el('tr', { class: r._crit ? 'crit' : '' });
        cols.forEach(c => {
          const val = typeof c.render === 'function' ? c.render(r) : (typeof c.key === 'function' ? c.key(r) : r[c.key]);
          const td = el('td', { class: c.num ? 'num' : '' });
          if (val instanceof Node) td.appendChild(val);
          else td.textContent = val ?? '–';
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    }
    renderRows();
    tbl.appendChild(thead);
    tbl.appendChild(tbody);
    if (opts.foot) {
      const tfoot = el('tfoot');
      const tr = el('tr');
      opts.foot.forEach((f, i) => tr.appendChild(el('td', { class: cols[i]?.num ? 'num' : '', text: f ?? '' })));
      tfoot.appendChild(tr);
      tbl.appendChild(tfoot);
    }
    wrap.appendChild(tbl);
    return wrap;
  }

  function tabs(items, onChange) {
    const wrap = el('div');
    const bar = el('div', { class: 'tabs' });
    const panes = el('div');
    items.forEach((it, idx) => {
      const btn = el('button', { type: 'button', class: idx === 0 ? 'active' : '', text: it.label });
      const pane = el('div', { class: 'tab-pane' + (idx === 0 ? ' active' : '') });
      const content = typeof it.render === 'function' ? it.render() : it.content;
      if (content) pane.appendChild(content instanceof Node ? content : el('div', { html: content }));
      btn.addEventListener('click', () => {
        bar.querySelectorAll('button').forEach(b => b.classList.remove('active'));
        panes.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        pane.classList.add('active');
        if (onChange) onChange(it, idx);
      });
      bar.appendChild(btn);
      panes.appendChild(pane);
    });
    wrap.appendChild(bar);
    wrap.appendChild(panes);
    return wrap;
  }

  function codeBlock(filename, lang, source) {
    const copyBtn = el('button', { type: 'button', class: 'btn btn-sm btn-ghost', text: 'Copy' });
    copyBtn.addEventListener('click', () => {
      if (navigator.clipboard) navigator.clipboard.writeText(source).then(() => toast(`Copied ${filename}`));
      else toast(`Copy ready for ${filename}`);
    });
    const dlBtn = el('button', { type: 'button', class: 'btn btn-sm btn-ghost', text: 'Download' });
    dlBtn.addEventListener('click', () => V.download(filename.split('/').pop(), source));
    const codeHtml = V.highlightCode ? V.highlightCode(source, lang) : escapeHtml(source);
    return el('div', { class: 'code-block' },
      el('div', { class: 'code-head' },
        el('span', { class: 'fname', text: filename }),
        el('span', { class: 'lang', text: lang }),
        copyBtn, dlBtn
      ),
      el('pre', null, el('code', { html: codeHtml }))
    );
  }

  function toast(msg, ms = 2600) {
    const host = document.getElementById('toasts');
    if (!host) return;
    const t = el('div', { class: 'toast', text: msg });
    host.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  function ctlSlider(label, value, min, max, step, unit, onInput) {
    const valSpan = el('span', { class: 'rv', text: `${V.fmt(value, step < 0.1 ? 2 : step < 1 ? 1 : 0)}${unit ? ' ' + unit : ''}` });
    const inp = el('input', { type: 'range', min, max, step, value });
    inp.addEventListener('input', () => {
      const num = parseFloat(inp.value);
      valSpan.textContent = `${V.fmt(num, step < 0.1 ? 2 : step < 1 ? 1 : 0)}${unit ? ' ' + unit : ''}`;
      onInput(num);
    });
    return {
      row: el('div', { class: 'ctl-row' }, el('span', { text: label }), inp, valSpan),
      input: inp,
      setValue(v) {
        inp.value = v;
        valSpan.textContent = `${V.fmt(v, step < 0.1 ? 2 : step < 1 ? 1 : 0)}${unit ? ' ' + unit : ''}`;
      }
    };
  }

  V.ui = { el, pageHead, panel, kpiStrip, badge, callout, table, tabs, codeBlock, toast, ctlSlider };
})(typeof window !== 'undefined' ? window : globalThis);
