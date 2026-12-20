#!/usr/bin/env bash
# Builds the C++ engine to WebAssembly: wasm/xray.js + wasm/xray.wasm
set -euo pipefail
cd "$(dirname "$0")/.."          # project root
mkdir -p wasm
em++ c++/src/wasm_api.cpp \
  -std=c++17 -O2 -fexceptions \
  -I c++/include -I c++/third_party \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=node \
  -s EXPORTED_FUNCTIONS='["_analyze","_malloc","_free"]' \
  -s EXPORTED_RUNTIME_METHODS='["UTF8ToString","stringToUTF8","lengthBytesUTF8"]' \
  -s ALLOW_MEMORY_GROWTH=1 \
  -o wasm/xray.js
echo "Built wasm/xray.js and wasm/xray.wasm"
