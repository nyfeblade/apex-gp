"""Extract only retargeted signals for the Apex GP actor rigs."""

import numpy as np
from scipy.spatial.transform import Rotation as R
from scipy.ndimage import gaussian_filter1d as blur
from pathlib import Path
import json, io, base64, zlib


def load(path):
    # Hahne BVHs are intrinsic ZYX rotations, 120 Hz. Drop the added T pose.
    spec, data = path.read_text().split("MOTION")
    raw = np.loadtxt(io.StringIO(data.strip()), skiprows=3)
    points, rotations = {}, {}
    nodes = []
    k = 3
    for line in spec.splitlines():
        a = line.strip().split()
        if not a:
            continue
        if a[0] in ["ROOT", "JOINT", "End"]:
            nodes.append(a[1])
        elif a[0] == "}":
            nodes.pop()
        elif a[0] == "OFFSET":
            offset = np.array(a[1:], float)
        elif a[0] == "CHANNELS":
            name = nodes[-1]
            assert a[-3:] == ["Zrotation", "Yrotation", "Xrotation"]
            rot = R.from_euler("ZYX", raw[:, k : k + 3], degrees=True)
            k += 3
            if len(nodes) == 1:
                positions = raw[:, :3]
            else:
                parent = nodes[-2]
                positions = points[parent] + rotations[parent].apply(offset)
                rot = rotations[parent] * rot
            points[name] = positions
            rotations[name] = rot
    assert k == raw.shape[1]
    return {k: v * (0.0254 / 0.45) for k, v in points.items()}


def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def heading(v):
    return np.unwrap(np.arctan2(v[:, 0], v[:, 2]))


def frame(pts, walk=False):
    root = pts["Hips"]
    shoulders = (pts["LeftArm"] + pts["RightArm"]) * 0.5
    x = unit(pts["LeftArm"] - pts["RightArm"])
    z = unit(np.cross(x, shoulders - root))
    y = unit(np.cross(z, x))
    yaw = heading(z)
    # The moving chest basis decouples the hands from gaze and steering.
    basis = np.stack([x, y, z], axis=1)
    wr = {}
    for side in ("Right", "Left"):
        w = pts[side + "Hand"] - pts[side + "Arm"]
        total = sum(
            np.linalg.norm(pts[side + a][0] - pts[side + b][0])
            for a, b in [("Arm", "ForeArm"), ("ForeArm", "Hand")]
        )
        wr[side] = np.einsum("nij,nj->ni", basis, w) * (0.527 / total)
    pitch = np.arctan2(-z[:, 1], np.hypot(z[:, 0], z[:, 2]))
    bank = np.arctan2(x[:, 1], y[:, 1])
    hip = pts["LeftUpLeg"] - pts["RightUpLeg"]
    hipyaw = np.unwrap(np.arctan2(-hip[:, 2], hip[:, 0]))
    return np.column_stack([pitch, yaw, bank, wr["Right"], wr["Left"], hipyaw])


def interp(values, time):
    return np.column_stack([np.interp(time, np.arange(len(c)), c) for c in values.T])


def gait(name, r, l, end):
    P = load(Path(name + ".bvh"))
    F = frame(P)
    h = P["Hips"]
    forward = unit((h[-1] - h[0]) * [1, 0, 1])
    right = np.cross([0, 1, 0], forward)
    # Project knee bend onto the sagittal plane and retain the lateral deviation.
    knees = []
    for side in ("Right", "Left"):
        ray = unit(P[side + "Foot"] - P[side + "UpLeg"])
        dir = P[side + "Leg"] - P[side + "UpLeg"]
        pole = dir - ray * (ray * dir).sum(1, keepdims=True)
        knees.append((pole @ right) / np.maximum(0.085, pole @ forward))
    raw = np.column_stack(
        [h @ right, h[:, 1], F[:, 9], F[:, :3], F[:, 5] - F[:, 8], *knees]
    )
    # Time warp so that contact is sample zero, opposite contact is 24.
    data = interp(
        blur(raw, 2, axis=0), np.interp(np.arange(49), [0, 24, 48], [r, l, end])
    )
    data -= np.linspace(0, 1, len(data))[:, None] * (data[-1] - data[0])
    data = data[:-1] - data[:-1].mean(0)
    data = blur(data, 0.85, mode="wrap", axis=0)
    data[:, 6] /= np.max(abs(data[:, 6]))
    data[:, 7:] = np.clip(data[:, 7:], -0.35, 0.35)
    gait = {"pelvis": data}
    # Time warp each transfer relative to the heel strike on the leading side.
    for side, a, b in [("Left", r, l), ("Right", l, end)]:
        ankle = P[side + "Foot"]
        toe = P[side + "ToeBase"]
        raw = np.c_[
            ankle @ forward,
            ankle[:, 1],
            -np.arcsin(unit(toe - ankle)[:, 1]),
            ankle @ right,
        ]
        U = np.linspace(-0.365, 1.14, 49)
        raw = interp(blur(raw, 1.6, axis=0), b + (U - 0.925) * (b - a))
        dist, high, angle, lateral = raw.T
        dist = (dist - dist[0]) / (dist[-1] - dist[0])

        def sampler(x):
            return np.interp(x, U, dist)

        def local(x):
            return np.interp(np.minimum(0.925, np.maximum(0.05, x)), U, dist)

        frac = (local(U) - sampler(0.05)) / (sampler(0.925) - sampler(0.05))
        roll = angle - np.linspace(angle[0], angle[-1], len(U))
        roll *= np.where(roll > 0, 0.53, 0.39)
        # The captured foot has a different heel-to-toe distance. Subtract
        # the rise that a roll of the in-game boot already provides.
        clearance = high - np.linspace(high[0], high[-1], len(U))
        clearance = np.clip(clearance - 0.18 * np.maximum(0, np.sin(roll)), 0, 0.072)
        lateral = lateral - np.linspace(lateral[0], lateral[-1], len(U))
        gait[side] = np.c_[frac, clearance, roll, np.clip(lateral, -0.048, 0.048)]
    return gait


def talk(name, start, stop):
    F = frame(load(Path(name + ".bvh")))
    F = blur(F[round(start * 120) : round(stop * 120)], 3.8, axis=0)
    # Retain the changing upper body orientation but separate head direction
    # and static lean, assigned by the scene's eye-lines and prop constraints.
    A = F[:, :3].copy()
    A -= 0.61 * blur(A, 97, axis=0) + 0.39 * A.mean(0)
    A[:, 1] = 0.57 * A[:, 1] + 0.43 * (F[:, 1] - F[:, 9] - np.mean(F[:, 1] - F[:, 9]))
    return np.c_[A, F[:, 3:9]][::5]


def encode(x):
    if isinstance(x, dict):
        return {k: encode(v) for k, v in x.items()}
    data = np.rint(x * 16000).astype("<i2")
    return dict(
        channels=data.shape[1],
        data=base64.b64encode(zlib.compress(data.tobytes(), 9, wbits=-15)).decode(),
    )


if __name__ == "__main__":
    packed = encode(
        dict(
            mara=gait("07_01", 121, 185, 251),
            nico=gait("08_01", 139, 201, 261),
            listen=talk("18_08", 1.22, 9.3),
            explain=talk("19_08", 0.55, 16.1),
            reply=talk("18_08", 9.18, 13.85),
        )
    )
    text = Path("body-template.js").read_text()
    Path("story-body-capture.js").write_text(
        text.replace("/*CAPTURE*/ null", json.dumps(packed, separators=(",", ":")))
    )
