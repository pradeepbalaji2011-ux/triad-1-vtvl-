/* =====================================================================
 * pages/propulsion.js — Engine sizing, tanks & pressurant system
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.propulsion = function (rootEl) {
    const { el, pageHead, panel, kpiStrip, table } = V.ui;
    const c = V.store.config(), d = V.store.derive(), e = c.engine, p = c.propellant;

    rootEl.appendChild(pageHead('Propulsion & Feed System', 'LOX / Ethanol Pressure-Fed Engine', '1-D isentropic nozzle sizing, regenerative chamber geometry, 6061-T6 tanks, and regulated 300 bar N2 pressurization.'));

    rootEl.appendChild(kpiStrip([
      { label: 'Thrust / Pc', value: `${e.thrustN} N @ ${e.pcBar}`, unit: 'bar' },
      { label: 'Isp (SL) / Cf', value: `${V.fmt(d.isp, 1)} s / ${V.fmt(d.cf, 2)}` },
      { label: 'Mass Flow (mdot)', value: V.fmt(d.mdot, 4), unit: 'kg/s' },
      { label: 'Throat / Exit Ø', value: `${V.fmt(d.dt * 1000, 1)} / ${V.fmt(d.de * 1000, 1)}`, unit: 'mm' },
      { label: 'O/F Actual', value: V.fmt(d.ofActual, 3) },
      { label: 'N2 Margin', value: V.fmt(d.pressurantMargin, 2), unit: '×', tone: d.pressurantMargin >= 1.25 ? 'ok' : 'warn' }
    ]));

    rootEl.appendChild(panel('Engine & Tank Derived Parameters', table([
      { label: 'Parameter', key: 'k' },
      { label: 'Value', key: 'v', num: true },
      { label: 'Notes', key: 'n' }
    ], [
      { k: 'Exit Mach / Exit Pressure', v: `${V.fmt(d.machExit, 3)} / ${V.fmt(d.peBar, 3)} bar`, n: d.exitMachOverexpanded ? 'Slightly overexpanded at SL' : 'Underexpanded' },
      { k: 'Chamber Ø / Cylindrical Len', v: `${V.fmt(d.dc * 1000, 1)} mm / ${V.fmt(d.lc * 1000, 0)} mm`, n: `L* = ${e.lstar} m, Vc = ${V.fmt(d.vc * 1e6, 0)} cm³` },
      { k: 'LOX Load / Ullage', v: `${p.loxMassKg} kg (${V.fmt(d.vLox * 1000, 2)} L) · ${V.pct(d.ullageLox)}`, n: `4.2 L tank @ ${p.regulatorBar} bar reg` },
      { k: 'Ethanol Load / Ullage', v: `${p.fuelMassKg} kg (${V.fmt(d.vFuel * 1000, 2)} L) · ${V.pct(d.ullageFuel)}`, n: `MEOP ${p.meopBar} bar, relief ${p.reliefBar} bar` },
      { k: 'Pressurant Needed / Usable', v: `${V.fmt(d.pressurantNeededBarL, 0)} / ${V.fmt(d.pressurantUsableBarL, 0)} bar·L`, n: `${p.bottleL} L @ ${p.bottleBar} bar ${p.pressurant}` }
    ])));
  };
})(typeof window !== 'undefined' ? window : globalThis);
