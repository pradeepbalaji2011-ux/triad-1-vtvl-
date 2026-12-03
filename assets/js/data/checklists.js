/* =====================================================================
 * data/checklists.js — Build, bench, hot-fire & flight checklists
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.DATA = V.DATA || {};

  V.DATA.CHECKLISTS = {
    bench: [
      'Verify Teensy 4.1 pin map (resolve GPS_TX / ADC_VBAT pin 14 conflict before connecting GPS).',
      'Fix ADC_P_CHAMBER -> ADC_P_CHAM in sensors.cpp and verify Teensyduino compilation.',
      'Enter BENCH mode (B): tilt vehicle ±10° and confirm TVC nozzle tilts toward the low side (correct restoring sign).',
      'Hold static for ≥ 5 s and confirm estimator gyroBias settles and isStatic = true.',
      'Confirm vent solenoids are OPEN when de-energized and CLOSE only when ARMED.'
    ],
    preflight: [
      'Confirm LOX-clean inspection (ASTM G93 / CGA 4.1 Level I) on all LOX wetted parts.',
      'Proof-test propellant tanks and verify relief valve cracking at 24 bar.',
      'Check 2S LiPo voltage ≥ 8.0 V and microSD card mounted (flight.csv header written).',
      'Verify telemetry link (50 Hz CRC16 packets) and rangefinder reading ~0.00 m foot clearance on pad.',
      'Clear blast radius, insert physical arming plug (ARM_SENSE LOW), wait ≥ 6 s static pad hold before Arm (A).'
    ],
    abort: [
      'Physical arming plug pull (ARM_SENSE HIGH) or uplink X forces immediate ABORT & disarm.',
      'Keep blast area clear until tank pressures read 1 bar (vented) on telemetry.',
      'Inspect SD log flight.csv and failsafe bitmask (Packet::FailsafeBits) before re-arming.'
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
