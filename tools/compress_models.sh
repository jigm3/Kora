#!/usr/bin/env bash
# Compress Blender exports (assets/blender/glb/*.glb) into public/models/ with meshopt.
# Keeps named nodes (prayer wheels spin by name), keeps materials and vertex colors,
# and never simplifies: the low-poly shapes are already on budget.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p public/models
for src in "${@:-assets/blender/glb/*.glb}"; do
  for f in $src; do
    out="public/models/$(basename "$f")"
    npx gltf-transform optimize "$f" "$out" \
      --compress meshopt --simplify false --join false --flatten false \
      --palette false --instance false --texture-compress false >/dev/null
    printf "%-28s %7.1f KB -> %6.1f KB\n" "$(basename "$f")" "$(($(stat -c%s "$f")))e-3" "$(($(stat -c%s "$out")))e-3"
  done
done
# The animation library keeps only the clips the game uses.
if [ -f public/models/anims.glb ]; then node tools/prune_anims.mjs public/models/anims.glb; fi
