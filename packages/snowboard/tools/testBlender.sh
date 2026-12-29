#!/usr/bin/env bash
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1
cd "$(dirname "$0")/.."
"${BLENDER:-blender}" -b --factory-startup --python-exit-code 1 --python blender/tests/run.py -- "${1:-test_*.py}"
