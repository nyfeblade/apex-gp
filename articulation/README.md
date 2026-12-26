# Generating the dialogue articulation track

The game contains precomputed timing and a small JavaScript pose sampler. It does not require Python, a recognizer, a network connection or microphone access. This directory is an optional build tool. Run the converter again after replacing a recording or changing the subtitle timing table.

Use Python 3.12, PocketSphinx 5.1.1 and FFmpeg. From this directory, point both commands at the folder that contains story-voices.js and media/story-voices.mp3. Create a virtual environment if desired.

```sh
python -m pip install pocketsphinx==5.1.1
python build-articulation.py "/path/to/Apex GP" --report phones.json
node check-articulation.mjs "/path/to/Apex GP" phones.json
```

The converter decodes the local MP3 to 16 kHz mono PCM. It reads the exported clip data as literals, clips the recording to each cue, then constrains the English recognizer to the words actually spoken. The first pass establishes word boundaries. The second assigns acoustic frames to phones. When an alignment needs a different frame boundary, the converter pads the same clip and compensates for the offset. It never changes playback speed or sends audio to a service. The diagnostic report uses units of 10 ms. The emitted module uses milliseconds relative to each clip.

The sampler blends neighboring mouth shapes, starts the visible articulation 28 ms early and shifts from one vowel target into another during diphthongs. Its six values are targets for the actor rig. The test samples every line at 120 Hz and checks labial closures and the lower lip against the teeth at the centers of the corresponding consonants. Timing is estimated by a speech model. This is not captured facial motion.

[PocketSphinx](https://github.com/cmusphinx/pocketsphinx) is an offline build dependency under the [BSD two-clause license](https://github.com/cmusphinx/pocketsphinx/blob/master/LICENSE). See the official [alignment API](https://pocketsphinx.readthedocs.io/en/latest/pocketsphinx.html#pocketsphinx.Decoder.set_alignment) for the two-pass procedure. No PocketSphinx code, dictionary or acoustic model is redistributed. FFmpeg runs as a separate local tool.
