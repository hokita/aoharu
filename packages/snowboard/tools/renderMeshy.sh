#!/usr/bin/env bash
set -euo pipefail

package_dir="$(cd "$(dirname "$0")/.." && pwd)"
out="$1"
rider="${2:-$package_dir/blender/out/meshy/rider.raw.glb}"
board="${3:-$package_dir/blender/out/meshy/board.raw.glb}"

export PYTHONDONTWRITEBYTECODE=1
"${BLENDER:-blender}" --background --factory-startup --python-exit-code 1 \
  --python "$package_dir/blender/scripts/render_meshy.py" -- "$rider" "$board" "$out"
