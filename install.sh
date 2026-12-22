#!/usr/bin/env bash
set -euo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
home="$HOME/.paseo"
mkdir -p "$home/plugins"
paseo_args=(--home "$home")

# Every plugin in this checkout, with the directory it lives in and its runtime ID.
# The two submodules are pinned to upstream forks; others are maintained here.
plugin_directories=(
  deepseek-harness
  math-renderer
  zcode
  agent-activity
  attention-span
  jira
)

usage() {
  cat <<'EOF'
Usage: ./install.sh [-n|--dry-run] [--help] [plugin ...]

Installs plugins from this checkout into the Paseo home ($HOME/.paseo) without
replacing existing installations. With no plugin names, installs every plugin
listed below.

Plugins:
  deepseek-harness   ID deepseek-harness
  math-renderer      ID math-renderer
  zcode              ID paseo-plugin-zcode
  agent-activity     ID readable-agent-activity (retired, still installable)
  attention-span     ID attention-span (submodule)
  jira               ID paseo-jira (submodule)

Options:
  -n, --dry-run   Print the Paseo command each plugin would use, install nothing
  -h, --help      Show this help

Running and disabled plugin IDs are left as they are. A failed ID must be
repaired or removed before it is retried. Each new installation is staged under
$HOME/.paseo/plugins so its prepared files stay where the plugin expects them.
EOF
}

plugin_directory() {
  case "$1" in
    deepseek-harness | math-renderer | zcode | agent-activity | attention-span | jira) printf '%s\n' "$1" ;;
    *) return 1 ;;
  esac
}

plugin_name() {
  case "$1" in
    deepseek-harness) printf 'DeepSeek Harness\n' ;;
    math-renderer) printf 'Math Renderer\n' ;;
    zcode) printf 'ZCode\n' ;;
    agent-activity) printf 'Readable Agent Activity\n' ;;
    attention-span) printf 'Attention Span\n' ;;
    jira) printf 'Jira\n' ;;
  esac
}

plugin_id() {
  case "$1" in
    deepseek-harness) printf 'deepseek-harness\n' ;;
    math-renderer) printf 'math-renderer\n' ;;
    zcode) printf 'paseo-plugin-zcode\n' ;;
    agent-activity) printf 'readable-agent-activity\n' ;;
    attention-span) printf 'attention-span\n' ;;
    jira) printf 'paseo-jira\n' ;;
  esac
}

# Reads the declared manifest ID, so a renamed plugin fails here rather than in Paseo.
manifest_id() {
  node -e '
    const fs = require("node:fs");
    try {
      const manifest = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
      if (typeof manifest.id !== "string" || manifest.id === "") throw new Error("paseo-plugin.json has no id");
      process.stdout.write(manifest.id);
    } catch (error) {
      console.error(error.message);
      process.exit(2);
    }
  ' "$1"
}

# Prints the `dependencies` and `scripts.postinstall` facts install.sh needs from a manifest.
manifest_facts() {
  node -e '
    const fs = require("node:fs");
    try {
      const manifest = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
      process.stdout.write(`${Object.keys(manifest.dependencies ?? {}).length > 0 ? 1 : 0} ${typeof manifest.scripts?.postinstall === "string" ? 1 : 0}`);
    } catch (error) {
      console.error(error.message);
      process.exit(2);
    }
  ' "$1"
}

# Prints 0 when the ID is installed and running or disabled, 1 when it is free,
# and 2 with a message when it needs repair first.
plugin_state() {
  local id="$1"

  local listing
  listing="$(paseo "${paseo_args[@]}" plugin ls --json)"
  node -e '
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
  ' "$id" <<<"$listing"
}

# Runs the preparation a plugin needs before Paseo evaluates it. Each command runs
# inside the staging directory: npm misreads a lockfile when handed --prefix.
prepare_plugin() {
  local directory="$1"
  local staging="$2"

  local facts
  facts="$(manifest_facts "$staging/package.json")" || return 2
  local has_dependencies="${facts% *}" has_postinstall="${facts#* }"

  if [[ "$has_dependencies" == "1" ]]; then
    local install_args=(ci --omit=dev --ignore-scripts --no-audit --no-fund)
    if [[ "$directory" == "deepseek-harness" ]]; then
      install_args+=(--legacy-peer-deps)
    fi
    (cd "$staging" && npm "${install_args[@]}") || return 2
  fi

  if [[ "$has_postinstall" == "1" && "$directory" == "zcode" ]]; then
    (cd "$staging" && node scripts/patch-zcode-acp.mjs)
  fi
}

install_plugin() {
  local directory="$1"
  local id
  id="$(plugin_id "$directory")"

  local manifest="$root/plugins/$directory/paseo-plugin.json"
  if [[ ! -f "$manifest" ]]; then
    printf '%s: missing %s; run ./scripts/setup-submodules.sh for submodules\n' "$id" "$manifest" >&2
    return 2
  fi
  local declared
  declared="$(manifest_id "$manifest")" || return 2
  if [[ "$declared" != "$id" ]]; then
    printf '%s: paseo-plugin.json declares id %s, but install.sh expects %s\n' "$directory" "$declared" "$id" >&2
    return 2
  fi

  local status
  if plugin_state "$id"; then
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

  if [[ "$dry_run" == "1" ]]; then
    printf 'Would install %s from %s:\n' "$id" "$root/plugins/$directory"
    printf '  rsync -a --exclude=node_modules --exclude=dist-plugin --exclude=.git --exclude=.pi %s/ <staging>/\n' \
      "$root/plugins/$directory"
    printf '  paseo --home %s plugin install <staging> --id %s\n' "$home" "$id"
    return
  fi

  mkdir -p "$home/plugins/$id"
  local installation
  installation="$(mktemp -d "$home/plugins/$id/.install.XXXXXX")"
  local staging="$installation/checkout"
  # Keep the staging copy only if Paseo accepts it; a failure leaves no half-install behind.
  if ! { mkdir "$staging" &&
    rsync -a --exclude=node_modules --exclude=dist-plugin --exclude=.git --exclude=.pi \
      "$root/plugins/$directory/" "$staging/" &&
    prepare_plugin "$directory" "$staging" &&
    paseo "${paseo_args[@]}" plugin install "$staging" --id "$id"; }; then
    rm -rf "$installation"
    return 1
  fi
}

dry_run=0
selected=()
for argument in "$@"; do
  case "$argument" in
    -h | --help)
      usage
      exit 0
      ;;
    -n | --dry-run) dry_run=1 ;;
    *)
      if ! directory="$(plugin_directory "$argument")"; then
        printf 'Unknown plugin: %s\n\n' "$argument" >&2
        usage >&2
        exit 2
      fi
      selected+=("$directory")
      ;;
  esac
done

if [[ ${#selected[@]} -eq 0 ]]; then
  selected=("${plugin_directories[@]}")
fi

for directory in "${selected[@]}"; do
  install_plugin "$directory"
done
