// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at https://mozilla.org/MPL/2.0/.
//! Upstream's `terrain_micro` surfaces go on forever and never repeat. This grows a patch one overlap too
//! wide and joins the two copies of the overlap along the path where they differ least, so the patch tiles.
use mapsynth::{field::Field, material::Material, terrain_micro::{look, TerrainMicroKind as Kind, TerrainMicroParams}};

/// Colour, then height as a share of the relief, then roughness.
type Texel = [f32; 5];

/// The surfaces: engine kind, group in the list, metres per tile. `WindSand` is left out: its long ripples
/// cannot meet at the join, so the seam shows.
pub const SURFACES: [(Kind, &str, f32); 3] = [
    (Kind::CrackedPlaya, "ground", 1.5),
    (Kind::GravelAlluvium, "ground", 0.8),
    (Kind::FissuredBasalt, "rock", 2.0),
];

/// Grow `kind` at `n` x `n`; seed 0 keeps the engine's own seed.
pub fn grow(kind: Kind, size_m: f32, n: usize, seed: u32) -> Material {
    let mut params = TerrainMicroParams::preset(kind);
    if seed != 0 {
        params.seed = seed;
    }
    let (px, wide) = (size_m / n as f32, n + n / 4);
    let at = |i: usize| (i as f32 + 0.5) * px;
    let patch: Vec<Texel> = (0..wide * wide)
        .map(|i| {
            let s = look(kind, [at(i % wide), at(i / wide)], px, &params);
            [s.albedo[0], s.albedo[1], s.albedo[2], s.height / params.relief_m, s.rough]
        })
        .collect();
    // Join left to right, turn, join again, turn back.
    let half = turn(&join(&patch, wide, n, false), n);
    let t = turn(&join(&half, wide, n, true), n);
    Material {
        n,
        size_m,
        albedo: t.iter().map(|c| [c[0], c[1], c[2]]).collect(),
        height: Field { n, d: t.iter().map(|c| c[3] * params.relief_m).collect() },
        rough: Field { n, d: t.iter().map(|c| c[4]).collect() },
    }
}

/// Swap rows and columns of a buffer `w` wide.
fn turn(src: &[Texel], w: usize) -> Vec<Texel> {
    let h = src.len() / w;
    (0..w * h).map(|i| src[(i % h) * w + i / h]).collect()
}

/// Shorten rows of `wide` to `n` texels that wrap. `closed`: the rows wrap too, so the path ends where it starts.
fn join(src: &[Texel], wide: usize, n: usize, closed: bool) -> Vec<Texel> {
    let (over, rows) = (wide - n, src.len() / wide);
    let cost = |x: usize, y: usize| -> f32 {
        let (a, b) = (&src[y * wide + x], &src[y * wide + x + n]);
        (0..5).map(|k| (a[k] - b[k]).powi(2)).sum::<f32>() + 1e-5
    };
    let path = |fixed: Option<usize>| -> Vec<usize> {
        let mut sum = vec![f32::INFINITY; over * rows];
        for y in 0..rows {
            for x in 4..over - 4 {
                let before = match (y, fixed) {
                    (0, Some(f)) if x != f => f32::INFINITY,
                    (0, _) => 0.0,
                    _ => (x - 1..=x + 1).map(|p| sum[(y - 1) * over + p]).fold(f32::INFINITY, f32::min),
                };
                sum[y * over + x] = before + cost(x, y);
            }
        }
        let best = |y: usize, r: std::ops::RangeInclusive<usize>| r.min_by(|a, b| sum[y * over + a].total_cmp(&sum[y * over + b])).unwrap();
        let mut cut = vec![0; rows];
        cut[rows - 1] = fixed.map_or_else(|| best(rows - 1, 1..=over - 2), |f| best(rows - 1, f - 1..=f + 1));
        for y in (0..rows - 1).rev() {
            cut[y] = best(y, cut[y + 1] - 1..=cut[y + 1] + 1);
        }
        cut
    };
    let mut cut = path(None);
    if closed {
        cut = path(Some(cut[0]));
    }
    (0..n * rows)
        .map(|i| {
            let (x, y) = (i % n, i / n);
            let a = src[y * wide + x];
            if x >= over {
                return a;
            }
            let b = src[y * wide + x + n];
            // Fade over 3 texels.
            let t = ((x as f32 - cut[y] as f32) / 3.0 + 0.5).clamp(0.0, 1.0);
            std::array::from_fn(|k| b[k] + (a[k] - b[k]) * t)
        })
        .collect()
}
