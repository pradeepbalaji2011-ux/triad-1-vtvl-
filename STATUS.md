# TRIAD-1 build guide, simulator and verification tool — work status

Static site (plain HTML/CSS/JS, Three.js and Chart.js vendored, no build step, runs from `file://`).
This folder is a **work in progress**: the control, estimation and physics core is complete and
tested; the pages that present it are not written yet.

## What is complete and tested

| Module | File | Verified by |
| --- | --- | --- |
| Editable design defaults + `V.derive()` | `assets/js/core/config.js` | `scripts/sizing.py`, node tests |
| Pub/sub store | `assets/js/core/store.js` | loaded by the tests |
| Control port (state machine, cascaded PID, failsafes) | `assets/js/control/controller.js` | matches the C++ firmware step for step |
| State estimator (quaternion complementary filter, 2-state altitude KF) | `assets/js/control/estimator.js` | C++ host test, closed-loop flights |
| Gimbal kinematics + actuator model | `assets/js/control/gimbal.js` | torque sign checked analytically |
| Atmosphere + wind model | `assets/js/physics/atmosphere.js` | ISA values, gust shape |
| Mass / CG / inertia vs propellant | `assets/js/physics/massprops.js` | CG shift checked |
| 6-DOF plant with ground contact | `assets/js/physics/dynamics6dof.js` | pad rest, drop tests, flights |
| Flight runner + scenarios | `assets/js/sim/simulation.js` | `scripts/flight_test.js` |
| Firmware reference implementation (C++) | `assets/firmware/*` | compiles with g++ on the host; **not** compiled for the Teensy/STM32 |

### Run the tests

All commands are run from this folder (`vtvl-triad-guide/`). Last update: 2026-12-03.

```bash
node tools/plant_check.js                  # physics sanity: pad rest, ISA, wind, drop tests
node tools/flight_test.js                  # all scenarios, closed loop
node tools/flight_test.js nominal          # one scenario (nominal, gust, engineout, hard, overshoot, gimbaljam)
node tools/host_test.js out.csv 8000 1.0   # JS port on a simple attitude plant, 1 deg/s injected gyro bias
python3 tools/sizing.py                    # default design values and their derived numbers

# C++ firmware on the same plant and the same injected bias (must give the same numbers):
g++ -O2 -std=c++17 -Wall -Iassets/firmware tools/host_test.cpp assets/firmware/controller.cpp \
    assets/firmware/estimator.cpp assets/firmware/failsafe.cpp -o /tmp/host_test && /tmp/host_test 1.0 8000
```

Rebuild the C++ test before every run: a failed compile leaves the old executable in place, and
running it then reports a result for code that is no longer on disk.

### Latest results (this folder, 2026-12-03)

| Test | Result |
| --- | --- |
| `plant_check.js` | pad rest: 0.13 mm drift in 5 s, leg loads 64.5 / 64.1 / 64.5 N, sum = weight 193.2 N; ISA 0 m and 5000 m correct; drop from 0.5 m: 1979 N, no leg yields; drop from 3 m: 4378 N, all three legs yield |
| `flight_test.js nominal` | final SAFE, flags 0, landed, max altitude 5.00 m, hover RMS 0.02 m, max tilt 0.51°, max gimbal 6.00°, touchdown 0.48 m/s, peak leg load 1070 N, 17.0 m drift (no position source), 2.14 kg propellant |
| `host_test.js` (JS) | final tilt 0.005°, estimated gyro bias 1.000°/s for 1.0°/s injected |
| `host_test` (C++) | final tilt 0.000°, estimated gyro bias 1.000°/s for 1.0°/s injected and 0.000°/s for none |

### Nominal result with the default design values (editable, not measured)

Pad hold 6 s → arm → ignition → climb → 5.00 m hover (RMS 0.02 m) → descent → touchdown at
0.48 m/s, peak leg load 1070 N (allowable 2500 N), final state SAFE with no failsafe flags.
Maximum tilt 0.51°, maximum gimbal 6.0°. Propellant used ≈ 2.1 kg of 6.1 kg.

## Problems the closed-loop simulation found (all fixed in the C++ and the JS)

1. **Gyro-bias learning sign** was inverted — the attitude loop diverged slowly.
2. **Accelerometer "up" during thrust** — a thrust-vectoring vehicle's accelerometer reads the
   thrust reaction, not gravity, so the raw gravity correction hid real tilt. The estimator now
   subtracts the thrust (from chamber pressure) and flies on the gyro.
3. **Static gyro calibration** — the bias is now averaged directly while the vehicle is static
   with the engine off (the pre-flight calibration), instead of being inferred noisily.
4. **"Low tank pressure" / "rate limit" aborts during LANDING** — the feed is vented and the
   engine is cut on purpose in that state; pressure checks apply to BURN/HOVER/DESCENT and
   attitude aborts to ARMED…DESCENT.
5. **Ground-contact friction** — velocity-projection friction produced a false −0.06°/s body
   rate and 0.5 mm/s creep on the pad; replaced by anchor-point friction (static hold).

## Known open issues

- **Wind-gust scenario with position hold** ends in a "gimbal not following" abort: the position
  controller commands up to 10° of lean while the gimbal range is 6°. Needs a gain/limit review
  (limit the lean command to the gimbal range minus margin) before it is presented as a PASS case.
  Without position hold the gust scenario (5 m/s wind, 9 m/s gust, peak 15.4 m/s) completes:
  final SAFE, no flags, touchdown 0.53 m/s, peak leg load 890 N, 22.9 m drift.
- **Hard-landing scenario** parameters give a 1.5–2.5 m/s touchdown (warning) but not yet a
  leg-yield case; the "mis-set touchdown threshold" preset still needs tuning.
- Without position hold the vehicle drifts ~17 m downwind in a 2 m/s wind over a 25 s flight
  (physically expected without a position source; the baseline BOM has no GPS).
- Firmware `sensors.cpp` library API names were not checked against the actual vendor libraries.
- The firmware has only been compiled on the host, never flashed or run on hardware.

## Not yet written

Pages and their modules: overview, BOM, mechanical, propulsion, electrical, avionics, firmware
viewer, ground station/HIL, design and analysis, 3D simulation (Three.js scene, HUD), verification
panel and rules, testing and safety, resources; the UI helpers (widgets, syntax highlighting,
charts, router), the SVG diagrams, the data files (BOM, FMEA, checklists, glossary), the Python
ground-station script, `README.md` with setup instructions, the CSV exports, the single-file
bundle tool, and the browser verification pass. `index.html` currently lists only the foundation
scripts and shows no pages.
