"""Holds the docs to the engine they describe.

    pip install "pyros-robotics[mujoco]"
    python docs/check/engine.py            compare; exits 1 on any difference
    python docs/check/engine.py --write    write docs/check/facts.json again

Two things are checked. Every number the pages print is a {{placeholder}} filled in from facts.json, and facts.json is
recomputed here with the published package. And every equation the pages state is solved below as it is written there, in
plain numpy, and has to give what the engine gives.
"""
from __future__ import annotations

import inspect
import json
import math
import sys
import tempfile
from dataclasses import replace
from pathlib import Path

import numpy as np
from lxml import etree

import pyros
from pyros.graph.models import JointType
from pyros.lsp.analyzers.robotics.actions import fitting_motors
from pyros.lsp.analyzers.robotics.engine import snapshot
from pyros.lsp.analyzers.robotics.physics import verdict
from pyros.lsp.core.config import Settings
from pyros.lsp.core.document import Document
from pyros.robotics import aerial, certify, dynamics, joint_actuators, kinematics, legged, mobile, motors, power, structural, trajectory, tree
from pyros.robotics.controllers import pid_seed_for_second_order
from pyros.robotics.kinematics import URDFChain
from pyros.sim.urdf_to_mjcf import convert_urdf_to_mjcf

HERE = Path(__file__).resolve().parent
ARM = HERE / "pick_arm.urdf"
FACTS = HERE / "facts.json"
G = 9.81
wrong: list[str] = []


def same(what: str, ours, theirs, tol: float = 1e-9) -> None:
    ours, theirs = np.asarray(ours, float), np.asarray(theirs, float)
    if not np.allclose(ours, theirs, rtol=tol, atol=tol):
        wrong.append(f"{what}: the docs' equation gives {ours}, the engine {theirs}")


def default(fn, name: str):
    return inspect.signature(fn).parameters[name].default


# ---------------------------------------------------------------- the equations, as the pages write them

def rot(rpy) -> np.ndarray:
    r, p, y = rpy
    cr, sr, cp, sp, cy, sy = math.cos(r), math.sin(r), math.cos(p), math.sin(p), math.cos(y), math.sin(y)
    Rx = np.array([[1, 0, 0], [0, cr, -sr], [0, sr, cr]])
    Ry = np.array([[cp, 0, sp], [0, 1, 0], [-sp, 0, cp]])
    Rz = np.array([[cy, -sy, 0], [sy, cy, 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


def skew(v) -> np.ndarray:
    return np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])


def rodrigues(z, q: float) -> np.ndarray:
    return np.eye(3) + math.sin(q) * skew(z) + (1 - math.cos(q)) * skew(z) @ skew(z)


def combined(m1, r1, I1, m2, r2, I2):
    """Two bodies as one: equation (9) of the Dynamics page."""
    m = m1 + m2
    rc = (m1 * r1 + m2 * r2) / m
    d1, d2 = r1 - rc, r2 - rc
    return m, rc, (I1 + I2 + m1 * (d1 @ d1 * np.eye(3) - np.outer(d1, d1)) + m2 * (d2 @ d2 * np.eye(3) - np.outer(d2, d2)))


class Arm:
    """The sample's arm, read from its XML and nothing else. What is fixed beside the way to `tip`, like the gripper's
    fingers, is carried by the link it is fixed to."""

    def __init__(self, path: Path, tip: str):
        root = etree.parse(str(path)).getroot()
        floats = lambda s: np.array([float(v) for v in s.split()])
        joints = root.findall("joint")
        into = {j.find("child").get("link"): j for j in joints}
        links = {l.get("name"): l for l in root.findall("link")}
        path_ = []
        while tip in into:
            path_.append(into[tip])
            tip = into[tip].find("parent").get("link")
        on_the_way = {j.get("name") for j in path_}

        def place(j):
            o = j.find("origin")
            return (np.eye(3), np.zeros(3)) if o is None else (rot(floats(o.get("rpy", "0 0 0"))), floats(o.get("xyz", "0 0 0")))

        def own(link):
            """(mass, centre of mass, inertia about it) of the link and all that is fixed beside the way, in the link's frame."""
            m, com, I = 0.0, np.zeros(3), np.zeros((3, 3))
            inertial = links[link].find("inertial")
            if inertial is not None:
                m = float(inertial.find("mass").get("value"))
                if inertial.find("origin") is not None:
                    com = floats(inertial.find("origin").get("xyz", "0 0 0"))
                t = inertial.find("inertia")
                g = lambda k: float(t.get(k, 0))
                I = np.array([[g("ixx"), g("ixy"), g("ixz")], [g("ixy"), g("iyy"), g("iyz")], [g("ixz"), g("iyz"), g("izz")]])
            for j in joints:
                if j.find("parent").get("link") != link or j.get("name") in on_the_way:
                    continue
                assert j.get("type") == "fixed"
                R, at = place(j)
                m2, com2, I2 = own(j.find("child").get("link"))
                if m2:
                    m, com, I = combined(m, com, I, m2, at + R @ com2, R @ I2 @ R.T)
            return m, com, I

        self.joints = []
        for j in reversed(path_):
            a, (R, at) = j.find("axis"), place(j)
            m, com, I = own(j.find("child").get("link"))
            axis = floats(a.get("xyz")) if a is not None else np.array([1.0, 0, 0])
            self.joints.append(dict(name=j.get("name"), type=j.get("type"), p=at, R=R, z=axis / np.linalg.norm(axis), m=m, com=com, I=I))
        self.moving = [i for i, j in enumerate(self.joints) if j["type"] != "fixed"]

    def frames(self, q):
        """(R, p) of each joint's child frame in the base, before the joint turns for the axis, after it for the link."""
        R, p, k, out = np.eye(3), np.zeros(3), 0, []
        for j in self.joints:
            p, R = p + R @ j["p"], R @ j["R"]
            turn = 0.0
            if j["type"] != "fixed":
                turn, k = q[k], k + 1
            R = R @ rodrigues(j["z"], turn)
            out.append((R, p, R @ j["z"]))
        return out

    def rnea(self, q, qd, qdd, payload=None):
        """The recursion of the Dynamics page. payload = (kg, joint index it is fixed to, point in that link)."""
        n, k = len(self.joints), 0
        w, al, a = np.zeros(3), np.zeros(3), np.array([0, 0, G])
        state = []
        for j in self.joints:
            t = v = c = 0.0
            if j["type"] != "fixed":
                t, v, c, k = q[k], qd[k], qdd[k], k + 1
            R = j["R"] @ rodrigues(j["z"], t)
            z = j["z"]
            a = R.T @ (a + np.cross(al, j["p"]) + np.cross(w, np.cross(w, j["p"])))
            al = R.T @ al + c * z + v * np.cross(R.T @ w, z)
            w = R.T @ w + v * z
            state.append((R, w, al, a))
        f, nn, tau = np.zeros(3), np.zeros(3), []
        for i in range(n - 1, -1, -1):
            j, (R, w, al, a) = self.joints[i], state[i]
            m, r, I = j["m"], j["com"], j["I"]
            if payload and payload[1] == i:
                m, r, I = combined(m, r, I, payload[0], payload[2], np.zeros((3, 3)))
            F = m * (a + np.cross(al, r) + np.cross(w, np.cross(w, r)))
            N = I @ al + np.cross(w, I @ w)
            if i < n - 1:
                Rc, pc = state[i + 1][0], self.joints[i + 1]["p"]
                fc = Rc @ f
                nn = N + Rc @ nn + np.cross(r, F) + np.cross(pc, fc)
                f = fc + F
            else:
                f, nn = F, N + np.cross(r, F)
            if j["type"] != "fixed":
                tau.append(nn @ j["z"])
        return np.array(tau[::-1])


def equations() -> None:
    chain = URDFChain.from_urdf(ARM)
    arm = Arm(ARM, chain.links[-1].name)
    n = chain.n_actuated
    rng = np.random.default_rng(7)
    lo, hi = zip(*chain.joint_limits)

    for _ in range(12):
        q, qd, qdd = rng.uniform(lo, hi), rng.normal(size=n), rng.normal(size=n)
        poses = kinematics.fk_chain(chain, q)
        fr = arm.frames(q)
        same("forward kinematics", fr[-1][1], poses[-1].position)
        # the geometric Jacobian: v = z × (p_e − p_i), ω = z
        J = np.array([np.r_[np.cross(fr[i][2], fr[-1][1] - fr[i][1]), fr[i][2]] for i in arm.moving]).T
        same("the Jacobian", J, kinematics.geometric_jacobian(chain, q))
        s = np.linalg.svd(J, compute_uv=False)
        same("manipulability", np.prod(s), kinematics.manipulability_yoshikawa(J))
        same("manipulability as a determinant", math.sqrt(max(np.linalg.det(J @ J.T), 0)), np.prod(s), 1e-6)
        same("condition number", s[0] / s[-1], kinematics.condition_number(J))
        # Newton–Euler, and what the terms of M q̈ + C q̇ + g are
        tau = arm.rnea(q, qd, qdd)
        same("inverse dynamics", tau, dynamics.inverse_dynamics(chain, q, qd, qdd))
        g = arm.rnea(q, 0 * q, 0 * q)
        same("gravity torque", g, dynamics.inverse_dynamics(chain, q, 0 * q, 0 * q))
        M = np.array([arm.rnea(q, 0 * q, e) - g for e in np.eye(n)]).T
        same("the mass matrix", M, dynamics.mass_matrix(chain, q), 1e-7)
        same("holding and inertia are linear", 2 * g - arm.rnea(q, 0 * q, qdd), arm.rnea(q, 0 * q, -qdd))

    # the payload, the worst poses the engine names, and that no pose drawn at random asks for more
    st = Settings()
    for kg in (0.0, 2.0):
        s = snapshot(ARM, replace(st, payload_kg=kg))
        names, tool = s.tree.names, s.tree.tool
        whole = URDFChain.from_urdf(ARM)
        held = Arm(ARM, tool.link)
        carried, at = len(held.joints) - 1, np.asarray(tool.position)
        assert names == whole.actuated_joint_names
        pay = (kg, carried, at) if kg else None

        def moves(q):
            """The joint accelerations of equations (1) and (2) for +x, +y and +z."""
            fr = held.frames(q)
            point = fr[carried][1] + fr[carried][0] @ at
            J = np.array([np.cross(fr[i][2], point - fr[i][1]) for i in held.moving]).T
            for d in np.eye(3):
                qdd = J.T @ np.linalg.solve(J @ J.T + tree.DAMPING ** 2 * np.eye(3), st.tool_accel * d)
                fastest = 0.0
                for k in held.moving:       # the origin of joint k, moved by the joints before it
                    speed_up = sum((c * np.cross(fr[i][2], fr[k][1] - fr[i][1]) for i, c in zip(held.moving, qdd) if i < k), np.zeros(3))
                    fastest = max(fastest, float(np.linalg.norm(speed_up)))
                yield qdd * st.tool_accel / max(st.tool_accel, fastest)

        peaks = s.tree.peaks(payload_kg=kg, tool_accel=st.tool_accel, n_samples=st.physics_samples)
        for k, (peak, load) in enumerate(zip(peaks, s.loads)):
            q, qdd = np.array([peak.pose[n] for n in names]), np.array([peak.accel[n] for n in names])
            nearest = min((sign * m for m in moves(q) for sign in (1, -1)), key=lambda m: np.linalg.norm(m - qdd))
            same(f"the acceleration at {peak.joint}'s worst pose, {kg:g} kg", nearest, qdd, 1e-7)
            same(f"moving torque of {peak.joint}, {kg:g} kg", max(abs(held.rnea(q, 0 * q, qdd, pay)[k]), load.gravity_only), load.dynamic_peak, 1e-7)
        rng = np.random.default_rng(1)
        hold, move = np.array([l.gravity_only for l in s.loads]), np.array([l.dynamic_peak for l in s.loads])
        most = np.zeros(len(names))
        for _ in range(1500):
            q = rng.uniform(lo, hi)
            g = held.rnea(q, 0 * q, 0 * q, pay)
            most = np.maximum(most, abs(g))
            if (abs(g) > hold * (1 + 1e-7) + 1e-9).any():
                wrong.append(f"holding, {kg:g} kg: {g} at {q} is more than the engine's worst, {hold}")
            for qdd in moves(q):
                t = held.rnea(q, 0 * q, qdd, pay)
                if (np.maximum(abs(t), abs(2 * g - t)) > move * 1.005 + 1e-9).any():
                    wrong.append(f"moving, {kg:g} kg: {t} at {q} is more than the engine's worst, {move}")
        if (most < 0.5 * hold).any():
            wrong.append(f"holding, {kg:g} kg: nothing drawn at random comes near the engine's worst: {most} of {hold}")

    # one step of the inverse kinematics, from the same start
    target = kinematics.fk_chain(chain, [0.3, 0.4, 0.5, 0.2, 0.3, 0.1])[-1].position
    q = np.array([0.1, 0.5, 0.4, 0.1, 0.2, 0.0])
    fr = arm.frames(q)
    Jv = np.array([np.cross(fr[i][2], fr[-1][1] - fr[i][1]) for i in arm.moving]).T
    dq = Jv.T @ np.linalg.solve(Jv @ Jv.T + 0.05 ** 2 * np.eye(3), target - fr[-1][1])
    dq *= min(1, 0.2 / max(abs(dq)))
    same("an inverse-kinematics step", q + dq, kinematics.inverse_kinematics(chain, target, q_init=q, max_iters=1).q)

    # motors: the gearbox, the three checks, the winding
    cat, boxes = motors.load_catalog()
    m = next(x for x in cat if x.id == "tmotor-u8-ii")
    box = next(b for b in boxes if b.id == "planetary")
    req = motors.SizingRequirement(tau_peak=5, tau_rms=2, omega_max=motors.rpm_to_rad_s(30))
    c, _ = motors._evaluate(m, box, 25, req)
    eta, N = 0.9 ** 1, 25
    tp, tr, om = 5 / (eta * N), 2 / (eta * N), req.omega_max * N
    same("motor torque and speed", [tp, tr, om], [c.motor_tau_peak, c.motor_tau_rms, c.motor_omega])
    same("margins", [1 - tp / (0.8 * m.stall_torque), 1 - tr / m.continuous_torque, 1 - om / m.no_load_speed_rad_s],
         [c.peak_margin, c.thermal_margin, c.speed_margin])
    R = m.nominal_voltage * m.kt / m.stall_torque
    I = tp / m.kt
    same("winding", [I, m.kt * om + I * R, tp * om / ((m.kt * om + I * R) * I)],
         [c.current_peak_a, c.terminal_voltage_peak, c.electrical_efficiency])
    best = max(motors.size_actuator(req).passing, key=lambda x: max(.01, x.thermal_margin)
               * math.sqrt(max(.01, x.peak_margin) * max(.01, x.speed_margin)) / (x.total_mass + 0.4))
    same("the ranking", best.fitness, motors.size_actuator(req).best(1)[0].fitness)
    lin = motors.size_linear_actuator(200, 80, 0.1)
    same("a lead screw", [200 * .005 / (2 * math.pi * .9), 2 * math.pi * .1 / .005], [lin.tau_peak_nm, lin.omega_rad_s])

    # structure, power, drones, wheels, legs
    s = structural.analyze_cantilever(0.4, 0.05, 60, wall_m=0.002)
    I2 = math.pi / 64 * (0.05 ** 4 - 0.046 ** 4)
    same("a cantilever", [60 * .4 ** 3 / (3 * 68.9e9 * I2) * 1e3, 60 * .4 * .025 / I2 / 1e6], [s.tip_deflection_mm, s.max_stress_mpa])
    r = aerial.size_multirotor(1.4, prop_diameter_m=0.24, battery_wh=81.3)
    T, A = 1.4 * G, 4 * math.pi * .12 ** 2
    P = T ** 1.5 / math.sqrt(2 * 1.225 * A) / 0.62 / 0.82 + 8 + 3 * 1.4
    same("hover power and flight time", [P, 60 * .85 * 81.3 / P], [r.hover_power_w, r.flight_time_min])
    d = mobile.size_drivetrain(30)
    th = math.radians(5)
    F = 30 * 1.0 + 30 * G * math.sin(th) + 0.015 * 30 * G * math.cos(th)
    same("a drivetrain", [F, F / 2 * .075 / .9, 1.5 / .075], [d.f_total_n, d.wheel_torque_nm, d.wheel_speed_rad_s])
    same("stability", .05, legged.analyze_stability([(.2, .15), (.2, -.15), (-.2, .15), (-.2, -.15)], (.15, 0)).margin_m)

    # a trapezoid that cruises, one that doesn't, and the thermal torque of a cycle
    for dist in (2.0, 0.3):
        t = trajectory.joint_trajectory([0.0], [dist], v_max=1.0, a_max=2.0)
        same("a trapezoidal move", dist / 1.0 + 1.0 / 2.0 if dist >= 1.0 ** 2 / 2.0 else 2 * math.sqrt(dist / 2.0), t.duration)
    pid = pid_seed_for_second_order(inertia=0.8, damping=0.1, stiffness=2.0, omega_n=10.0, zeta=1.0)
    same("PID seeds", [0.8 * 100 - 2, 2 * 0.8 * 10 - 0.1, 0.8 * 100 - 2], [pid.Kp, pid.Kd, pid.Ki])
    for kind, dims, I3 in (("box", (.1, .2, .3), (.2 ** 2 + .3 ** 2) / 12), ("cylinder", (.05, .3), (3 * .05 ** 2 + .3 ** 2) / 12),
                           ("sphere", (.1,), 2 * .1 ** 2 / 5)):
        same(f"a {kind}'s inertia", 2 * I3, certify._inertia_for(kind, dims, 2.0)["ixx"])


# ---------------------------------------------------------------- the numbers

def table(kg: float) -> dict:
    st = Settings() if not kg else replace(Settings(), payload_kg=kg)
    s = snapshot(ARM, st)
    return {l.joint: {
        "rated": s.declared_for(l.joint), "holding": float(l.gravity_only), "moving": float(l.dynamic_peak),
        "used": 100 * float(l.dynamic_peak) / s.declared_for(l.joint), "held": 100 * float(l.gravity_only) / s.declared_for(l.joint),
        "suggested": st.margin * float(l.dynamic_peak), "verdict": verdict(l.gravity_only, l.dynamic_peak, s.declared_for(l.joint), st),
    } for l in s.loads}


def facts() -> dict:
    st = Settings()
    s = snapshot(ARM, st)
    split = s.split_at_peak("elbow")
    chain = URDFChain.from_urdf(ARM)
    doc = Document(ARM.as_uri(), ARM.read_text(encoding="utf-8"), path=ARM)
    part = fitting_motors(doc, doc.index.joint("elbow"), float(s.load_for("elbow").dynamic_peak), st)[0]
    cat = next(a for a in joint_actuators.actuators() if a.label == part["label"])
    hold, move = float(s.load_for("elbow").gravity_only), float(s.load_for("elbow").dynamic_peak)

    q = [0.0, -0.6, 1.2, 0.4, 0.5, 0.0]
    J = kinematics.geometric_jacobian(chain, q)
    ws = kinematics.analyze_workspace(chain)
    target = [0.25, 0.10, 0.30]
    ik = kinematics.inverse_kinematics(chain, target)

    req = motors.SizingRequirement(tau_peak=5, tau_rms=2, omega_max=motors.rpm_to_rad_s(30))
    study = motors.size_actuator(req)
    top = study.best(1)[0]
    beam = structural.analyze_cantilever(0.4, 0.05, 60, wall_m=0.002)
    quad = aerial.size_multirotor(1.4, prop_diameter_m=0.24, battery_wh=81.3)
    cart = mobile.size_drivetrain(30)
    pid = pid_seed_for_second_order(inertia=0.8, damping=0.1, stiffness=2.0, omega_n=10.0, zeta=1.0)
    move_ = trajectory.joint_trajectory([0, 0, 0, 0, 0, 0], [1.2, 0.6, -0.8, 0.5, 0.4, 0.0])
    duty = trajectory.duty_cycle_torque(chain, move_, dwell_s=1.0)

    with tempfile.TemporaryDirectory() as td:
        convert_urdf_to_mjcf(ARM, Path(td) / "a.xml")
        mj = etree.parse(str(Path(td) / "a.xml")).getroot()
    act = next(a for a in mj.iter("position") if a.get("joint") == "elbow")
    armature = next(j for j in mj.iter("joint") if j.get("name") == "elbow").get("armature")
    step = float(mj.find("option").get("timestep"))
    motor_list, boxes = motors.load_catalog()

    return {
        "version": pyros.__version__,
        "set": {"payload": st.payload_kg, "accel": st.tool_accel, "margin": st.margin, "near": 100 * st.near_rating_frac,
                "oversized": 100 * st.oversized_frac, "samples": st.physics_samples},
        "const": {"g": G, "damping": tree.DAMPING, "limbs": tree.MAX_MOTIONS, "offset_x": float(kinematics.PAYLOAD_OFFSET[0]),
                  "offset_z": float(kinematics.PAYLOAD_OFFSET[2]),
                  "ik_damping": default(kinematics.inverse_kinematics, "damping"), "ik_step": default(kinematics.inverse_kinematics, "step_clamp"),
                  "ik_tol_mm": 1000 * default(kinematics.inverse_kinematics, "tol"), "ik_iters": default(kinematics.inverse_kinematics, "max_iters"),
                  "ws_samples": default(kinematics.analyze_workspace, "n_samples"),
                  "stall": motors.PEAK_TORQUE_SAFETY_MARGIN, "lead_mm": 1000 * default(motors.size_linear_actuator, "lead_m"),
                  "screw": default(motors.size_linear_actuator, "screw_efficiency"),
                  "sf": default(structural.analyze_cantilever, "safety_target"),
                  "deflect": round(1 / default(structural.analyze_cantilever, "deflection_limit_ratio")),
                  "diversity": power.PowerBudget().simultaneity, "reserve": 100 * power.PowerBudget().reserve_fraction,
                  "rho": aerial._RHO, "fom": aerial._FIGURE_OF_MERIT, "esc": aerial._MOTOR_ESC_EFF,
                  "crr": default(mobile.size_drivetrain, "rolling_resistance"), "drive_eff": default(mobile.size_drivetrain, "drivetrain_eff"),
                  "density": certify.EFFECTIVE_DENSITY, "mass_lo": certify._MASS_BAND[0], "mass_hi": certify._MASS_BAND[1]},
        "materials": {k: {"E": v[0] / 1e9, "yield": v[1] / 1e6} for k, v in structural.MATERIALS.items()},
        "arm": table(0), "arm2": table(2.0),
        "elbow": {"gravity": abs(split.gravity), "inertia": abs(split.inertial), "total": abs(split.total),
                  "below": 100 * (1 - hold / move), "above": 100 * (move / hold - 1)},
        "part": {"label": cat.label, "peak": cat.peak_torque, "continuous": cat.continuous_torque, "mass": cat.mass, "source": cat.source,
                 "need_peak": st.margin * move, "need_continuous": 1.25 * hold,
                 "moving": 100 * move / cat.peak_torque, "holding": 100 * hold / cat.continuous_torque},
        "kin": {"w": kinematics.manipulability_yoshikawa(J), "kappa": kinematics.condition_number(J), "reach": ws.max_reach_m,
                "horizontal": ws.max_horizontal_reach_m, "ik_iters": ik.iterations, "ik_mm": 1000 * ik.position_error_m, "ik_ok": ik.converged},
        "mass": {"m22": float(dynamics.mass_matrix(chain, q)[1, 1])},
        "size": {"passing": len(study.passing), "tried": len(study.passing) + len(study.rejected),
                 "motor": f"{top.motor.brand} {top.motor.model}", "box": top.gearbox.type.lower(), "ratio": top.ratio, "eta": top.efficiency,
                 "stall": top.motor.stall_torque, "cont": top.motor.continuous_torque, "noload": top.motor.no_load_speed_rpm,
                 "kt": top.motor.kt, "volts": top.motor.nominal_voltage, "mass": top.motor.mass,
                 "tp": top.motor_tau_peak, "tr": top.motor_tau_rms, "rpm": motors.rad_s_to_rpm(top.motor_omega),
                 "peak": 100 * top.peak_margin, "thermal": 100 * top.thermal_margin, "speed": 100 * top.speed_margin,
                 "amps": top.current_peak_a, "vterm": top.terminal_voltage_peak, "resistance": top.motor.terminal_resistance},
        "count": {"actuators": len(joint_actuators.actuators()), "motors": len(motor_list), "boxes": len(boxes)},
        "boxes": {b.id: {"eta": b.efficiency_per_stage, "backlash": b.backlash_arcmin, "ratios": ", ".join(str(r) for r in b.ratios)} for b in boxes},
        "beam": {"I": beam.second_moment_m4 * 1e8, "mm": beam.tip_deflection_mm, "ratio": 1 / beam.deflection_ratio, "mpa": beam.max_stress_mpa,
                 "sf": beam.safety_factor},
        "quad": {"thrust": quad.hover_thrust_per_rotor_n, "watts": quad.hover_power_w, "minutes": quad.flight_time_min, "area": quad.disk_area_m2},
        "cart": {"force": cart.f_total_n, "torque": cart.wheel_torque_nm, "omega": cart.wheel_speed_rad_s, "watts": cart.motor_power_w},
        "pid": {"kp": pid.Kp, "kd": pid.Kd},
        "duty": {"T": move_.duration, "peak": duty[1].peak_torque, "rms": duty[1].rms_torque},
        "sim": {"ms": 1000 * step, "hz": 1 / step, "kp": float(act.get("kp")), "kv": float(act.get("kv")),
                "force": float(act.get("forcerange").split()[1]), "armature": float(armature)},
    }


# ---------------------------------------------------------------- the commands, finding codes, settings and tools

def listed() -> None:
    import re

    import click

    from pyros.cli.main import cli
    from pyros.lsp.core.diagnostics import DiagnosticCode
    from pyros.mcp import server

    pages = {p.stem.split("-", 1)[1]: p.read_text(encoding="utf-8") for p in sorted((HERE.parent / "pages").glob("*.md"))}
    ctx = click.Context(cli)
    options = {o for prm in cli.params for o in prm.opts}
    for name, text in pages.items():
        lines = [ln.strip().removeprefix("- run: ") for block in re.findall(r"```\n(.*?)```", text, re.S) for ln in block.splitlines()]
        inline = re.findall(r"`(pyros [a-z][\w-]+[^`]*)`", text)
        for ln in [*lines, *inline]:
            m = re.match(r"pyros (?:([a-z][\w-]*)|(--?[\w-]+))(.*)", re.split(r" \|\| | > ", ln)[0])
            if not m or ln.startswith("pyros ·"):
                continue
            if m[2]:
                if m[2] not in options:
                    wrong.append(f"{name}: pyros has no option {m[2]}")
                continue
            command = cli.get_command(ctx, m[1])
            if command is None:
                wrong.append(f"{name}: no command 'pyros {m[1]}'")
                continue
            known = {o for prm in command.params for o in (*prm.opts, *prm.secondary_opts)} | {"--help"}
            wrong.extend(f"{name}: 'pyros {m[1]}' has no {o}" for o in re.findall(r"(?<=\s)--?[a-zA-Z][\w-]*", m[3]) if o not in known)
    for name in re.findall(r"^\| `([a-z-]+)` \|", pages["cli"], re.M):
        if cli.get_command(ctx, name) is None:
            wrong.append(f"cli: no command 'pyros {name}'")

    codes = {c.value if hasattr(c, "value") else c for k, c in vars(DiagnosticCode).items() if k.isupper()}
    told = set(re.findall(r"`([a-z]+\.[a-z-]+)`", "\n".join(ln.split("|")[1] for ln in pages["findings"].splitlines() if ln.startswith("| `"))))
    wrong.extend(f"findings: {c} isn't explained" for c in sorted(codes - told - {"design.check"}))
    wrong.extend(f"findings: pyros has no code {c}" for c in sorted(told - codes))

    fields = Settings.__dataclass_fields__
    wrong.extend(f"settings: no setting {n}" for n in re.findall(r"^\| `([a-z_]+)` \|", pages["settings"], re.M) if n not in fields)
    source = inspect.getsource(server)
    wrong.extend(f"agents-and-editors: no tool {t}" for ln in pages["agents-and-editors"].splitlines() if ln.startswith("| ")
                 for t in re.findall(r"`([a-z_]+)`", ln) if not re.search(rf"\b{t}\b", source))


def rounded(v):
    if isinstance(v, dict):
        return {k: rounded(x) for k, x in v.items()}
    if isinstance(v, bool) or not isinstance(v, (float, np.floating)):
        return v if not isinstance(v, np.integer) else int(v)
    return float(f"{v:.6g}")


def differences(old, new, at="") -> list[str]:
    if isinstance(new, dict):
        return [d for k in {*new, *(old or {})} for d in differences((old or {}).get(k), new.get(k), f"{at}.{k}".strip("."))]
    close = isinstance(old, (int, float)) and isinstance(new, (int, float)) and math.isclose(old, new, rel_tol=1e-4, abs_tol=1e-9)
    return [] if close or old == new else [f"{at}: the docs say {old}, the engine {new}"]


if __name__ == "__main__":
    equations()
    listed()
    now = rounded(facts())
    if "--write" in sys.argv:
        FACTS.write_text(json.dumps(now, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    else:
        wrong += differences(json.loads(FACTS.read_text(encoding="utf-8")), now)
    print("\n".join(wrong) or f"The docs match pyros {pyros.__version__}.")
    sys.exit(1 if wrong else 0)
