#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
dist_root="$project_root/dist"

rm -rf "$dist_root"
mkdir -p "$dist_root/server"
node "$project_root/scripts/runtime-core.mjs"
node "$project_root/scripts/embed.mjs"
node "$project_root/scripts/bundle.mjs"
echo "Built $dist_root"
