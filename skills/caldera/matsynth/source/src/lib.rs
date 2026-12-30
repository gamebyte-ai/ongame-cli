// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at https://mozilla.org/MPL/2.0/.
//! Matsynth behind four plain WebAssembly exports, so `matsynth.mjs` needs no Rust.
mod tile;

use mapsynth::{material::to_srgb, presets};
use std::{cell::RefCell, fmt::Write};

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

fn byte(v: f32) -> u8 {
    (v.clamp(0.0, 1.0) * 255.0 + 0.5) as u8
}

/// Room for a preset name of `len` bytes.
#[unsafe(no_mangle)]
pub extern "C" fn input(len: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|b| {
        *b = vec![0; len];
        b.as_mut_ptr()
    })
}

/// Where the last result starts.
#[unsafe(no_mangle)]
pub extern "C" fn output() -> *const u8 {
    OUTPUT.with_borrow(|b| b.as_ptr())
}

/// Every preset and tiled surface as `name group metres` lines. Returns the byte count.
#[unsafe(no_mangle)]
pub extern "C" fn list() -> usize {
    let mut text = String::new();
    for mut p in presets::all() {
        let meters = *p.size_m();
        let _ = writeln!(text, "{} {} {meters}", p.name, p.engine_name());
    }
    for (kind, group, meters) in tile::SURFACES {
        let _ = writeln!(text, "{} {group} {meters}", kind.name());
    }
    OUTPUT.with_borrow_mut(|o| {
        *o = text.into_bytes();
        o.len()
    })
}

/// Grow the preset or tiled surface named in `input` at `n` x `n`; seed 0 keeps its own seed. The output holds
/// n*n RGB colour (sRGB), n*n RGB normal (OpenGL +Y), then n*n RGB occlusion/roughness/metalness.
/// Returns the byte count, or 0 for an unknown name.
#[unsafe(no_mangle)]
pub extern "C" fn grow(n: usize, seed: u32) -> usize {
    let name = INPUT.with_borrow(|b| String::from_utf8_lossy(b).into_owned());
    let m = if let Some((kind, _, meters)) = tile::SURFACES.into_iter().find(|s| s.0.name() == name) {
        tile::grow(kind, meters, n, seed)
    } else {
        let Some(mut preset) = presets::get(&name) else { return 0 };
        if seed != 0 {
            *preset.seed() = u64::from(seed);
        }
        preset.grow(n)
    };
    let ao = m.ao();
    let mut out = Vec::with_capacity(n * n * 9);
    out.extend(m.albedo.iter().flat_map(|c| c.map(|v| byte(to_srgb(v)))));
    out.extend(m.normals().iter().flat_map(|v| v.map(|c| byte(c * 0.5 + 0.5))));
    out.extend((0..n * n).flat_map(|i| [byte(ao.d[i]), byte(m.rough.d[i]), 0]));
    OUTPUT.with_borrow_mut(|o| {
        *o = out;
        o.len()
    })
}
