#!/usr/bin/env python3
"""
Sizing script for the TRIAD-1 compact VTVL hopper (educational reference design).

Prints a consistent set of default parameters. The printed values are copied into
assets/js/core/config.js as EDITABLE DEFAULTS. Nothing here is a measurement of
the reference vehicle in the builder's videos; it is a self-consistent first guess.
"""
import math

G0 = 9.80665
PA = 101325.0

# ---------------------------------------------------------------- engine
T = 320.0            # N nominal thrust
PC = 15e5            # Pa chamber pressure
EPS = 3.0            # area ratio
GAMMA = 1.22
CSTAR = 1680.0       # m/s theoretical characteristic velocity (LOX / ethanol)
ETA_CSTAR = 0.95     # combustion efficiency
OF = 1.35
RHO_LOX, RHO_ETOH = 1141.0, 789.0   # kg/m3


def mach_from_area_ratio(er, g):
    # solve Ae/At = (1/M) * ((2/(g+1)) * (1 + (g-1)/2 * M^2))^((g+1)/(2(g-1))) supersonic
    lo, hi = 1.0001, 50.0
    for _ in range(200):
        m = 0.5 * (lo + hi)
        f = (1.0 / m) * ((2.0 / (g + 1)) * (1 + (g - 1) / 2 * m * m)) ** ((g + 1) / (2 * (g - 1)))
        if f > er:
            hi = m
        else:
            lo = m
    return 0.5 * (lo + hi)


me = mach_from_area_ratio(EPS, GAMMA)
pe = PC * (1 + (GAMMA - 1) / 2 * me * me) ** (-GAMMA / (GAMMA - 1))
cf_mom = math.sqrt(2 * GAMMA ** 2 / (GAMMA - 1) * (2 / (GAMMA + 1)) ** ((GAMMA + 1) / (GAMMA - 1)) * (1 - (pe / PC) ** ((GAMMA - 1) / GAMMA)))
cf = cf_mom + EPS * (pe - PA) / PC
cstar_eff = CSTAR * ETA_CSTAR
isp = cstar_eff * cf / G0
mdot = T / (isp * G0)
at = mdot * cstar_eff / PC
dt = math.sqrt(4 * at / math.pi)
de = dt * math.sqrt(EPS)
print(f"Mach exit {me:.3f}  Pe {pe/1e5:.3f} bar  Cf {cf:.4f}  Isp(SL) {isp:.1f} s  mdot {mdot:.4f} kg/s")
print(f"At {at*1e6:.1f} mm2  Dt {dt*1000:.2f} mm  De {de*1000:.2f} mm")
dc = 3.0 * dt
lstar = 1.2
vc = lstar * at
ac = math.pi * dc * dc / 4
# converging section approximated as frustum from dc to dt over length 0.3*dc
l_conv = 0.35 * dc
v_conv = math.pi * l_conv / 12 * (dc * dc + dc * dt + dt * dt)
lc = (vc - v_conv) / ac
nozzle_conical = (de - dt) / (2 * math.tan(math.radians(15)))
ln = 0.8 * nozzle_conical
print(f"Chamber Dc {dc*1000:.1f} mm  Vc {vc*1e6:.0f} cm3  Lc(cyl) {lc*1000:.0f} mm  L* {lstar} m  nozzle L(bell 80%) {ln*1000:.0f} mm")

# ---------------------------------------------------------------- propellant
m_etoh = 6.1 / (1 + OF)
m_lox = 6.1 - m_etoh
v_lox = m_lox / RHO_LOX
v_etoh = m_etoh / RHO_ETOH
print(f"Prop: LOX {m_lox:.3f} kg ({v_lox*1e3:.3f} L)  EtOH {m_etoh:.3f} kg ({v_etoh*1e3:.3f} L)  O/F {m_lox/m_etoh:.3f}")
burn_full = 6.1 / mdot
print(f"Full-thrust burn time {burn_full:.1f} s")

# tank geometry: 110 mm OD, 2 mm wall, 2:1 elliptical domes
D, t = 0.110, 0.002
ri = D / 2 - t
v_dome = 2.0 / 3.0 * math.pi * ri ** 3
tank_V = 4.2e-3  # internal volume per tank (L)
cyl_len = (tank_V - 2 * v_dome) / (math.pi * ri * ri)
print(f"Dome vol {v_dome*1e3:.3f} L each; cylinder length for {tank_V*1e3} L: {cyl_len*1000:.0f} mm; tank length {(cyl_len + 2*ri/2 + 2*t)*1000:.0f} mm")
ull_lox = 1 - v_lox / tank_V
ull_etoh = 1 - v_etoh / tank_V
print(f"Ullage LOX {ull_lox*100:.0f}%  EtOH {ull_etoh*100:.0f}%")
# tank mass (Al 6061, 2 mm wall)
area = math.pi * D * cyl_len + 2 * math.pi * ri * ri * 1.1
m_tank = area * t * 2700 + 0.35
print(f"Tank shell mass {m_tank:.2f} kg each")

# pressurant (isothermal, regulated blowdown-free: bottle feeds regulator)
P_OP = 20e5
P_MEOP = 22e5
v_prop_total = v_lox + v_etoh
n2_needed = (2 * tank_V * P_MEOP + v_prop_total * P_MEOP) / 1e5 * 1000  # bar*L (ullage + displaced volume)
bottle_L = 1.5
p_bottle = 300.0
usable = bottle_L * (p_bottle - 25)
print(f"N2 needed {n2_needed:.0f} bar.L; usable from {bottle_L} L @ {p_bottle} bar = {usable:.0f} bar.L; margin {usable/n2_needed:.2f}")

# tank hoop stress
sig_y_welded = 165e6
sig_hoop = P_MEOP * ri / t
sig_u = 310e6
p_burst = sig_u * t / ri
print(f"Tank hoop @MEOP {sig_hoop/1e6:.1f} MPa; SF yield {sig_y_welded/sig_hoop:.2f}; burst {p_burst/1e5:.0f} bar; SF burst {p_burst/P_MEOP:.2f}")

# chamber wall
tw_c = 2.0e-3
sig_y_cu = 70e6   # annealed C11000 copper (soft); hot strength lower
sig_hoop_c = PC * (dc / 2) / tw_c
print(f"Chamber hoop {sig_hoop_c/1e6:.1f} MPa; SF vs annealed Cu yield {sig_y_cu/sig_hoop_c:.1f}")

# ---------------------------------------------------------------- masses
dry = {"structure": 3.2, "tanks": 2 * m_tank + 1.6 + 0.3, "engine": 2.4, "plumbing": 1.8, "avionics": 1.4, "tvc": 0.5}
m_dry = sum(dry.values())
m0 = m_dry + 6.1
print("Dry mass breakdown", {k: round(v, 2) for k, v in dry.items()}, "total", round(m_dry, 2), "liftoff", round(m0, 2))
print(f"T/W liftoff {T/(m0*G0):.2f}; burnout {T/(m_dry*G0):.2f}; hover throttle liftoff {m0*G0/T:.3f}; burnout {m_dry*G0/T:.3f}")
dv = isp * G0 * math.log(m0 / m_dry)
print(f"Delta-v (ideal, all propellant) {dv:.1f} m/s")

# ---------------------------------------------------------------- geometry (z from foot plane)
z_base_ring = 0.30
pod_bottom = z_base_ring + 0.01
pod_len = cyl_len + 2 * ri + 2 * t
pod_top = pod_bottom + pod_len
print(f"Pod: bottom {pod_bottom:.3f} top {pod_top:.3f} len {pod_len:.3f} m")
r_pod_axis = 0.110 / math.sqrt(3)
print(f"Pod axis radius {r_pod_axis*1000:.1f} mm; body width {2*(r_pod_axis+0.055)*1000:.0f} mm")
R_foot = 0.50
r_attach = r_pod_axis + 0.011
leg_run = R_foot - r_attach
leg_rise = z_base_ring
leg_len = math.hypot(leg_run, leg_rise)
splay = math.degrees(math.atan2(leg_run, leg_rise))
print(f"Leg length {leg_len:.3f} m, splay from vertical {splay:.1f} deg")

stations = {  # (mass, z)
    "engine+tvc+mount": (2.9, 0.20), "plumbing": (1.8, 0.35), "structure": (3.2, 0.40),
    "tanks": (2.4, (pod_bottom + pod_top) / 2), "pressurant bottle": (1.6, pod_top - 0.10),
    "avionics+battery": (1.4, pod_bottom + 0.12)}
mz = sum(m * z for m, z in stations.values())
z_cg_dry = mz / m_dry
tank_bottom = pod_bottom + ri / 2
z_prop_full = tank_bottom + (v_lox / tank_V) * (pod_len - 2 * ri / 2) / 2 + 0.02
z_cg_0 = (mz + 6.1 * z_prop_full) / m0
print(f"CG dry {z_cg_dry:.3f} m; CG liftoff {z_cg_0:.3f} m (prop at {z_prop_full:.3f}); prop CG at burnout n/a")
z_pivot = 0.215
print(f"Lever arm liftoff {z_cg_0 - z_pivot:.3f} m, burnout {z_cg_dry - z_pivot:.3f} m")
J = 0
for k, (m, z) in stations.items():
    J += m * (z - z_cg_0) ** 2
J += 6.1 * (z_prop_full - z_cg_0) ** 2
J *= 1.15
print(f"Pitch inertia approx {J:.3f} kg m2")
tip_edge = math.degrees(math.atan((R_foot / 2) / z_cg_0))
tip_vertex = math.degrees(math.atan(R_foot / z_cg_0))
print(f"Tip-over angle (about an edge, worst case) {tip_edge:.1f} deg; about two-foot line vs vertex {tip_vertex:.1f} deg")

# leg buckling
Do, Di = 0.022, 0.018
I = math.pi / 64 * (Do ** 4 - Di ** 4)
E = 120e9
K = 1.0
Pcr = math.pi ** 2 * E * I / (K * leg_len) ** 2
v_td, stroke = 1.0, 0.04
a = v_td ** 2 / (2 * stroke)
F_leg = m_dry * (G0 + a) / 3 / math.cos(math.radians(splay))
print(f"I leg {I*1e9:.3f} e-9 m4; Pcr {Pcr:.0f} N; leg load @1 m/s touchdown {F_leg:.0f} N; SF {Pcr/F_leg:.0f}")
F_allow = 2500.0
v_max = math.sqrt(2 * stroke * (3 * F_allow * math.cos(math.radians(splay)) / m_dry - G0))
print(f"Max touchdown velocity for {F_allow:.0f} N/leg and {stroke*1000:.0f} mm stroke: {v_max:.2f} m/s")

# gains
wn = 2 * math.pi * 1.2
kp = J * wn ** 2
kd = 2 * 0.8 * math.sqrt(kp * J)
print(f"Attitude gains: Kp {kp:.2f} N m/rad, Kd {kd:.2f} N m s/rad; gimbal for 5 deg error {math.degrees(kp*math.radians(5)/(T*(z_cg_0-z_pivot))):.2f} deg")
print(f"Max TVC torque at 6 deg: {T*(z_cg_0-z_pivot)*math.sin(math.radians(6)):.2f} N m -> ang acc {T*(z_cg_0-z_pivot)*math.sin(math.radians(6))/J:.1f} rad/s2")
# lateral gains
wnl = 0.5
kp_pos = wnl ** 2 / G0
kd_pos = 2 * 0.8 * wnl / G0
print(f"Lateral gains: Kp {math.degrees(kp_pos):.2f} deg/m, Kd {math.degrees(kd_pos):.2f} deg/(m/s)")
# altitude gains
kp_alt, kd_alt = 4.0, 4.0
print(f"Altitude gains: wn {math.sqrt(kp_alt):.1f} rad/s zeta {kd_alt/(2*math.sqrt(kp_alt)):.2f}")

# electrical
P = {"FC": (5, 0.15), "sensors": (5, 0.20), "radio rx": (5, 0.30), "GPS": (5, 0.05)}
avg_I5 = sum(i for v, i in P.values())
print(f"5 V rail avg {avg_I5:.2f} A; peaks: radio tx 1.2 A, servos 2x2.5 A @6V, valves 3x1 A @7.4 V moving 1.5 s, igniter 3 A 2 s")
mission_min = 20
# average over the mission: rx 80%, tx 20%
i5_avg = 0.15 + 0.20 + 0.30 * 0.8 + 1.2 * 0.2 + 0.05 + 2 * 0.4
e5 = i5_avg * 5
i_batt_avg = e5 / 7.4 / 0.9 + (3 * 1.0 * 1.5 + 3.0 * 2.0) / mission_min / 60
print(f"Avg battery current ~{i_batt_avg:.2f} A; for {mission_min} min = {i_batt_avg*mission_min/60*1000:.0f} mAh; with 40% reserve need {i_batt_avg*mission_min/60*1000/0.6:.0f} mAh")

# link budget
f_mhz, d_km = 915.0, 1.0
fspl = 20 * math.log10(d_km) + 20 * math.log10(f_mhz) + 32.44
prx = 20 + 2 + 3 - 2 - fspl
print(f"FSPL {fspl:.1f} dB; Prx {prx:.1f} dBm; margin vs -100 dBm {prx + 100:.1f} dB")

# wind
rho = 1.225
for v in (5, 8, 10):
    F = 0.5 * rho * v * v * 1.1 * 0.14
    print(f"Wind {v} m/s -> side force {F:.2f} N -> tilt to hold {math.degrees(math.atan(F/(m_dry*G0))):.2f} deg")
