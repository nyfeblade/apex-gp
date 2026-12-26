#!/bin/sh
# Reconstruct the packed face data in this scratch directory. Uses MakeHuman's
# CC0 system assets, NumPy for topology and sharp for the face texture atlas.
set -eu
cd "$(dirname "$0")"
export UV_CACHE_DIR="$PWD/uvcache"
test -d .venv || uv venv --python 3.13 .venv
uv pip install --python .venv/bin/python numpy==2.5.5
.venv/bin/python fetch.py
test -f system.zip || curl -fsSL --retry 2 https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip -o system.zip
shasum -a 256 -c upstream.sha256
unzip -qo system.zip 'hair/bob02/*' 'hair/short01/*' 'teeth/teeth_shape01/*' 'eyebrows/eyebrow002/*' 'eyebrows/eyebrow012/*' 'eyelashes/eyelashes01/*' 'skins/young_caucasian_male2/*' 'skins/young_caucasian_female2/*'
.venv/bin/python pack.py
node tex.mjs

.venv/bin/python articulate.py
