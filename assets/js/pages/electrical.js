/* =====================================================================
 * pages/electrical.js — Power budget, battery sizing & RF link budget
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.electrical = function (rootEl) {
    const { pageHead, panel, kpiStrip, table } = V.ui;
    const c = V.store.config(), d = V.store.derive(), e = c.electrical, L = e.loads, m = c.mission;

    const i5Avg = L.fc + L.sensors + L.radioRx * 0.8 + L.radioTx * 0.2 + L.gps + L.servoCount * L.servoEachAvg;
    const iBattAvg = (i5Avg * 5) / (e.cellsS * 3.7 * 0.9) + (L.valveCount * L.valveEach * L.valveMoveS + L.igniter * L.igniterS) / (e.missionMinutes * 60);
    const missionMah = iBattAvg * (e.missionMinutes / 60) * 1000;
    const needMah = missionMah / (1 - e.reserveFrac);

    rootEl.appendChild(pageHead('Electrical & RF Link', 'Power Distribution & 915 MHz Telemetry', '2S LiPo load budget, brownout cutoff, and Friis link margin calculation.'));

    rootEl.appendChild(kpiStrip([
      { label: 'Battery Pack', value: e.battery },
      { label: 'Avg Battery Draw', value: V.fmt(iBattAvg, 2), unit: 'A' },
      { label: 'Required w/ Reserve', value: V.fmt(needMah, 0), unit: 'mAh', tone: e.capacitymAh >= needMah ? 'ok' : 'warn' },
      { label: 'Abort Cutoff', value: V.fmt(e.minVoltageV, 1), unit: 'V' },
      { label: 'FSPL @ ' + m.maxRangeKm + ' km', value: V.fmt(d.fspl, 1), unit: 'dB' },
      { label: 'Link Margin', value: V.fmt(d.linkMarginDb, 1), unit: 'dB', tone: d.linkMarginDb >= m.requiredMarginDb ? 'ok' : 'warn' }
    ]));

    rootEl.appendChild(panel('Load Breakdown', table([
      { label: 'Load', key: 'name' },
      { label: 'Current (A)', key: 'amps', num: true },
      { label: 'Rail / Duty', key: 'note' }
    ], [
      { name: 'Teensy 4.1 FC', amps: V.fmt(L.fc, 2), note: '5 V continuous' },
      { name: 'IMU + Baro + TFmini-S', amps: V.fmt(L.sensors, 2), note: '5 V / 3.3 V continuous' },
      { name: 'RFD900x Radio (RX / TX peak)', amps: `${V.fmt(L.radioRx, 2)} / ${V.fmt(L.radioTx, 2)}`, note: '80% RX / 20% TX duty' },
      { name: 'TVC Servos (×2 avg / peak)', amps: `${V.fmt(L.servoCount * L.servoEachAvg, 2)} / ${V.fmt(L.servoCount * L.servoEachPeak, 1)}`, note: `${e.servoRailV} V servo BEC` },
      { name: 'Solenoid / Ball Valves (×3)', amps: V.fmt(L.valveCount * L.valveEach, 1), note: `Transient (${L.valveMoveS} s move)` },
      { name: 'Torch Igniter', amps: V.fmt(L.igniter, 1), note: `Ignition window (${L.igniterS} s)` }
    ])));
  };
})(typeof window !== 'undefined' ? window : globalThis);
