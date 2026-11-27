#!/usr/bin/env bash
# يبني engine/ : حزمة المحرّك + ملفات onnxruntime-web + النموذج والمرجع من tilawa.dev
set -euo pipefail
cd "$(dirname "$0")"
ROOT=../..
npm install --no-audit --no-fund
npx esbuild entry.mjs --bundle --format=esm --minify --platform=browser --target=es2020 \
  --alias:onnxruntime-web/all=./node_modules/onnxruntime-web/dist/ort.wasm.bundle.min.mjs \
  --outfile=$ROOT/engine/tilawa.bundle.mjs
mkdir -p $ROOT/engine/runtime/ort/1.30.0 $ROOT/engine/models/spliced-clean-lite/1-int8 $ROOT/engine/reference
cp node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.{wasm,mjs} $ROOT/engine/runtime/ort/1.30.0/
B=https://tilawa.dev/v1
curl -fsSL -o $ROOT/engine/models/spliced-clean-lite/1-int8/model.onnx    $B/models/spliced-clean-lite/1-int8/model.onnx
curl -fsSL -o $ROOT/engine/models/spliced-clean-lite/1-int8/manifest.json $B/models/spliced-clean-lite/1-int8/manifest.json
curl -fsSL -o $ROOT/engine/reference/ref-v2.json                          $B/reference/ref-v2.json
echo "4974de78d3c35d2542e7a24d99b747e1160d6e31e366fb68492b74a789890f1b  $ROOT/engine/models/spliced-clean-lite/1-int8/model.onnx" | sha256sum -c -
echo "تم بناء المحرّك."
