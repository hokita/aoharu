#!/usr/bin/env bash
set -euo pipefail

package_dir="$(cd "$(dirname "$0")/.." && pwd)"
scripts="$package_dir/blender/scripts"
out="$package_dir/blender/out/generated"
blender="${BLENDER:-blender}"
source_glb="${1:-$package_dir/blender/generated/rider.trellis.glb}"

export PYTHONDONTWRITEBYTECODE=1
"$blender" --background --factory-startup --python-exit-code 1 \
  --python "$scripts/build_generated.py" -- "$source_glb" "$out"
node "$package_dir/tools/optimize.ts" "$out/rider.raw.glb" "$out/rider.glb"
node "$package_dir/tools/checkGlb.ts" rider "$out/rider.glb"
"$blender" --background --python-exit-code 1 "$out/rider.blend" \
  --python "$scripts/render_compare.py" -- "$out/renders"
