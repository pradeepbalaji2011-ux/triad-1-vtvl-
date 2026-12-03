# TRIAD-1 Project Analysis Report

**Date:** 2026-12-03  
**Repository Layout:** Reorganized into `index.html`, `assets/`, and `tools/`

---

## 1. Executive Summary

**TRIAD-1** is an educational reference design, 6-DOF closed-loop flight simulator, and Teensy 4.1 C++ flight firmware suite for a small reusable LOX/ethanol VTVL hopper (19.72 kg liftoff mass, 320 N nominal thrust, ±6° dual-servo TVC gimbal, 3-pod / 3-leg landing frame).

The core propulsion sizing, 6-DOF rigid-body dynamics, quaternion complementary attitude/altitude Kalman estimator, cascaded PID flight controller, and failsafe state machine are implemented and cross-ported between C++ (`assets/firmware/`) and JavaScript (`assets/js/`). The static web UI pages (`scene3d.js`, `hud.js`, `pages/*`, `ui/*`, `diagrams/*`, `data/*`) and Python ground-station receiver referenced by `index.html` and `packets.h` are not yet implemented, consistent with `STATUS.md`.

---

## 2. Repository Structure

After organizing the flattened workspace into the structure expected by `index.html` and `tools/*.js`:

- `index.html`, `assets/css/style.css` — Static UI shell and styling
- `assets/vendor/` — Vendored `three.min.js` and `chart.umd.js`
- `assets/js/core/` — `format.js`, `config.js` (design defaults + `V.derive()`), `store.js`
- `assets/js/physics/` — `atmosphere.js` (ISA + wind/gust/turbulence), `massprops.js`, `dynamics6dof.js`
- `assets/js/control/` — `gimbal.js`, `estimator.js`, `controller.js`
- `assets/js/sim/` — `simulation.js` (400 Hz runner + 6 flight scenarios + HIL bench mode)
- `assets/firmware/` — Teensy 4.1 C++ firmware (`main.cpp`, `config.h`, `packets.h`, `controller.*`, `estimator.*`, `failsafe.*`, `actuators.*`, `sensors.*`, `logger.*`, `telemetry.*`)
- `tools/` — `sizing.py`, `plant_check.js`, `flight_test.js`, `host_test.js`, `host_test.cpp`
- `STATUS.md` — Project status & known open issues

---

## 3. Sizing & Verification Results

### 3.1 Vehicle Sizing (`python tools/sizing.py`)
- **Engine:** Mach exit `2.420`, Pe `0.952 bar`, Cf `1.3476`, Isp(SL) `219.3 s`, mdot `0.1488 kg/s`, throat `14.20 mm`, exit `24.59 mm`, full-thrust burn time `41.0 s`
- **Mass & Performance:** Dry mass `13.62 kg`, propellant `6.10 kg` (3.504 kg LOX / 2.596 kg ethanol, O/F 1.350), liftoff mass `19.72 kg`, liftoff T/W `1.65`, burnout T/W `2.40`, ideal Δv `795.9 m/s`
- **Geometry & Dynamics:** Liftoff CG `0.447 m`, liftoff lever arm `0.232 m`, pitch inertia `0.457 kg·m²`, max TVC torque at 6° `7.77 N·m` (`17.0 rad/s²`), worst-case tip-over angle `29.2°`
- **Power & Link:** Avg battery current `~1.27 A` (20 min mission `423 mAh`, `706 mAh` with 40% reserve), 915 MHz link margin `+31.3 dB` at `1.0 km`

### 3.2 Physics & Closed-Loop JS Test Suite
All Node verification scripts ran and exited with status `0` after restructuring:

| Check / Scenario | Expected | Outcome | Key Metrics |
| --- | --- | --- | --- |
| `node tools/plant_check.js` | Sanity | PASS | 5 s pad rest tilt `0.0005°`, leg loads `64.5/64.1/64.5 N` (sum `193.2 N`); 0.5 m drop `1979 N` (no yield); 3.0 m drop `4378 N` (all 3 yield) |
| `node tools/host_test.js` (8000 steps, 1.0°/s bias) | Converge | PASS | `state=8 (BENCH)`, `flags=0x0`, final tilt `0.005°`, estimated gyro bias `1.000°/s` |
| `flight_test.js` — `nominal` | PASS | `SAFE` (`0x0`) | `landed=true`, `maxAlt=5.00 m`, `hoverRms=0.020 m`, `maxTilt=0.51°`, `tdVz=-0.48 m/s`, `maxLegLoad=1070 N`, `drift=17.03 m`, `propUsed=2.14 kg` |
| `flight_test.js` — `gust` | PASS | `SAFE` (`0x0`) | `landed=true`, `maxAlt=4.99 m`, `hoverRms=0.024 m`, `maxTilt=1.40°`, `tdVz=-0.53 m/s`, `maxLegLoad=890 N`, `drift=22.87 m` (15.43 m/s peak wind) |
| `flight_test.js` — `engineout` | FAIL | `ABORT` (`0x10`) | `CHAMBER_LOSS` latched; `maxAlt=2.05 m`, crashed on impact (`tdVz=-4.99 m/s`, `maxLegLoad=3717 N`, 3 legs yielded) |
| `flight_test.js` — `hard` | WARN | `SAFE` (`0x0`) | `tdVz=-1.78 m/s`, `maxLegLoad=1271 N` (below 2500 N leg-yield limit) |
| `flight_test.js` — `overshoot` | WARN | `SAFE` (`0x0`) | `maxAlt=5.84 m`, `hoverRms=0.244 m`, `tdVz=-0.46 m/s` |
| `flight_test.js` — `gimbaljam` | FAIL | `ABORT` (`0x20`) | `GIMBAL` failsafe latched; `maxTilt=16.19°`, crashed (`tdVz=-3.69 m/s`, `maxLegLoad=3962 N`, 2 legs yielded) |

### 3.3 C++ Firmware (`tools/host_test.cpp`)
- Not compiled or executed in this environment (`g++` is not installed locally).

---

## 4. Code & Architecture Findings

### High Priority (Firmware / Control)
1. **Teensy compile error in `assets/firmware/sensors.cpp` (line 100):** References `Pins::ADC_P_CHAMBER`, while `assets/firmware/config.h` (line 37) defines `Pins::ADC_P_CHAM`.
2. **Pin conflict in `assets/firmware/config.h` (lines 22 & 34):** `Pins::GPS_TX` and `Pins::ADC_VBAT` are both mapped to Teensy pin `14`.
3. **IMU timeout bypassed in `assets/firmware/main.cpp` (line 97):** `Sensors::readHousekeeping()` computes `imu_ok` using the 20 ms `Limits::imu_timeout_ms` window, but `main.cpp` overwrites it with `snap.imu_ok = snap.imu_ok && newImu;`, causing any single loop step without a new IMU read to assert `FS_IMU_TIMEOUT`.
4. **Open-loop servo feedback in `assets/firmware/actuators.cpp` / `actuators.h`:** `Actuators::feedback()` returns the rate-limited command (`fb_pitch_`, `fb_yaw_`) rather than measured actuator feedback, so `FS_GIMBAL` cannot detect a real servo stall, jam, or disconnect on hardware.
5. **Lateral Kalman covariance collapse (`assets/firmware/estimator.cpp` lines 142–166, `assets/js/control/estimator.js` lines 109–127):** `propagateLateral()` integrates velocity and position without propagating `Pw_` / `Pn_` (`Pw` / `Pn`) or adding process noise, while `updateLateral()` shrinks covariance on every GPS update. If GPS is enabled, measurement gain will decay toward zero over time.

### Medium / Low Priority
6. **TFmini-S UART parser (`assets/firmware/sensors.cpp` lines 68–89):** Does not validate the 9th-byte frame checksum (`rxBuf_[8]`), and resync only resets `rxLen_` when `rxBuf_[0] != 0x59`.
7. **Parameter drift across files:** `att_i_limit` is `3.0°` in `config.h` (line 45) vs `6.0°` in `assets/js/control/controller.js` (line 31); `bottleL` is `2.0 L` in `assets/js/core/config.js` (line 47) vs `1.5 L` in `tools/sizing.py` (line 91).
8. **Missing web pages & ground station:** `index.html` references ~23 JS modules (`scene3d.js`, `hud.js`, `verification/*`, `diagrams/*`, `data/*`, `ui/*`, `pages/*`, `main.js`) and `packets.h` references `assets/python/ground_station.py`, which are not yet implemented.
