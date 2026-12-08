#!/bin/bash
# Gera vendor/three.js: só as partes do three.js que o render3d.js usa (+ GLTFLoader), minificado.
# Rodar de novo ao usar algo novo do THREE no render3d.js. Precisa de node/npm (baixa three e esbuild).
set -e
cd "$(dirname "$0")/.."
VER=${THREE_VERSION:-0.187.0}
TMP=$(mktemp -d)
NAMES=$(grep -o 'THREE\.[A-Za-z0-9_]*' render3d.js | sed 's/THREE\.//' | sort -u | grep -v -E '^(GLTFLoader|mergeGeometries)$' | paste -sd, -)
( cd "$TMP" && npm init -y >/dev/null && npm i --silent three@$VER esbuild >/dev/null )
cat > "$TMP/entry.js" <<JS
export { $NAMES } from "three";
export { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
export { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
JS
"$TMP/node_modules/.bin/esbuild" "$TMP/entry.js" --bundle --format=esm --minify --legal-comments=eof \
  --outfile=vendor/three.js --log-level=warning
cp "$TMP/node_modules/three/LICENSE" vendor/three-LICENSE.txt
rm -rf "$TMP"
ls -la vendor/three.js
