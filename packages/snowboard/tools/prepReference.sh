#!/usr/bin/env bash
set -euo pipefail

package_dir="$(cd "$(dirname "$0")/.." && pwd)"
export PYTHONDONTWRITEBYTECODE=1
"${BLENDER:-blender}" --background --factory-startup --python-exit-code 1 \
  --python "$package_dir/blender/scripts/prep_reference.py" -- "$package_dir/blender/out/reference"
