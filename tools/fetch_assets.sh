#!/usr/bin/env bash
# Re-download the free CC0 source packs into assets/raw/ (git-ignored).
# Sources are GitHub mirrors, because the official hosts (quaternius.com, itch.io,
# opengameart.org) need a browser. Files from the OpenGameArt mirror are checked
# against its SHA-256 manifest. See CREDITS.md for licenses.
set -euo pipefail
cd "$(dirname "$0")/.."
RAW=assets/raw
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# 1. Quaternius Universal Animation Library, Standard (free) tier, glTF. CC0.
mkdir -p "$RAW/ual"
[ -d "$RAW/ual/gltf-universal-animation-library" ] ||
  git clone -q --depth 1 https://github.com/J-Ponzo/gltf-universal-animation-library "$RAW/ual/gltf-universal-animation-library"

# 2. Quaternius Ultimate Nature Pack (Jun 2019) and Nature Pack vol.3, from the
#    zuujis-cc0 mirror of OpenGameArt's CC0 entries.
OGA=$TMP/oga
git clone -q --depth 1 --filter=blob:none --no-checkout https://github.com/zuujis-cc0/opengameart-quaternius-3d-art "$OGA"
git -C "$OGA" config gc.auto 0
U="low-poly-nature-pack-1/ultimate_nature_pack_by_quaternius_1/Ultimate Nature Pack - Jun 2019"
V="lowpoly-nature-pack/Nature pack vol.3/Nature pack vol.3"
git -C "$OGA" checkout HEAD -- "$U/FBX" "$U/License.txt" "$U/Preview.jpg" "$V/FBX" MANIFEST.tsv 2>/dev/null
python3 - "$OGA" <<'EOF'
import csv, hashlib, os, sys
root = sys.argv[1]
rows = {r['path']: r['sha256'] for r in csv.DictReader(open(os.path.join(root, 'MANIFEST.tsv')), delimiter='\t')}
n = 0
for d, _, fs in os.walk(root):
    if '.git' in d: continue
    for f in fs:
        p = os.path.relpath(os.path.join(d, f), root)
        if p in rows:
            assert hashlib.sha256(open(os.path.join(root, p), 'rb').read()).hexdigest() == rows[p], p
            n += 1
print('checksums ok:', n)
EOF
mkdir -p "$RAW/ultimate-nature-pack" "$RAW/nature-pack-vol3"
cp -r "$OGA/$U/"* "$RAW/ultimate-nature-pack/"
cp -r "$OGA/$V/FBX" "$RAW/nature-pack-vol3/"
echo "done: $(du -sh "$RAW" | cut -f1) in $RAW"
