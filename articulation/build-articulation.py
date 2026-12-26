"""Bake phoneme timing into story-articulation.js from the local dialogue sprite.

Run: python build-articulation.py "/path/to/Apex GP"
Requires Python 3.12 with pocketsphinx==5.1.1, plus ffmpeg on PATH.
All recognition is local. No model or speech decoder is shipped to players.
"""

import argparse
import ast
import json
from pathlib import Path
import re
import subprocess

from pocketsphinx import Decoder

RATE = 16000
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("project", type=Path)
parser.add_argument(
    "--report", type=Path, help="optional word and phone timings in centiseconds"
)
args = parser.parse_args()

src = (args.project / "story-voices.js").read_text(encoding="utf-8")
# Read only the data literal, without executing any JavaScript.
literal = src.split("const clips = ", 1)[1].split("\n}", 1)[0] + "\n}"
clips = ast.literal_eval(re.sub(r"(?m)^  (\w+):", r'  "\1":', literal))
pcm = subprocess.check_output(
    [
        "ffmpeg",
        "-v",
        "error",
        "-nostdin",
        "-i",
        str(args.project / "media/story-voices.mp3"),
        "-ac",
        "1",
        "-ar",
        str(RATE),
        "-f",
        "s16le",
        "-",
    ]
)


def words(text):
    return re.findall("[a-z]+(?:'[a-z]+)?", text.lower().replace("’", "'"))


decoder = Decoder(lm=None, loglevel="FATAL", beam=1e-80, wbeam=1e-65)
missing = sorted(
    {
        w
        for _, txt, *_ in clips.values()
        for w in words(txt)
        if not decoder.lookup_word(w)
    }
)
print("Aligning", len(clips), "cues. Custom dictionary entries:", ", ".join(missing))
for spelling, pronunciation in {
    "karting": "K AA R T IH NG",
    "nico's": "N IY K OW Z",
    "softs": "S AO F T S",
}.items():
    if spelling in missing:
        decoder.add_word(spelling, pronunciation)


def run_pass(samples):
    decoder.start_utt()
    decoder.process_raw(samples, full_utt=True)
    decoder.end_utt()


def align(line, pad):
    _, text, start, duration, _ = line
    first = round(RATE * start)
    end = round(RATE * (start + duration))
    silence = bytes(round(320 * pad))
    samples = silence + pcm[2 * first : 2 * end] + silence
    decoder.set_align_text(" ".join(words(text)))
    run_pass(samples)
    decoder.set_alignment()
    run_pass(samples)
    return [
        [word.name, [[p.name, p.start - pad, p.duration] for p in word]]
        for word in decoder.get_alignment()
    ]


report = {}
for key, line in clips.items():
    # Retry a difficult alignment with the same speech shifted relative
    # to the analysis frame. Subtract the silent padding in align().
    for pad in (10, 10.5, 10.3, 10.8, 0, 25, 5, 15, 8.8, 20.2, 5.6, 11.7, 3.2):
        try:
            report[key] = align(line, pad)
            break
        except RuntimeError:
            pass
    else:
        raise RuntimeError("No alignment for " + key)
    actual = [
        name.split("(")[0]
        for name, phones in report[key]
        if not name.startswith(("<", "["))
    ]
    if actual != words(line[1]):
        raise RuntimeError("Transcript mismatch for " + key)
if args.report:
    args.report.write_text(json.dumps(report, ensure_ascii=False), encoding="utf-8")

if set(report) != set(clips):
    raise RuntimeError("Incomplete alignment")
runtime = Path(__file__).with_name("articulation-runtime.js").read_text()
table = []
for key, line in clips.items():
    start, duration = line[2:4]
    phones = [
        (phone, max(0, round(t * 10)))
        for _, ps in report[key]
        for phone, t, d in ps
        if d > 0 and t + d > 0 and t < duration * 100
    ]
    if not phones or not any(p != "SIL" for p, _ in phones):
        raise RuntimeError(key)
    assert all(a[1] < b[1] for a, b in zip(phones, phones[1:]))
    values = " ".join(f"{p}{t}" for p, t in phones)
    table.append(f"  {start}: '{values}', // {key}")
contents = (
    "// Local PocketSphinx forced alignment of media/story-voices.mp3.\n"
    "// Keys are sprite starts in seconds, phones carry per-line onset milliseconds.\n"
    "const timings = {\n" + "\n".join(table) + "\n}\n\n" + runtime
)
(args.project / "story-articulation.js").write_text(contents, encoding="utf-8")
