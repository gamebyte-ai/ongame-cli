// Fills a grid with tiles so that every edge fits its neighbour: dungeons, caves, roads, rivers, islands, platforms.
// It works on names and turns only, so the same map drives Pixi sprites, Three.js blocks or a level file.
//
//   const make = tileMaker({
//     tiles: { grass: { edges: ['g', 'g', 'g', 'g'], weight: 4 }, road: { edges: ['r', 'g', 'r', 'g'] } },   // up, right, down, left
//   });
//   const map = make(12, 20, { seed: 7 });                 // map[y][x] = { tile, turn }, turn in quarter turns clockwise
//   make(12, 20, { seed: 7, fixed: [{ x: 5, y: 5, tile: 'road', turn: 1 }], edge: 'g' });
//
// Two tiles fit when their touching edges carry the same name. Returns null when no map was found in `tries`: loosen
// the tiles or the fixed cells. The same seed gives the same map. 50 x 50 cells took 55 ms on a server, so build a big map
// on the loading screen.
//
// Adapted to JavaScript from WaveFunctionCollapse (Model.cs, SimpleTiledModel.cs) by Maxim Gumin, MIT. See LICENSE.
// Left out: XML files, pictures, symmetry letters. Added: named edges, fixed cells, a border edge.

const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // up, right, down, left
const opposite = d => (d + 2) % 4;

function random(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The four edges of a tile after quarter turns, as it lies on the map.
const turned = (edges, turn) => edges.map((_, d) => edges[(d - turn + 4) % 4]);

export function tileMaker({ tiles }) {
  const states = [];
  for (const [tile, { edges, weight = 1, turns }] of Object.entries(tiles)) {
    if (edges?.length !== 4) throw new Error(`${tile} needs 4 edges: up, right, down, left`);
    if (!(weight > 0)) throw new Error(`${tile} needs a weight above 0`);
    // `turns` limits the quarter turns, for art that must stay upright: turns: [0].
    const seen = new Map();
    for (const turn of turns ?? [0, 1, 2, 3]) {
      const now = turned(edges, turn), key = turns ? turn : JSON.stringify(now);
      if (!seen.has(key)) seen.set(key, { tile, turn, edges: now });
    }
    for (const state of seen.values()) states.push({ ...state, weight: weight / seen.size });
  }
  const T = states.length;
  const logs = states.map(s => s.weight * Math.log(s.weight));
  const fits = DX.map((_, d) => states.map(a => states.flatMap((b, t) => (a.edges[d] === b.edges[opposite(d)] ? [t] : []))));

  return function make(width, height, { seed = 1, fixed = [], edge, wrap = false, tries = 20 } = {}) {
    const cells = width * height, rand = random(seed);
    const open = new Uint8Array(cells * T), support = new Int32Array(cells * T * 4);
    const count = new Int32Array(cells), sum = new Float64Array(cells), sumLog = new Float64Array(cells);
    let stack, broken;

    const neighbour = (i, d) => {
      let x = (i % width) + DX[d], y = Math.floor(i / width) + DY[d];
      if (wrap) { x = (x + width) % width; y = (y + height) % height; }
      return x < 0 || y < 0 || x >= width || y >= height ? -1 : x + y * width;
    };
    const ban = (i, t) => {
      if (!open[i * T + t]) return;
      open[i * T + t] = 0;
      stack.push(i, t);
      sum[i] -= states[t].weight;
      sumLog[i] -= logs[t];
      if (--count[i] === 0) broken = true;
    };
    const spread = () => {
      while (stack.length && !broken) {
        const t = stack.pop(), i = stack.pop();
        for (let d = 0; d < 4; d++) {
          const j = neighbour(i, d);
          if (j < 0) continue;
          for (const u of fits[d][t]) if (--support[(j * T + u) * 4 + d] === 0) ban(j, u);
        }
      }
      return !broken;
    };
    const keep = (i, allowed) => { for (let t = 0; t < T; t++) if (!allowed(states[t])) ban(i, t); };

    const start = () => {
      stack = [];
      broken = false;
      open.fill(1);
      count.fill(T);
      sum.fill(states.reduce((a, s) => a + s.weight, 0));
      sumLog.fill(logs.reduce((a, b) => a + b, 0));
      // support[cell, tile, d]: how many tiles in the cell on the side it came from still allow this tile.
      for (let i = 0; i < cells; i++) for (let t = 0; t < T; t++) for (let d = 0; d < 4; d++) {
        const ways = fits[opposite(d)][t].length;
        support[(i * T + t) * 4 + d] = ways;
        if (!ways && neighbour(i, opposite(d)) >= 0) ban(i, t);
      }
      if (edge !== undefined && !wrap) {
        for (let i = 0; i < cells; i++) for (let d = 0; d < 4; d++) if (neighbour(i, d) < 0) keep(i, s => s.edges[d] === edge);
      }
      for (const { x, y, tile, turn } of fixed) {
        if (!Object.hasOwn(tiles, tile)) throw new Error(`no tile called ${tile}`);
        // Without `turns`, a tile that looks the same after a turn keeps one state: compare edges, not turns.
        const edges = turn === undefined ? null : JSON.stringify(turned(tiles[tile].edges, turn));
        keep(x + y * width, s => s.tile === tile && (edges === null || (tiles[tile].turns ? s.turn === turn : JSON.stringify(s.edges) === edges)));
      }
      return spread();
    };

    for (let attempt = 0; attempt < tries; attempt++) {
      if (!start()) return null; // the fixed cells and the border contradict each other, so a new try cannot help
      for (;;) {
        // The cell with the least choice left goes first.
        let least = Infinity, cell = -1;
        for (let i = 0; i < cells; i++) {
          if (count[i] < 2) continue;
          const entropy = Math.log(sum[i]) - sumLog[i] / sum[i] + 1e-6 * rand();
          if (entropy < least) { least = entropy; cell = i; }
        }
        if (cell < 0) {
          return Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => {
            const at = (x + y * width) * T;
            const { tile, turn } = states[open.subarray(at, at + T).indexOf(1)];
            return { tile, turn };
          }));
        }
        let left = rand() * sum[cell], pick = -1;
        for (let t = 0; t < T && left >= 0; t++) if (open[cell * T + t]) { pick = t; left -= states[t].weight; }
        for (let t = 0; t < T; t++) if (t !== pick) ban(cell, t);
        if (!spread()) break;
      }
    }
    return null;
  };
}
