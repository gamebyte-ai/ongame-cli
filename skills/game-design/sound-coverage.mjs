#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Counts the objects and actions of a game that have no sound. Rules: skills/game-design/sound.md.
export const MIN_OBJECT_SOUNDS = 2;
const object = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const requireValue = (condition, message) => { if (!condition) throw new TypeError(message); };
const named = (list, label) => {
  requireValue(Array.isArray(list), `${label}: expected an array`);
  list.forEach((entry, i) => requireValue(object(entry) && typeof entry.name === 'string' && entry.name.trim(),
    `${label}[${i}].name: expected a nonempty string`));
  return list;
};

// An action may name one sound id or a list of them (footsteps per ground). Anything but a string is no id.
const ids = (value) => (Array.isArray(value) ? value : [value]).filter((id) => typeof id === 'string');
const uniq = (value) => [...new Set(ids(value))];

/**
 * `coverage` is audio/coverage.json: { objects: [{ name, sounds: [id] }], actions: [{ name, sound: id | [id] }],
 * music: { menu: id, play: id } | { none: reason } }. `manifest` is audio/manifest.json: [{ id, kind, path, silent? }].
 * A sound counts only when its id is a manifest row with a materialized path that is not silent. Music slots need
 * kind 'music' rows; object and action sounds need other rows. An object sound counts as its own only when no other
 * object, action or music slot uses it.
 */
export function checkSoundCoverage(coverage, manifest) {
  requireValue(object(coverage), 'coverage: expected an object');
  requireValue(Array.isArray(manifest), 'manifest: expected an array of rows');
  const sfx = new Set();
  const music = new Set();
  const seen = new Set();
  manifest.forEach((row, i) => {
    if (!object(row) || typeof row.id !== 'string') return;
    requireValue(!seen.has(row.id), `manifest: duplicate id ${row.id}`);
    seen.add(row.id);
    requireValue(row.silent === undefined || typeof row.silent === 'boolean', `manifest[${i}].silent: expected true or false`);
    if (!row.silent && typeof row.path === 'string' && row.path.trim()) (row.kind === 'music' ? music : sfx).add(row.id);
  });

  const objects = named(coverage.objects, 'objects');
  const actions = named(coverage.actions, 'actions');
  requireValue(objects.length > 0, 'objects: list every object the player touches or moves');
  requireValue(actions.length > 0, 'actions: list every action: walking, objects that move, level transitions');
  const tracks = coverage.music;
  requireValue(object(tracks), 'music: expected { menu, play } or { none: reason }');

  const uses = new Map();
  const use = (list) => list.forEach((id) => uses.set(id, (uses.get(id) ?? 0) + 1));
  objects.forEach((o) => use(uniq(o.sounds)));
  actions.forEach((a) => use(uniq(a.sound)));
  use(uniq([tracks.menu, tracks.play]));

  const thinObjects = objects
    .map((o) => ({ name: o.name, have: uniq(o.sounds).filter((id) => sfx.has(id) && uses.get(id) === 1).length }))
    .filter((o) => o.have < MIN_OBJECT_SOUNDS)
    .map((o) => `${o.name} has ${o.have} of ${MIN_OBJECT_SOUNDS} sounds`);
  const silentActions = actions.flatMap((a) => {
    const listed = ids(a.sound);
    const missing = listed.filter((id) => !sfx.has(id));
    if (missing.length === listed.length) return [`${a.name} has no sound`];
    return missing.length ? [`${a.name} misses ${missing.join(', ')}`] : [];
  });

  const noMusic = typeof tracks.none === 'string' && tracks.none.trim();
  const missingMusic = noMusic ? [] : ['menu', 'play'].filter((slot) => !music.has(tracks[slot])).map((slot) => `no ${slot} music`);
  if (!noMusic && music.has(tracks.menu) && tracks.menu === tracks.play) missingMusic.push('menu and play use the same track');

  const problems = [...thinObjects, ...silentActions, ...missingMusic];
  return {
    ok: problems.length === 0,
    uncovered: problems.length,
    objects: objects.length,
    actions: actions.length,
    problems,
  };
}

// This block runs only when the file is the command, not when it is imported. Compare real paths: through a
// symlinked folder argv[1] and import.meta.url differ.
const realPath = (p) => { try { return realpathSync(p); } catch { return p; } };
if (process.argv[1] && realPath(process.argv[1]) === realPath(fileURLToPath(import.meta.url))) {
  try {
    requireValue(process.argv.length === 3, 'usage: node sound-coverage.mjs <gameDir>');
    const read = (name) => JSON.parse(readFileSync(join(process.argv[2], 'audio', name), 'utf8'));
    const result = checkSoundCoverage(read('coverage.json'), read('manifest.json'));
    for (const problem of result.problems) console.error(`FAIL ${problem}`);
    console.log(`${result.ok ? 'PASS' : 'FAIL'} sound coverage: ${result.uncovered} uncovered, `
      + `${result.objects} objects and ${result.actions} actions checked`);
    process.exitCode = result.ok ? 0 : 1;
  } catch (error) {
    console.error(`ERROR sound coverage: ${error.message}`);
    process.exitCode = 2;
  }
}
