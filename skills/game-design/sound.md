# Sound coverage and music

Apply these rules to every game and every later change that adds an object, an action or a screen.
A small sound tells the player what happened better than a fine picture. A placing tap, a footstep and
a door sound make the world feel real. A game with five sounds in total feels empty.

## 1. Every object the player touches has its own sounds

- Give every interactive object at least 2 sounds of its own: one when it is picked up, tapped or
  started, and one when it lands, is put down or finishes.
  Example: a burger gets `burger-pick` (a soft lift) and `burger-place` (a small soft thud on the plate).
- Name the object's material in each sound text. A wooden crate knocks; a glass jar clinks.
- Two objects of different materials never share a sound.

## 2. Movement and transitions have sounds

- Walking gets footsteps that match the ground: grass, wood, stone or sand.
- Every object that moves on its own gets a movement sound: a slide, a roll or a whoosh.
- Every level transition gets a sound: a door, a gate, a page turn or a swoosh that fits the theme.

## 3. Count what has no sound

List every interactive object and every action in `audio/coverage.json`:

```json
{
  "objects": [{ "name": "burger", "sounds": ["burger-pick", "burger-place"] }],
  "actions": [{ "name": "walk", "sound": "step-wood" }, { "name": "level transition", "sound": "door-open" }],
  "music": { "menu": "music-menu", "play": "music-play" }
}
```

Each id is a row of `audio/manifest.json`. Then run:

```
node <pluginRoot>/skills/game-design/sound-coverage.mjs <gameDir>
```

It prints `PASS sound coverage: 0 uncovered` or lists each object with fewer than 2 sounds, each
action with no sound and each missing music track.

- A sound counts only when its manifest row has a materialized `path` and is not silent. Before
  generation every sound is missing: that is the "before" count.
- An object sound counts as its own only when no other object, action or music slot uses it.
- Music slots need `kind: "music"` rows. Object and action sounds need other rows.
- An action may list several ids, for example footsteps per ground: `"sound": ["step-grass", "step-wood"]`.
  Each one must be made. A list entry that is not an id, such as `null`, stops the check with an error.
- An object's `sounds` is always a list of ids, never a single string.
- Under `"music": { "none": "<reason>" }` any leftover `menu` or `play` id is ignored.
- `actions` may not be empty. A game with no walking, moving objects or levels still lists its
  start or restart.
Make the missing sounds and run it again. Report the uncovered count before and after.

## 4. Menu music and play music

- Every game gets 2 looping background tracks by default: one for the menu and one for play.
  Leave music out only when the design says so; then write `"music": { "none": "<reason>" }`.
- Build each track's text from the game's theme, setting and pace: name the world, 2 or 3
  instruments that belong to it, the tempo in BPM and the mood.
  The menu track is calmer. The play track follows the core loop's pace.
- Ask for steady energy from start to end, with no intro and no fade-out, so the track can loop.
- The menu track plays on the menu and result screens. The play track plays during play.
  Switch with a short fade: stop the old track with a fade-out, then start the new one with a fade-in.
