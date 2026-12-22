#!/usr/bin/env bash
# Fill in submodules (currently plugins/attention-span) for an existing clone.
# A plain `git submodule update --init` leaves each submodule on the commit this
# repository records, which is what CI and `git status` expect.
set -euo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

if [[ ! -f .gitmodules ]]; then
  echo "No submodules are configured." >&2
  exit 1
fi

git submodule sync --recursive
git submodule update --init --recursive
git submodule status --recursive
