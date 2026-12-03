/* =====================================================================
 * data/fmea.js — Failure Modes and Effects Analysis
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.DATA = V.DATA || {};

  V.DATA.FMEA = [
    { id: 'F-01', sub: 'Propulsion', mode: 'Chamber pressure collapse / engine-out', cause: 'Flameout, blocked injector, valve closure', effect: 'Loss of thrust -> uncontrolled descent', detect: 'FS_CHAMBER_LOSS (Pc < 40% expected > 0.25 s)', action: 'Immediate ABORT, close mains, open vents', sev: 'Critical' },
    { id: 'F-02', sub: 'Propellant', mode: 'Tank pressure sag below regulator band', cause: 'N2 bottle depletion or regulator freeze', effect: 'Low chamber pressure / cavitation', detect: 'FS_LOW_PRESSURE (< 19 bar while burning)', action: 'Immediate ABORT, cut engine & vent', sev: 'Critical' },
    { id: 'F-03', sub: 'TVC', mode: 'Gimbal servo jam or linkage detach', cause: 'Servo stall, stripped gear, clevis failure', effect: 'Loss of pitch/yaw authority -> tip-over', detect: 'FS_GIMBAL (> 3° error for 0.10 s; needs real pot feedback)', action: 'Immediate ABORT; note firmware currently uses open-loop feedback', sev: 'Critical' },
    { id: 'F-04', sub: 'Avionics', mode: 'IMU SPI dropout or freeze', cause: 'Loose connector, vibration, brownout', effect: 'Attitude divergence', detect: 'FS_IMU_TIMEOUT (20 ms watchdog)', action: 'Immediate ABORT; fix main.cpp line 97 single-tick override', sev: 'Critical' },
    { id: 'F-05', sub: 'Control', mode: 'Excessive vehicle tilt or spin rate', cause: 'Gust beyond TVC margin, CG offset, roll torque', effect: 'Ground impact inverted', detect: 'FS_TILT (> 20°) / FS_RATE (> 90°/s) in ARMED..DESCENT', action: 'Immediate ABORT, safe tanks', sev: 'Critical' },
    { id: 'F-06', sub: 'Propulsion', mode: 'No ignition within timeout window', cause: 'Igniter misfire or LOX/fuel timing fault', effect: 'Unburned propellant accumulation', detect: 'FS_NO_IGNITION (1.2 s after IGNITION)', action: 'ABORT, close mains, vent tanks', sev: 'High' },
    { id: 'F-07', sub: 'Electrical', mode: 'Battery voltage sag under valve/servo peak', cause: 'Discharged 2S LiPo or high internal R', effect: 'MCU brownout / reboot in flight', detect: 'FS_VBAT (< 6.6 V)', action: 'Immediate ABORT; size harness & separate servo BEC', sev: 'High' },
    { id: 'F-08', sub: 'Propellant', mode: 'Propellant reserve exhausted during hover', cause: 'Excess hover duration or high wind drag', effect: 'Engine flameout before touchdown', detect: 'FS_PROP_LOW (< 5% reserve)', action: 'Soft failsafe: forces immediate DESCENT', sev: 'Medium' }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
