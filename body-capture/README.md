# Apex GP body performance converter

The shipped game already contains its motion signals inside `story-body-capture.js`. Running the game requires no network service or performer video. This optional tool reproduces that module from four public human motion trials.

## Source and usage terms

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

The [Carnegie Mellon Graphics Lab database](https://mocap.cs.cmu.edu/) permits including motions in commercially sold products. It prohibits reselling the data directly, including converted data. Keep the performance signals as functional game components. [Bruce Hahne’s BVH usage notice](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/READMEFIRST.txt#L169-L184) adds no restrictions to that conversion. The game archive omits the raw BVH files.

[The trial index](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/cmu-mocap-index-text.txt) documents two walks and the two sides of a conversation. The converter reads these four recordings from [the BVH mirror](https://github.com/una-dinosauria/cmu-mocap/tree/09a07f54f3bbb58797325f009282d0b2048a2871/data).

| CMU trial | Application |
| --- | --- |
| 07_01 | Mara’s stride, right/left/right heel contacts at 121, 185, 251 |
| 08_01 | Nico’s stride, right/left/right heel contacts at 139, 201, 261 |
| 18_08 | Listening from 1.22 to 9.30 seconds and replying from 9.18 to 13.85 seconds |
| 19_08 | Explaining from 0.55 to 16.10 seconds |

Indices start at zero after removing the reference T pose. The recordings use [120 Hz CMU timing and length units](https://mocap.cs.cmu.edu/faqs.php).

## Reproducing the module

From this directory, use a Python 3.13 virtual environment and the game's installed JavaScript dependencies. The final verification uses Node 24, three and fflate. With uv available, run

```sh
uv venv --python 3.13 .venv
uv pip install numpy==2.5.5 scipy==1.18.1
.venv/bin/python fetch.py
.venv/bin/python convert.py
node QA.mjs
```

The downloader checks each source against a pinned SHA-256 digest. Only `story-body-capture.js` needs copying beside the game's `story-walk.js`. Update `body-template.js` when changing the sampler. Rebuilding the game from its supplied source does not require the converter.

## Retargeting

The converter solves the BVH skeleton in metric space, measures wrists in an orthonormal chest frame and aligns the walkers on heel contact. It resamples two independent ankle and knee trajectories, pelvic displacement and orientation, chest angles and arm sweep. The runtime adapts these signals to each stride and places feet with the existing two-link solver. Path timing, in-place turns, contact constraints and prop handling remain directed. Conversation posture and gestures crossfade between the recordings and are time-warped to the scene. The actors in the source clips performed a different conversation from the game dialogue. No facial or finger movement comes from these trials.

The QA script checks four minutes of sampled torso and wrist targets across the two roles, including reach limits and stride-loop continuity.
