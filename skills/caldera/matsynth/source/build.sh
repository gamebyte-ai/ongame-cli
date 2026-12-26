#!/bin/sh
# Maintainers only: rebuild ../matsynth.wasm. Needs git, Rust and the wasm32-unknown-unknown target.
# Works in a temporary folder and removes it.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp -R "$here/Cargo.toml" "$here/Cargo.lock" "$here/src" "$work/"
git clone -q https://github.com/xirtus/Matsynth "$work/upstream"
git -C "$work/upstream" checkout -q 43de6b6ff9ce85756360b4a750c2d28e41ec39f0
git -C "$work/upstream" apply "$here/wasm.patch"
export RUSTFLAGS="--remap-path-prefix=$work=. --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=cargo"
cd "$work"
cargo build --release --locked --target wasm32-unknown-unknown --target-dir "$work/target"
cp target/wasm32-unknown-unknown/release/matsynth_wasm.wasm "$here/../matsynth.wasm"
