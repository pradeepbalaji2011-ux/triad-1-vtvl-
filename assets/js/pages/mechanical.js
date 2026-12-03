/* =====================================================================
 * pages/mechanical.js — Structure, CG/inertia, landing gear & TVC kinematics
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.mechanical = function (rootEl) {
    const { el, pageHead, panel, kpiStrip, table } = V.ui;
    const c = V.store.config(), d = V.store.derive(), g = c.geometry;

    rootEl.appendChild(pageHead('Mechanical & Structures', 'Airframe, Mass Properties & TVC', '3-pod truss geometry, CG travel across propellant burnoff, Euler leg buckling, and pushrod TVC kinematics.'));

    rootEl.appendChild(kpiStrip([
      { label: 'CG Liftoff / Dry', value: `${V.fmt(d.zCgLiftoff, 3)} / ${V.fmt(d.zCgDry, 3)}`, unit: 'm' },
      { label: 'TVC Lever Arm', value: `${V.fmt(d.leverArm, 3)} -> ${V.fmt(d.leverArmBurnout, 3)}`, unit: 'm' },
      { label: 'Pitch Inertia J', value: V.fmt(d.J, 3), unit: 'kg·m²' },
      { label: 'Leg Buckling Pcr', value: V.fmt(d.legPcr, 0), unit: 'N' },
      { label: 'Max Safe TD Speed', value: V.fmt(d.vMaxLeg, 2), unit: 'm/s' },
      { label: 'Tip-Over Angle', value: V.fmt(d.tipOverDeg, 1), unit: '°' }
    ]));

    rootEl.appendChild(el('div', { class: 'grid grid-side mt' },
      panel('General Arrangement (Scaled)', V.diagrams.ga()),
      panel('Dry & Propellant Mass Stations', table([
        { label: 'Group', key: 'name' },
        { label: 'Mass (kg)', key: 'm', num: true, render: r => V.fmt(r.m, 2) },
        { label: 'Station z (m)', key: 'z', num: true, render: r => V.fmt(r.z, 3) }
      ], d.massItems.map(([name, m, z]) => ({ name, m, z })).concat([{ name: 'Propellant (full)', m: d.mProp, z: d.zPropFull }])))
    ));

    const servoMax = V.Gimbal.toServoDeg(c.tvc.rangeDeg, c.tvc.hornRadiusMm, c.tvc.leverArmMm);
    rootEl.appendChild(panel('TVC Pushrod Kinematics', [
      el('p', { class: 'text2', text: `Gimbal ±${c.tvc.rangeDeg}° maps through horn r_h = ${c.tvc.hornRadiusMm} mm and nozzle lever l_n = ${c.tvc.leverArmMm} mm to ±${V.fmt(servoMax, 1)}° servo travel, max gimbal rate ${V.fmt(d.gimbalRateMaxDeg, 0)}°/s, and ${V.fmt(d.tvcTorqueMax, 2)} N·m peak torque (${V.fmt(d.angAccMax, 1)} rad/s²).` })
    ]));
  };
})(typeof window !== 'undefined' ? window : globalThis);
