#!/usr/bin/env bash
set -euo pipefail

package_dir="$(cd "$(dirname "$0")/.." && pwd)"
fixture="$package_dir/blender/out/fixture"
export PYTHONDONTWRITEBYTECODE=1
"${BLENDER:-blender}" --background --factory-startup --python-exit-code 1 \
  --python "$package_dir/blender/scripts/make_fixture.py" -- "$fixture"
bash "$package_dir/tools/buildGenerated.sh" "$fixture/rider.trellis.glb"
