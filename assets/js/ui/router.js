/* =====================================================================
 * ui/router.js — hash-based SPA navigation, sidebar, theme & readiness
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};

  const ROUTES = [
    { id: 'overview',     num: '01', title: 'Overview',          sub: 'Architecture & summary' },
    { id: 'design3d',     num: '02', title: '3D Design',         sub: 'Detailed CAD & exploded' },
    { id: 'build',        num: '03', title: 'Build Guide',       sub: 'Step-by-step & joints' },
    { id: 'sim',          num: '04', title: '3D Flight Sim',     sub: '6-DOF closed loop' },
    { id: 'parameters',   num: '05', title: 'Parameters',        sub: 'Live design config' },
    { id: 'verification', num: '06', title: 'Verification',      sub: 'Design checks & V&V' },
    { id: 'analysis',     num: '07', title: 'Analysis Report',   sub: 'Audit & findings' },
    { id: 'mechanical',   num: '08', title: 'Mechanical',        sub: 'Structure, CG & legs' },
    { id: 'propulsion',   num: '09', title: 'Propulsion',        sub: 'Engine & feed system' },
    { id: 'electrical',   num: '10', title: 'Electrical',        sub: 'Power & link budget' },
    { id: 'avionics',     num: '11', title: 'Avionics',          sub: 'Sensors & pin map' },
    { id: 'firmware',     num: '12', title: 'Firmware',          sub: 'Teensy 4.1 C++ source' },
    { id: 'hil',          num: '13', title: 'HIL Bench',         sub: 'Tilt pad & state test' },
    { id: 'bom',          num: '14', title: 'BOM',               sub: 'Parts & mass rollup' },
    { id: 'testing',      num: '15', title: 'Test & Safety',     sub: 'Checklists & FMEA' },
    { id: 'resources',    num: '16', title: 'Resources',         sub: 'CLI tools & glossary' }
  ];

  let activeCleanup = null;

  function renderNav(currentId) {
    const list = document.getElementById('navList');
    if (!list) return;
    list.innerHTML = '';
    ROUTES.forEach(r => {
      const a = document.createElement('a');
      a.href = `#/${r.id}`;
      if (r.id === currentId) a.className = 'active';
      a.innerHTML = `<span class="num">${r.num}</span><span>${r.title}<span class="sub">${r.sub}</span></span>`;
      a.addEventListener('click', () => closeDrawer());
      const li = document.createElement('li');
      li.appendChild(a);
      list.appendChild(li);
    });
  }

  function closeDrawer() {
    const sb = document.getElementById('sidebar');
    const scrim = document.getElementById('scrim');
    const btn = document.getElementById('menuBtn');
    if (sb) sb.classList.remove('open');
    if (scrim) scrim.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function navigate() {
    const raw = (location.hash || '#/overview').replace(/^#\/?/, '').split('?')[0];
    const route = ROUTES.find(r => r.id === raw) || ROUTES[0];
    if (activeCleanup) { try { activeCleanup(); } catch (e) { console.error(e); } activeCleanup = null; }
    V.store.state.ui.page = route.id;
    renderNav(route.id);
    const container = document.getElementById('page');
    if (!container) return;
    container.innerHTML = '';
    const pageFn = V.pages && V.pages[route.id];
    if (typeof pageFn === 'function') {
      const res = pageFn(container);
      if (typeof res === 'function') activeCleanup = res;
    } else {
      container.textContent = `Page "${route.id}" not registered.`;
    }
    const main = document.getElementById('main');
    if (main) main.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  function init() {
    window.addEventListener('hashchange', navigate);
    navigate();
  }

  V.router = { ROUTES, init, navigate, closeDrawer };
})(typeof window !== 'undefined' ? window : globalThis);
