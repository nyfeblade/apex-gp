"""Solve and store dimensionless expression weights, never faces or voices.
Use the original CREMA-D file identifiers in takes.txt to reproduce the edits.
"""

import sys, json, math, subprocess, hashlib
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np

URL = "https://media.githubusercontent.com/media/CheyneyComputerScience/CREMA-D/master/VideoFlash/"
MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"
checks = {
    name: digest
    for digest, name in (
        l.split() for l in Path("upstream.sha256").read_text().splitlines()
    )
}


def get(url, p):
    if str(p) not in checks:
        raise ValueError("This take is absent from upstream.sha256")
    if not p.is_file():
        subprocess.run(
            ["curl", "--retry", "2", "--max-time", "55", "-fsSL", url, "-o", str(p)],
            check=True,
        )
    if hashlib.sha256(p.read_bytes()).hexdigest() != checks[str(p)]:
        raise ValueError("Unexpected file contents for " + str(p))
    return p


def download(k):
    path = Path("video") / (k + ".flv")
    return k, get(URL + k + ".flv", path)


def solve(path):
    import mediapipe as mp
    from mediapipe.tasks.python import vision, BaseOptions

    # Discard the studio soundtrack and keep time in the source frame domain.
    proc = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(path),
            "-an",
            "-vf",
            "fps=30000/1001,scale=480:360",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-",
        ],
        capture_output=True,
        check=True,
    )
    frames = np.frombuffer(proc.stdout, dtype=np.uint8).reshape(-1, 360, 480, 3)
    opts = vision.FaceLandmarkerOptions(
        base_options=BaseOptions(model_asset_path="face.task"),
        running_mode=vision.RunningMode.VIDEO,
        num_faces=1,
        min_face_detection_confidence=0.42,
        min_face_presence_confidence=0.45,
        output_face_blendshapes=True,
        output_facial_transformation_matrixes=True,
    )
    data = []
    missing = 0
    with vision.FaceLandmarker.create_from_options(opts) as detector:
        for i, frame in enumerate(frames):
            out = detector.detect_for_video(
                mp.Image(image_format=mp.ImageFormat.SRGB, data=frame),
                round(1001 * i / 30),
            )
            if not out.face_blendshapes:
                missing += 1
                if len(data):
                    data.append(data[-1])
                continue
            vals = {
                n.category_name: round(float(n.score), 6)
                for n in out.face_blendshapes[0]
            }
            r = out.facial_transformation_matrixes[0]
            vals["pitch"] = math.atan2(-r[1, 2], r[2, 2])
            vals["yaw"] = math.asin(min(1, max(-1, r[0, 2])))
            vals["roll"] = math.atan2(r[1, 0], r[1, 1])
            # Per-side medial brow, eyelid and mouth corner displacement relative to eye spacing.
            a = out.face_landmarks[0]
            points = np.array([[v.x * 480, -v.y * 360, -v.z * 480] for v in a])
            p = points @ r[:3, :3]
            p = (p - p[168]) / np.linalg.norm(p[33] - p[263])
            for s, b, c, e, d, m in [
                ("Left", 336, 362, 386, 374, 291),
                ("Right", 107, 133, 159, 145, 61),
            ]:
                vals["inner" + s] = p[b, 1] - p[c, 1]
                vals["lid" + s] = p[e, 1] - p[d, 1]
                vals["corner" + s] = p[m, 1] - (p[13, 1] + p[14, 1]) / 2
            data.append(vals)
    if len(data) < 20 or missing > len(frames) * 0.15:
        raise ValueError((path, len(data), missing))
    return data


if __name__ == "__main__":
    get(MODEL, Path("face.task"))
    Path("video").mkdir(exist_ok=True)
    Path("curves").mkdir(exist_ok=True)
    names = (
        Path("takes.txt").read_text().strip().splitlines()
        if not sys.argv[1:]
        else sys.argv[1:]
    )
    with ThreadPoolExecutor(max_workers=3) as pool:
        for k, path in pool.map(download, names):
            result = Path("curves") / (k + ".json")
            if result.is_file():
                continue
            try:
                data = solve(path)
                result.write_text(json.dumps(data, separators=(",", ":")))
                print(
                    k,
                    len(data),
                    hashlib.sha256(path.read_bytes()).hexdigest(),
                    flush=True,
                )
            except Exception as e:
                raise RuntimeError("Unable to track " + k) from e
