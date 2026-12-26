# Facial performance data

The game already includes the converted database in `media/performances.json`. No camera or external service is used in a story scene. The following optional conversion uses an internet connection to retrieve the source video files. Each video contains dialogue from the source dataset. The analysis decodes only the video stream and never uses the recorded audio.

## Acknowledgment

Contains information adapted from [CREMA-D](https://github.com/CheyneyComputerScience/CREMA-D), the Crowd-sourced Emotional Multimodal Actors Dataset. Cao H, Cooper DG, Keutmann MK, Gur RC, Nenkova A, Verma R. IEEE Transactions on Affective Computing, 2014, 5(4), 377–390. [Paper](https://doi.org/10.1109/TAFFC.2014.2336241)

The original notice is in LICENSE.txt. The source and adapted databases use the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Individual contents use the [Database Contents License 1.0](https://opendatacommons.org/licenses/dbcl/1-0/). Preserve the attribution, database access and license notices in downstream releases.

## Rebuild from this directory

Use Python 3.12, FFmpeg and curl. The tracker was run on Apple Silicon. Computation can vary slightly on other platforms. The manifest pins the video files and the Google Face Landmarker model. The scripts verify each SHA-256 digest before processing. The game build runs without the tracking tools.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install mediapipe==1.5.0 numpy==2.5.5
.venv/bin/python track.py
.venv/bin/python retarget.py
```

1. `takes.txt` lists the 85 CREMA-D performances used for the capture library. The first script uses [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) to solve expression weights and head angles from successive video frames. It records dimensionless changes in eyelids, brows and mouth corners relative to the distance between the eyes. Intermediate measurements go into `curves/`.
2. `retarget.py` measures each performer’s neutral baseline, smooths and maps the motions to the game rig, and computes a time map using the loudness of each line in `story-voices.js`. `lines.json` lists the cue names, speakers, captions and audio times. `direction.json` selects a speaking take for each line. A separate listening take uses the other performer. Delete the direction file in a working copy to repeat the automated selection. Keep `lines.json` in sync with changes to the script.
3. The result replaces `../media/performances.json`. The database format is documented in its header. It contains movement coefficients and editing decisions. No footage, face textures, recorded voices or identity meshes from the video dataset are included.
4. During playback `story-performance.js` reads these movements, scales the listener’s reactions, adds recorded blinks in extended gaps and controls the final lips from `story-articulation.js` and the game’s own sound. See the separate articulation and body-capture tools for those steps.
