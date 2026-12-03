/* =====================================================================
 * pages/firmware.js — Interactive Teensy 4.1 C++ source viewer
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.firmware = function (rootEl) {
    const { el, pageHead, panel, codeBlock, callout } = V.ui;
    const sources = V.FIRMWARE_SOURCES || {};
    const names = Object.keys(sources);

    rootEl.appendChild(pageHead('Flight Firmware (C++)', 'Teensy 4.1 Source Viewer', 'Pure-math estimator, controller, and failsafe logic mirrored in assets/js/control/, plus Teensy hardware drivers.'));
    rootEl.appendChild(callout('warn', 'Before compiling for Teensy 4.1, fix <code>Pins::ADC_P_CHAMBER</code> -> <code>Pins::ADC_P_CHAM</code> in <code>sensors.cpp</code> and resolve the Pin 14 overlap between <code>GPS_TX</code> and <code>ADC_VBAT</code> in <code>config.h</code>.'));

    if (!names.length) {
      rootEl.appendChild(panel('Sources', 'No embedded firmware sources found.'));
      return;
    }

    let current = names.includes('controller.cpp') ? 'controller.cpp' : names[0];
    const viewerHost = el('div');
    const btnBar = el('div', { class: 'scenario-list mb0' });

    function renderFile(fname) {
      current = fname;
      btnBar.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b.textContent === fname));
      viewerHost.innerHTML = '';
      viewerHost.appendChild(codeBlock(`assets/firmware/${fname}`, 'cpp', sources[fname]));
    }

    names.forEach(n => {
      const b = el('button', { type: 'button', class: 'btn btn-sm', text: n });
      b.addEventListener('click', () => renderFile(n));
      btnBar.appendChild(b);
    });

    rootEl.appendChild(panel('Firmware Files', [btnBar, el('div', { class: 'mt' }, viewerHost)]));
    renderFile(current);
  };
})(typeof window !== 'undefined' ? window : globalThis);
