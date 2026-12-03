/* =====================================================================
 * format.js — small helpers: numbers, units, math, DOM, downloads
 * Plain script: attaches to the global VTVL namespace (no modules, so the
 * site also runs from file:// and can be bundled into a single file).
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const DEG = Math.PI / 180, RAD = 180 / Math.PI;
  const G0 = 9.80665;

  /** Fixed decimals with thousands separators; trims trailing zeros when trim=true */
  function fmt(x, d = 2, opts = {}) {
    if (x === null || x === undefined || Number.isNaN(x)) return '–';
    if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
    const { trim = false, sep = true } = opts;
    let s;
    if (trim) {
      s = parseFloat(x.toFixed(d)).toString();
    } else {
      s = Math.abs(x).toFixed(d);
    }
    if (sep) {
      const [i, f] = s.split('.');
      s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (f !== undefined ? '.' + f : '');
    }
    return (x < 0 && !s.startsWith('-') ? '−' : '') + s;
  }
  /** Compact engineering notation: 1.23e-4 -> "123e-6" style is avoided; uses SI prefix */
  function fmtSci(x, d = 2) {
    if (x === 0) return '0';
    const e = Math.floor(Math.log10(Math.abs(x)));
    if (e >= -2 && e <= 4) return fmt(x, d, { trim: true });
    return x.toExponential(d).replace('e+', 'e').replace('e-0', 'e-').replace('e+0', 'e');
  }
  function pct(x, d = 0) { return fmt(100 * x, d) + '%'; }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  /** Attribute-safe id */
  const uid = (() => { let n = 0; return (p = 'id') => `${p}-${++n}`; })();

  function download(filename, text, mime = 'text/plain') {
    const blob = new Blob([text], { type: mime + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  }
  function toCsv(rows) {
    const q = v => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return rows.map(r => r.map(q).join(',')).join('\n');
  }

  function debounce(fn, ms = 80) {
    let t; return function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); };
  }
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  /** Set text content if the element exists */
  function setText(el, txt) { if (el && el.textContent !== txt) el.textContent = txt; }

  /** Quaternion helpers [w,x,y,z], body->world */
  const quat = {
    normalize(q) { const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]; },
    multiply(a, b) {
      const [w1, x1, y1, z1] = a, [w2, x2, y2, z2] = b;
      return [
        w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2,
        w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
        w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
        w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2];
    },
    conjugate(q) { return [q[0], -q[1], -q[2], -q[3]]; },
    fromAxisAngle(ax, ang) { const s = Math.sin(ang / 2); return [Math.cos(ang / 2), ax[0] * s, ax[1] * s, ax[2] * s]; },
    fromSmallRotation(v) { // v = rotation vector (rad), exact enough for small angles
      const a = Math.hypot(v[0], v[1], v[2]);
      if (a < 1e-12) return [1, v[0] / 2, v[1] / 2, v[2] / 2];
      const s = Math.sin(a / 2) / a;
      return [Math.cos(a / 2), v[0] * s, v[1] * s, v[2] * s];
    },
    /** rotate vector v by q (body->world) */
    rotate(q, v) {
      const [w, x, y, z] = q, [vx, vy, vz] = v;
      // t = 2 * (q_vec x v)
      const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
      return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
    },
    /** rotate vector by the inverse of q (world->body) */
    rotateInv(q, v) { return quat.rotate(quat.conjugate(q), v); },
    toMatrix(q) {
      const [w, x, y, z] = q;
      return [
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]];
    },
    /** tilt angle (rad) of body z axis away from world up */
    tilt(q) { const z = quat.rotate(q, [0, 0, 1]); return Math.acos(clamp(z[2], -1, 1)); }
  };
  const vec = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]),
    norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  };

  Object.assign(V, { clamp, lerp, DEG, RAD, G0, fmt, fmtSci, pct, escapeHtml, uid, download, toCsv, debounce, $, $$, setText, quat, vec });
})(typeof window !== 'undefined' ? window : globalThis);
