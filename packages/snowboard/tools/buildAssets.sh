#!/usr/bin/env bash
set -euo pipefail

package_dir="$(cd "$(dirname "$0")/.." && pwd)"
scripts="$package_dir/blender/scripts"
out="$package_dir/blender/out"
blender="${BLENDER:-blender}"

export PYTHONDONTWRITEBYTECODE=1
mkdir -p "$out/renders" "$package_dir/public/models"
"$blender" --background --factory-startup --python-exit-code 1 \
  --python "$scripts/build_rider.py" -- "$out"
"$blender" --background --python-exit-code 1 "$out/rider.blend" \
  --python "$scripts/render_turnaround.py" -- "$out/renders"
node "$package_dir/tools/optimize.ts" "$out/rider.raw.glb" "$package_dir/public/models/rider.glb"
node "$package_dir/tools/writeLock.ts"
node "$package_dir/tools/checkAssets.ts"
