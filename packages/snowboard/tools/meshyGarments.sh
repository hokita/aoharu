#!/usr/bin/env bash
set -euo pipefail

package_dir="$(cd "$(dirname "$0")/.." && pwd)"
meshy="$package_dir/blender/meshy"

export PYTHONDONTWRITEBYTECODE=1
"${BLENDER:-blender}" --background --factory-startup --python-exit-code 1 \
  --python "$package_dir/blender/scripts/garments_meshy.py" -- \
  "$meshy/source/character.rigged.glb" "$meshy/source/character.mesh.glb" \
  "$meshy/raw/v2/character.retexture.glb" "$meshy/raw/v2/hair.glb" \
  "$meshy/source/garments.glb" "$meshy/palette.samples.json"
