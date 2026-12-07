#!/usr/bin/env bash
set -euo pipefail

site="${1:?Usage: build-pages.sh <output-directory>}"
assets="$site/assets/mustard-notes"
bundle=packages/mustard-notes/dist

npm run build:embed
mkdir -p "$assets"
cp -R docs/. "$site/"
cp "$bundle"/*.js "$bundle"/*.css "$bundle/LICENSE" "$assets/"
