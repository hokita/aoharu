#!/usr/bin/env bash
set -euo pipefail

package_dir="$(cd "$(dirname "$0")/.." && pwd)"
blender="${BLENDER:-blender}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

export PYTHONDONTWRITEBYTECODE=1
for run in first second; do
  "$blender" --background --factory-startup --python-exit-code 1 \
    --python "$package_dir/blender/scripts/build_rider.py" -- "$work/$run" >/dev/null
done
if cmp -s "$work/first/rider.raw.glb" "$work/second/rider.raw.glb"; then
  echo "rider.raw.glb: two builds are byte-identical"
else
  echo "rider.raw.glb: two builds differ" >&2
  exit 1
fi
