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

/**
 * `coverage` is audio/coverage.json: { objects: [{ name, sounds: [id] }], actions: [{ name, sound: id }],
 * music: { menu: id, play: id } | { none: reason } }. `manifest` is audio/manifest.json: [{ id, silent? }].
 * A sound counts only when its id is a manifest row that is not silent.
 */
export function checkSoundCoverage(coverage, manifest) {
  requireValue(object(coverage), 'coverage: expected an object');
  requireValue(Array.isArray(manifest), 'manifest: expected an array of rows');
  const byId = new Map(manifest.filter((row) => object(row) && !row.silent).map((row) => [row.id, row]));
  const made = new Set(byId.keys());
  const objects = named(coverage.objects, 'objects');
  const actions = named(coverage.actions, 'actions');
  requireValue(objects.length > 0, 'objects: list every object the player touches or moves');

  const thinObjects = objects
    .map((o) => ({ name: o.name, have: new Set((Array.isArray(o.sounds) ? o.sounds : []).filter((id) => made.has(id))).size }))
    .filter((o) => o.have < MIN_OBJECT_SOUNDS)
    .map((o) => `${o.name} has ${o.have} of ${MIN_OBJECT_SOUNDS} sounds`);
  const silentActions = actions.filter((a) => !made.has(a.sound)).map((a) => `${a.name} has no sound`);

  const music = coverage.music;
  requireValue(object(music), 'music: expected { menu, play } or { none: reason }');
  const noMusic = typeof music.none === 'string' && music.none.trim();
  const missingMusic = [];
  if (!noMusic) {
    for (const slot of ['menu', 'play']) {
      const row = byId.get(music[slot]);
      if (!row) missingMusic.push(`no ${slot} music`);
      else if (row.loop === false) missingMusic.push(`${slot} music is not loopable`);
    }
    if (made.has(music.menu) && music.menu === music.play) missingMusic.push('menu and play use the same track');
  }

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
