#!/usr/bin/env bash
set -euo pipefail

package_dir="$(cd "$(dirname "$0")/.." && pwd)"
raw="${1:-$package_dir/blender/meshy/source}"
out="$package_dir/blender/out/meshy"
models="$package_dir/public/models/meshy"

export PYTHONDONTWRITEBYTECODE=1
"${BLENDER:-blender}" --background --factory-startup --python-exit-code 1 \
  --python "$package_dir/blender/scripts/build_meshy.py" -- "$raw" "$out"
mkdir -p "$models"
node "$package_dir/tools/optimize.ts" "$out/rider.raw.glb" "$models/rider.glb"
node "$package_dir/tools/optimize.ts" "$out/board.raw.glb" "$models/board.glb"
node "$package_dir/tools/checkGlb.ts" meshy-rider "$models/rider.glb"
node "$package_dir/tools/checkGlb.ts" board "$models/board.glb"
