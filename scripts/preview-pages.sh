#!/usr/bin/env bash
set -euo pipefail

site=$(mktemp -d "${TMPDIR:-/tmp}/mustard-pages.XXXXXX")
trap 'rm -rf -- "$site"' EXIT
bash scripts/build-pages.sh "$site"
vite preview --outDir "$site" --host 127.0.0.1 --strictPort "$@"
