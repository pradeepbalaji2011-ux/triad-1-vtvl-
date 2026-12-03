/* =====================================================================
 * atmosphere.js — ISA atmosphere (troposphere + a crude isothermal layer)
 * and the wind model used by the 6-DOF simulation:
 *
 *   wind(t) = steady wind  +  "1 − cos" gust  +  first-order Gauss-Markov turbulence
 *
 * All values are SI. The troposphere formulas are the standard ISA:
 *   T = T0 − L·h ,  p = p0·(T/T0)^(g/(L·R)) ,  ρ = p/(R·T)
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const { clamp } = V;

  const T0 = 288.15, P0 = 101325, L = 0.0065, R = 287.05287, GAMMA = 1.4;

  /** ISA properties at height h (m above sea level). */
  V.isa = function (h) {
    h = Math.max(-500, h);
    let T, p;
    if (h <= 11000) {
      T = T0 - L * h;
      p = P0 * Math.pow(T / T0, V.G0 / (L * R));
    } else {                               // lower stratosphere: isothermal at 216.65 K
      T = 216.65;
      const p11 = P0 * Math.pow(216.65 / T0, V.G0 / (L * R));
      p = p11 * Math.exp(-V.G0 * (h - 11000) / (R * T));
    }
    return { T, p, rho: p / (R * T), a: Math.sqrt(GAMMA * R * T) };
  };

  /** Standard Gauss-Markov noise generator (seedable so scenarios repeat). */
  V.createNoise = function (seed = 1) {
    let s = (seed * 9301 + 49297) % 233280;
    const rand = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const gauss = () => { let u = 0, v = 0; while (u === 0) u = rand(); while (v === 0) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return { rand, gauss };
  };

  /**
   * Wind field factory.
   * opts: { windMps, gustMps, gustAtS, gustDurationS, turbulence, directionDeg (from which the wind blows), seed }
   * Returns { at(t, dt, state) -> [wx, wy, 0], speed(t) } — the gust is a smooth "1 − cos²" bump.
   */
  V.createWind = function (opts = {}) {
    const o = Object.assign({ windMps: 0, gustMps: 0, gustAtS: 8, gustDurationS: 3, turbulence: 0.3, directionDeg: 270, seed: 7 }, opts);
    const dir = (o.directionDeg + 180) * Math.PI / 180;      // meteorological "from" -> vector pointing "to"
    const ux = Math.cos(dir), uy = Math.sin(dir);
    const noise = V.createNoise(o.seed);
    let turb = 0, lastT = -1;
    const gust = (t) => {
      const x = (t - o.gustAtS) / o.gustDurationS;
      if (x <= 0 || x >= 1) return 0;
      return o.gustMps * 0.5 * (1 - Math.cos(2 * Math.PI * x));
    };
    return {
      opts: o,
      /** deterministic part (used by the verification panel) */
      speed(t) { return o.windMps + gust(t); },
      /** call once per physics step; dt advances the turbulence state */
      at(t, dt) {
        if (t < lastT) turb = 0;                                   // simulation reset
        if (t !== lastT && dt > 0) {
          const tau = 2.0, sigma = o.turbulence * Math.max(o.windMps, 0.5);
          turb += -turb / tau * dt + sigma * Math.sqrt(2 * dt / tau) * noise.gauss();
          lastT = t;
        }
        const s = o.windMps + gust(t) + turb;
        return [ux * s, uy * s, 0];
      }
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
