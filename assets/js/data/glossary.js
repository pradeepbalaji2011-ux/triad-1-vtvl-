/* =====================================================================
 * data/glossary.js — VTVL & propulsion engineering glossary
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.DATA = V.DATA || {};

  V.DATA.GLOSSARY = [
    { term: 'VTVL', def: 'Vertical Takeoff, Vertical Landing — rocket-powered vehicle taking off and landing upright on legs.' },
    { term: 'TVC', def: 'Thrust Vector Control — gimbaling the engine nozzle (±6° here) to generate pitch and yaw restoring torques.' },
    { term: 'Lever arm (L)', def: 'Distance from the gimbal pivot to the vehicle center of gravity (0.234 m at liftoff); TVC torque = T · L · sin(δ).' },
    { term: 'MEOP', def: 'Maximum Expected Operating Pressure (22 bar) used to size tank hoop stress and safety factors.' },
    { term: 'c* (c-star)', def: 'Characteristic velocity (1680 m/s theoretical, 95% efficiency), measuring propellant combustion energy independent of nozzle.' },
    { term: 'L*', def: 'Characteristic chamber length (Vc / At = 1.2 m), governing residence time for complete LOX/ethanol mixing and combustion.' },
    { term: 'Thrust de-biasing', def: 'Subtracting estimated T/m along the gimbaled thrust vector from accelerometer readings so lateral acceleration does not mask vehicle tilt.' },
    { term: 'HIL Bench', def: 'Hardware-in-the-Loop bench mode (ST_BENCH): runs the flight attitude controller with valves locked closed.' }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
