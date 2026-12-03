#!/bin/sh
# Builds the new Stillwater into one HTML file: v2/dist/stillwater.html
set -e
cd "$(dirname "$0")"
mkdir -p dist
npx --prefix /home/claude/pt esbuild src/main.js --bundle --format=iife --minify --outfile=dist/sw.js
python3 - <<'P'
t = open('template.html').read()
js = open('dist/sw.js').read()
open('dist/stillwater.html', 'w').write(t.replace('<script>BUNDLE', '<script>' + js, 1))
P
