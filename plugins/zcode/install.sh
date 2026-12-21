#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 0 ]]; then
  printf 'Usage: %s\n' "$0" >&2
  exit 2
fi

exec "$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)/install.sh" zcode
