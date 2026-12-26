# V14 facial motion rig

Run `sh rebuild.sh` here to reconstruct the morph data in a local face-rig.dat. This uses the V12 MakeHuman processing scripts plus articulate.py, with no game build or recording dependency. It expects uv, curl, unzip, shasum and Node with sharp. The original resources are pinned in upstream.sha256. The packed output used for this build has SHA-256 59c7ac4369b45fbc2a3eb5a8dfd7d596d1b95bdf85d08c64d03a9c1aae7e90cb.

Run `node test.mjs` here to load story-faces.js and exercise both actors in Playwright Chromium. It prefers the rebuilt face-rig.dat if available and otherwise reads the source asset. The tests measure motion on both sides of the face, lip closure with an open jaw, neutral reset, head initialization and multi-channel performance. They write temporary scene.html and pose previews. Run `node sheet.mjs normal wink dialogue` to compare previews.

Call face.act with a capture object of normalized 0–1 coefficients. Left and Right correspond to the actor's anatomical sides. Existing parameters for gaze, time, blink, expression and speaking remain available when a capture curve omits individual keys.

Bilateral channels accept Left and Right suffixes on browInnerUp, browOuterUp, browDown, eyeBlink, eyeSquint, eyeWide, cheekSquint, noseSneer, mouthSmile, mouthFrown, mouthUpperUp, mouthLowerDown, mouthStretch, mouthPress and mouthDimple. Additional channels include jawOpen, jawForward, jawLeft, jawRight, cheekPuff, mouthLeft, mouthRight, mouthClose, mouthRollUpper, mouthRollLower, mouthShrugUpper, mouthShrugLower, mouthFunnel and mouthPucker. A single browInnerUp coefficient sets both sides unless overridden.

The source geometry, core expression units, clothes and texture atlas use the MakeHuman project's CC0 assets. See LICENSES.txt for the original CC0 notices and source URLs. The new asymmetric controls, facial muscles and corrective sculpts are mathematical combinations of these assets. Human performance curves are supplied independently by the caller.

## Skin shading

Run `node face-source/occlusion.mjs` from the game directory after replacing `media/face-rig.dat`. It bakes a short-range occlusion weight per face vertex from the neutral skin and hair meshes. The weights are stored alongside the rig checksum in `face-source/occlusion.json`. The browser keeps the weight attached to its vertex through facial motion. The eye sockets use the posed eyelids for local shadowing. Run `node model-check.mjs` to verify that the weights match the rig.
