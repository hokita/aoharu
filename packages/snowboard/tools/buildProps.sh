#!/usr/bin/env bash
set -euo pipefail

package_dir="$(cd "$(dirname "$0")/.." && pwd)"
scripts="$package_dir/blender/props/scripts"
out="$package_dir/blender/out"
blender="${BLENDER:-blender}"

export PYTHONDONTWRITEBYTECODE=1
mkdir -p "$out/renders" "$package_dir/public/models"
"$blender" --background --factory-startup --python-exit-code 1 \
  --python "$scripts/build_props.py" -- "$out"
"$blender" --background --factory-startup --python-exit-code 1 \
  --python "$scripts/render_props.py" -- "$out/renders"
node "$package_dir/tools/optimize.ts" "$out/props.raw.glb" "$package_dir/public/models/props.glb"
node "$package_dir/tools/optimize.ts" "$out/backdrop.raw.glb" "$package_dir/public/models/backdrop.glb"
node "$package_dir/tools/writePropsLock.ts"
node "$package_dir/tools/checkAssets.ts"
