#!/usr/bin/env bash
set -euo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
home="$HOME/.paseo"
mkdir -p "$home/plugins"
paseo_args=(--home "$home")

install_plugin() {
  local directory="$1"
  local id="$2"

  local listing status
  listing="$(paseo "${paseo_args[@]}" plugin ls --json)"
  if node -e '
    const fs = require("node:fs");
    try {
      const input = fs.readFileSync(0, "utf8");
      const start = input.search(/^\[/m);
      const end = input.lastIndexOf("]");
      if (start === -1 || end < start) throw new Error("Paseo returned no plugin list");
      const plugins = JSON.parse(input.slice(start, end + 1));
      const plugin = plugins.find((plugin) => plugin.id === process.argv[1]);
      if (plugin?.status === "running" || plugin?.status === "disabled") process.exit(0);
      if (plugin?.status === "failed") {
        console.error(`${plugin.id} is configured but failed; repair or remove it before retrying`);
        process.exit(2);
      }
      if (plugin) {
        console.error(`${plugin.id} has unknown status ${plugin.status}; inspect it before retrying`);
        process.exit(2);
      }
      process.exit(1);
    } catch (error) {
      console.error(error.message);
      process.exit(2);
    }
  ' "$id" <<<"$listing"; then
    status=0
  else
    status=$?
  fi
  case "$status" in
    0)
      printf 'Skipping %s: already configured\n' "$id"
      return
      ;;
    1) ;;
    *) return "$status" ;;
  esac

  local installation staging
  mkdir -p "$home/plugins/$id"
  installation="$(mktemp -d "$home/plugins/$id/.install.XXXXXX")"
  staging="$installation/checkout"
  mkdir "$staging"
  rsync -a --exclude=node_modules --exclude=dist-plugin --exclude=.git --exclude=.pi "$root/plugins/$directory/" "$staging/"

  case "$id" in
    deepseek-harness)
      npm ci --prefix "$staging" --omit=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
      ;;
    paseo-plugin-zcode)
      npm ci --prefix "$staging" --omit=dev --ignore-scripts --no-audit --no-fund
      node "$staging/scripts/patch-zcode-acp.mjs"
      ;;
  esac

  paseo "${paseo_args[@]}" plugin install "$staging" --id "$id"
}

if [[ $# -gt 0 ]]; then
  for plugin in "$@"; do
    case "$plugin" in
      deepseek-harness) install_plugin deepseek-harness deepseek-harness ;;
      zcode) install_plugin zcode paseo-plugin-zcode ;;
      *) printf 'Unknown plugin: %s\n' "$plugin" >&2; exit 2 ;;
    esac
  done
else
  install_plugin deepseek-harness deepseek-harness
  install_plugin zcode paseo-plugin-zcode
fi
