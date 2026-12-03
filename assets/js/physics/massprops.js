/* =====================================================================
 * massprops.js — mass, centre of gravity and inertia as functions of the
 * propellant remaining. Everything is derived from the editable design
 * defaults (core/config.js → V.derive) so a change on the Parameters page
 * flows into the simulator immediately.
 *
 *   z is measured from the foot plane (same reference as the drawings)
 *   the body origin of the 6-DOF model is the gimbal pivot (z = geometry.pivotZ)
 *
 * Inertia estimates (labelled ESTIMATES in the UI):
 *   J  (pitch/yaw) = Σ mᵢ(zᵢ − z_cg)² × 1.15   (+15 % for the legs and off-axis masses)
 *   Izz (roll)     = Σ mᵢ·rᵢ² + thin-cylinder self terms
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};

  /**
   * @param c      design config
   * @param mProp  propellant remaining [kg]
   */
  V.massProps = function (c, mProp) {
    const d = V.derive(c), g = c.geometry, p = c.propellant;
    const rem = Math.max(0, Math.min(d.mProp, mProp));
    const frac = d.mProp > 0 ? rem / d.mProp : 0;
    // both tanks drain at the same fraction (constant mixture ratio)
    const zOx = d.tankLiquidZ(d.vLox * frac), zFuel = d.tankLiquidZ(d.vFuel * frac);
    const zProp = rem > 1e-9 ? (d.mLox * frac * zOx + d.mFuel * frac * zFuel) / rem : 0;
    let mz = 0;
    d.massItems.forEach(it => { mz += it[1] * it[2]; });
    const mass = d.mDry + rem;
    const zCg = (mz + rem * zProp) / mass;
    let J = 0;
    d.massItems.forEach(it => { J += it[1] * Math.pow(it[2] - zCg, 2); });
    J += rem * Math.pow(zProp - zCg, 2);
    J *= 1.15;
    // roll inertia: masses on the pod axes (radius rPodAxis) plus thin-cylinder self terms
    const rPod = d.rPodAxis, rTank = p.tankODmm / 2000;
    const onPod = d.mDryGroups.tanks + d.mDryGroups.avionics;
    const onAxis = d.mDryGroups.engine + d.mDryGroups.tvc + d.mDryGroups.plumbing + d.mDryGroups.structure;
    let Izz = onPod * rPod * rPod + onPod * 0.5 * rTank * rTank + rem * (rPod * rPod + 0.5 * rTank * rTank) + onAxis * 0.5 * Math.pow(d.bodyWidth / 4, 2);
    Izz = Math.max(0.01, Izz);
    return {
      mass, zCg, zCgBody: zCg - g.pivotZ, lever: zCg - g.pivotZ, J, Izz,
      mProp: rem, zProp, zOx, zFuel, frac,
      /** CG position in the body frame (origin = gimbal pivot) */
      cgBody: [0, 0, zCg - g.pivotZ]
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
