#!/usr/bin/env bash
set -euo pipefail

package_dir="$(cd "$(dirname "$0")/.." && pwd)"
meshy="$package_dir/blender/meshy"

export PYTHONDONTWRITEBYTECODE=1
"${BLENDER:-blender}" --background --factory-startup --python-exit-code 1 \
  --python "$package_dir/blender/scripts/source_meshy.py" -- \
  "$meshy/raw/v2/character.glb" "$meshy/source/character.rigged.glb" "$meshy/source/character.mesh.glb"
