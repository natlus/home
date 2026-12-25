#!/bin/sh
# Rebuilds src/assets/nice-shot.wasm. Needs Blood 0.0.20 and Homebrew's llvm@22 and lld@22.
set -eu
cd "$(dirname "$0")"
export PATH="$PATH:$HOME/.blood/bin:/opt/homebrew/opt/llvm@22/bin:/opt/homebrew/opt/lld@22/bin"
blood build . --release --opt z --target wasm32-unknown-unknown --emit cdylib -o ../src/assets/nice-shot.wasm
