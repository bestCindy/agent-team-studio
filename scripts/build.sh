#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
dist_root="$project_root/dist"

rm -rf "$dist_root"
mkdir -p "$dist_root/server" "$dist_root/.openai"
node "$project_root/scripts/runtime-core.mjs"
node "$project_root/scripts/embed.mjs"
node "$project_root/scripts/bundle.mjs"
if test -f "$project_root/.openai/hosting.json"; then
  cp "$project_root/.openai/hosting.json" "$dist_root/.openai/hosting.json"
else
  printf '%s\n' '{"d1":"DB"}' > "$dist_root/.openai/hosting.json"
fi

echo "Built $dist_root"
