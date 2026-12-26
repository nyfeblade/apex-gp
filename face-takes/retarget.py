"""Retarget recorded face performances. No video, likeness geometry or source audio in output."""

import json, base64, re
import numpy as np
from pathlib import Path

root = Path(__file__).parent
source = root.parent
if not (source / "story-voices.js").is_file():
    source = root / "../../source/Apex GP"
out = source / "media" / "performances.json"
lines = json.loads((root / "lines.json").read_text())
names = (root / "takes.txt").read_text().strip().splitlines()
data = {}
for k in names:
    raw = json.loads((root / "curves" / f"{k}.json").read_text())
    data[k] = {q: np.array([v[q] for v in raw]) for q in raw[0]}
norm = {}
for performer in ("1004", "1014"):
    group = [
        vals
        for name, vals in data.items()
        if name.startswith(performer) and "_NEU_" in name
    ]
    norm[performer] = {
        k: np.median(np.concatenate([a[k] for a in group])) for k in group[0]
    }


def blur(x, n=1):
    for _ in range(n):
        x = np.convolve(np.pad(x, 1, mode="edge"), [0.23, 0.54, 0.23], "valid")
    return x


def clamp(x):
    return np.clip(x, 0, 1)


def motion(k):
    r = data[k]
    ref = norm[k[:4]]
    d = lambda key: r[key] - ref[key]
    c = {}
    for key, scale in [("pitch", 1.08), ("yaw", 1.38), ("roll", 1.1)]:
        v = d(key)
        c[key] = 0.5 + 1.45 * blur((v - 0.52 * np.median(v)) * scale, 2)
    x = (
        (d("eyeLookOutLeft") - d("eyeLookInLeft"))
        + (d("eyeLookInRight") - d("eyeLookOutRight"))
    ) * 0.5
    y = sum(d("eyeLookUp" + s) - d("eyeLookDown" + s) for s in ["Left", "Right"]) * 0.5
    c["lookX"] = 0.5 + blur(x - np.median(x))
    c["lookY"] = 0.5 + 0.7 * blur(y - np.median(y))
    c["jawOpen"] = blur(r["jawOpen"])
    c["mouthPucker"] = blur(r["mouthPucker"])
    c["mouthFunnel"] = blur(r["mouthFunnel"])
    for s in ["Left", "Right"]:
        inner = 0.18 + 5.8 * d("inner" + s) + 0.43 * d("browInnerUp")
        down = 1.12 * d("browDown" + s)
        c["browInnerUp" + s] = blur(inner - 0.52 * down, 2)
        c["browOuterUp" + s] = blur(
            0.12 + 0.62 * d("browOuterUp" + s) + 0.46 * (inner - 0.18) - 0.47 * down, 2
        )
        c["browDown" + s] = blur(0.048 + down - 0.86 * np.minimum(0, inner - 0.18), 2)
        lid = d("lid" + s) / max(0.055, ref["lid" + s])
        blink = clamp(0.83 * d("eyeBlink" + s) - 0.56 * lid)
        c["eyeBlink" + s] = np.where(
            blink > 0.28, clamp(blink * 1.18 - 0.045), blink * 0.68
        )
        c["eyeSquint" + s] = blur(0.061 + 0.87 * d("eyeSquint" + s) - 0.34 * lid, 2) * (
            1 - blink
        )
        c["eyeWide" + s] = blur(1.55 * lid + 0.62 * d("eyeWide" + s), 2)
        c["cheekSquint" + s] = blur(
            0.5 * d("eyeSquint" + s) + 0.42 * r["mouthSmile" + s], 3
        )
        corner = d("corner" + s)
        c["mouthSmile" + s] = blur(
            0.062 + 0.57 * d("mouthSmile" + s) + 2.42 * corner, 3
        )
        c["mouthFrown" + s] = blur(
            0.023 + 1.42 * d("mouthFrown" + s) - 3.76 * corner, 3
        )
        c["mouthPress" + s] = blur(r["mouthPress" + s], 2)
        c["mouthUpperUp" + s] = blur(r["mouthUpperUp" + s], 1)
        c["mouthLowerDown" + s] = blur(r["mouthLowerDown" + s], 1)
        c["mouthStretch" + s] = blur(r["mouthStretch" + s], 2)
        c["mouthDimple" + s] = blur(r["mouthDimple" + s], 2)
        c["noseSneer" + s] = blur(
            4 * d("noseSneer" + s) + 0.18 * d("mouthUpperUp" + s), 2
        )
    for name in [
        "mouthLeft",
        "mouthRight",
        "jawLeft",
        "jawRight",
        "mouthShrugUpper",
        "mouthShrugLower",
        "mouthRollUpper",
        "mouthRollLower",
    ]:
        c[name] = blur(r[name], 2)
    return {name: clamp(v) for name, v in c.items()}


curves = {k: motion(k) for k in data}
channels = list(next(iter(curves.values())))
jobs = {
    "HAP": "early vertex offer stayed title boots thanks mum pass knew garage quick nerve nailed papers won both champ two wing coffee mirror race podium speech pair gloves",
    "ANG": "sound crew order split harbour quiet coward open",
    "DIS": "softs asked jacket truth",
    "SAD": "gone deal promise held safe sit hired sim five square twice",
    "FEA": "wet meet tape where agreed",
    "NEU": "seat start press found live long points choice tell pit after data dry sessions sector review places scales signed together lane phone",
}
moods = {key: m for m, k in jobs.items() for key in k.split()}
assert {l["key"] for l in lines} == set(moods)
# Match tempo, expression development and emphasis. A repeat costs more
# than the largest duration error, unless the entire matching pool is used.
used = {}


def choose(line):
    key = line["key"]
    m = moods[key]
    perf = "1004" if line["who"] == "mara" else "1014"

    def cost(k):
        v = curves[k]
        n = len(v["pitch"])
        expression = (
            np.std(v["browInnerUpLeft"])
            + np.std(v["eyeSquintLeft"])
            + np.std(v["pitch"])
        )
        smile = v["mouthSmileLeft"]
        return (
            abs(n / 29.97 - line["duration"]) * 0.48
            - expression * 0.96
            + used.get(k, 0) * 3
            + (0.0 if m == "HAP" else np.mean(smile) * 0.55)
            - (0.22 if max(v["eyeBlinkLeft"][6:-5]) > 0.82 else 0)
        )

    k = min((k for k in names if k.startswith(perf) and m in k), key=cost)
    used[k] = used.get(k, 0) + 1
    return k


assign = {line["key"]: choose(line) for line in lines}
if (root / "direction.json").exists():
    assign.update(json.loads((root / "direction.json").read_text()))
(root / "direction.json").write_text(json.dumps(assign, indent=2) + "\n")
encoded = {}
for k, v in curves.items():
    arr = np.rint(np.stack(list(v.values()), axis=-1) * 255).astype("uint8")
    encoded[k] = base64.b64encode(arr.tobytes()).decode()
tracks = {}


def tempo(y):
    weights = 0.56 + blur(y, 8) / max(0.13, np.mean(y)) * 0.44
    mass = np.cumsum(weights)
    return (mass - mass[0]) / (mass[-1] - mass[0])


voice = (source / "story-voices.js").read_text()
for i, l in enumerate(lines):
    key = l["key"]
    k = assign[key]
    m = moods[key]
    # Align vocal stress without copying the source phonemes.
    a = re.search(r"\b" + key + r":\s*\[.*?'([A-Z]{25,})'", voice, re.S)
    env = np.array([(ord(x) - 65) / 25 for x in a.group(1)])
    nk = len(curves[k]["jawOpen"])
    w = np.interp(tempo(env), tempo(curves[k]["jawOpen"]), np.linspace(0, 1, nk))
    w = np.linspace(0, 1, len(w)) * 0.48 + w * 0.52
    tempo_map = [
        round(x * 10000)
        for x in np.interp(np.linspace(0, 1, 19), np.linspace(0, 1, len(w)), w)
    ]
    # A different actor listens. Only upper face, gaze and slight changes of expression carry over.
    partner = "1014" if k.startswith("1004") else "1004"
    react = (
        "NEU" if m in ["NEU", "DIS", "FEA"] else "SAD" if m in ["SAD", "ANG"] else "HAP"
    )
    candidates = [n for n in names if n.startswith(partner) and react in n]
    reply = candidates[(i * 7 + 3) % len(candidates)]
    tracks[str(l["start"])] = [k, reply, m, tempo_map]
    print(
        key,
        k,
        m,
        round(nk / 30, 2),
        "peak lid/brow/smile",
        *[
            round(float(np.max(curves[k][f + "Left"])), 2)
            for f in ("eyeBlink", "browInnerUp", "mouthSmile")
        ],
    )
pack = {
    "source": "CREMA-D, Cao et al. (2014) https://github.com/CheyneyComputerScience/CREMA-D",
    "license": "ODbL 1.0 https://opendatacommons.org/licenses/odbl/1-0/",
    "contents": "DbCL 1.0 https://opendatacommons.org/licenses/dbcl/1-0/",
    "format": "Adapted expression coefficients at 30000/1001 Hz. Row-major uint8 curves encoded as base64. Divide by 255. Pitch/yaw/roll use (v-0.5)/1.45 radians, lookX/Y use v-0.5. Tracks map speech start to actor take, reaction take, direction and 19 time markers / 10000.",
    "channels": channels,
    "tracks": tracks,
    "curves": encoded,
}
out.write_text(json.dumps(pack, separators=(",", ":")) + "\n")
print(
    len(encoded),
    "tracked takes;",
    len(set(assign.values())),
    "distinct speaking takes;",
    out.stat().st_size,
    "bytes",
)
