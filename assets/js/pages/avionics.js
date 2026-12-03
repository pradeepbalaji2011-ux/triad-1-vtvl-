/* =====================================================================
 * pages/avionics.js — Sensors, wiring diagram & Teensy 4.1 pin map
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  V.pages = V.pages || {};

  V.pages.avionics = function (rootEl) {
    const { pageHead, panel, table, callout } = V.ui;

    rootEl.appendChild(pageHead('Avionics & Pin Map', 'Teensy 4.1 Sensors & Harness', 'Sensor sample rates, Teensy 4.1 pin assignments from assets/firmware/config.h, and 111-byte CRC16 telemetry layout.'));

    rootEl.appendChild(callout('warn', '<strong>Pin 14 conflict in config.h:</strong> Both <code>Pins::GPS_TX</code> (line 22) and <code>Pins::ADC_VBAT</code> (line 34) are mapped to Teensy pin <code>14</code>. Reassign <code>GPS_TX</code>/<code>GPS_RX</code> before enabling GPS.'));

    rootEl.appendChild(panel('Interactive Avionics Wiring', V.diagrams.wiring()));

    rootEl.appendChild(panel('Teensy 4.1 Pin Map (from config.h)', table([
      { label: 'Signal', key: 'sig' },
      { label: 'Pin(s)', key: 'pin' },
      { label: 'Bus / Rate', key: 'bus' },
      { label: 'Notes', key: 'note' }
    ], [
      { sig: 'ICM-42688-P IMU', pin: 'CS 10, INT1 9, SPI0 (11/12/13)', bus: 'SPI0 @ 1 kHz', note: '±8 g / ±2000 dps' },
      { sig: 'BMP390 Baro', pin: 'SDA0 18, SCL0 19', bus: 'I2C0 (0x76) @ 50 Hz', note: 'Altitude fallback' },
      { sig: 'TFmini-S Rangefinder', pin: 'RX2 7, TX2 8', bus: 'UART2 @ 100 Hz', note: '9-byte 0x59 0x59 frame' },
      { sig: 'RFD900x Telemetry', pin: 'RX1 0, TX1 1', bus: 'UART1 @ 50 Hz', note: '111-byte binary + ASCII cmd' },
      { sig: 'TVC Servos (Pitch/Yaw)', pin: 'PWM 2, 3', bus: '50+ Hz PWM', note: 'DS3218 digital servos' },
      { sig: 'Valves & Igniter', pin: '28, 29, 30, 31, 32, 33', bus: 'GPIO Out', note: 'LOX/Fuel/Press/Vents/Igniter' },
      { sig: 'Arm Plug & Buzzer', pin: 'ARM 34 (LOW=armed), BUZZ 6', bus: 'GPIO', note: 'Hardware abort on open' },
      { sig: 'Pressures & Vbat', pin: 'A0(14), A1(15), A2(16), A3(17)', bus: '13-bit ADC', note: 'Pin 14 overlaps GPS_TX' }
    ])));
  };
})(typeof window !== 'undefined' ? window : globalThis);
