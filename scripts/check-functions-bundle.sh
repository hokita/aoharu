#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT

cp "$root/functions/package.json" "$stage/package.json"
cp -R "$root/functions/lib" "$stage/lib"
cd "$stage"
npm install --omit=dev --no-audit --no-fund --loglevel=error
GCLOUD_PROJECT=demo-bundle-check node -e "require('./lib/index.js')"
echo "functions bundle loads from a clean npm install"
