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
action with no sound and each missing music track. A silent row (generation failed) counts as missing.
Make the missing sounds and run it again. Report the uncovered count before and after.

## 4. Menu music, play music and smooth transitions

- Every game gets 2 looping background tracks by default: one for the menu and one for play.
  Leave music out only when the design says so; then write `"music": { "none": "<reason>" }`.
- Build each track's text from the game's theme, setting and pace: name the world, 2 or 3
  instruments that belong to it, the tempo in BPM and the mood.
  The menu track is calmer. The play track follows the core loop's pace.
- Ask for steady energy from start to end, with no intro and no fade-out, so the track can loop
  cleanly (30–60 s). Verify the loop seam has no audible click, pop or silence gap at wraparound;
  regenerate once if `meta.loop` comes back `false` or a seam is heard.
- **Smooth transitions (Cube Land reference, `com.rotatelab.cubeblast` 0.6.7):**
  - `music-menu` plays on the lobby / home screen (and stays playing while Shop or Settings modals
    are open from the lobby). `music-play` plays during gameplay.
  - Switch background tracks **only** on real Lobby ↔ Gameplay screen transitions, triggered at the
    visual transition midpoint.
  - Fade the outgoing track to 0 over `400–500 ms`, wait for the fade-out to finish, then fade the
    incoming track in over `400–500 ms` — or crossfade smoothly over `450–500 ms` across two music
    channels. Never call `stopMusic` and `playMusic` synchronously back-to-back on a single-channel
    player, which cancels the fade-out and produces an abrupt cut.
  - **Modal stability:** opening or closing Settings, Shop, Pause or an in-screen popup must never
    restart, stop or swap the active BGM.

## 5. End-card celebration and uninterrupted claim SFX

- **Never jump to `music-menu` while the level-win End Card is open or while the player is claiming
  coins.** Switching back to lobby music during celebration or claim breaks the climax.
- On a level win: gently duck `music-play` (to `15–25%` volume over `~300 ms` — in `gamelabs.js`, ramp
  `setMusicVolume` on a timer or ramp `musicGain.gain`, since `AudioService` has no built-in duck method)
  or fade it out (`stopMusic({ fadeOutMs: 450 })`), then play the celebratory end-card audio — win
  fanfare (`win`, `~2–3 s`, vol `~0.6`; Cube Land `Win_2.ogg` is `2.60 s` at `0.6`) layered with
  fireworks, confetti and star pops.
- On Claim / Continue coin collection, layer Cube Land's 3-beat coin cadence so excitement builds
  smoothly without harsh clipping:
  1. `coin-flow-start` — sparkle launch shimmer as coins lift off (moderate gain `~0.3`; Cube Land
     `CoinFlowStart.ogg` is `1.25 s` at `0.3`).
  2. `coin-flow-arrive` — short (`~90 ms`; Cube Land `CoinFlowArrive.ogg` is `0.089 s`) soft clink per
     arriving coin at low gain (`~0.10–0.15`; `CoinArrive.asset` is `0.1`) with subtle pitch stepping
     (`+0.05` buckets; `OneShotPitchIncrements = 0.05f` in `AudioManager.cs`) so rapid arrivals shimmer
     instead of distorting.
  3. `coin-collect` — warm payoff chime on the final arrival / tally lock (gain `~0.4`; `CoinCollect.asset`
     is `0.4`).
- **Preserve full SFX tails across screen transitions:** never cut active SFX channels when the player
  taps Claim, Continue or Next, or when a scene switches (in `gamelabs.js` `AudioService`, do not call
  `pauseAll()`, mute SFX gain, or manually `.stop()` active `AudioBufferSourceNode`s returned by
  `playSfx`; in Unity or custom audio managers, never invoke a bulk stop-all-SFX helper). Pool one-shot
  SFX channels and recycle a source only after `clipDuration / pitch` finishes so win fanfare and claim
  coin tails decay naturally across the transition. Fade in `music-menu` (when returning to lobby) or
  `music-play` (when entering the next level) only at the screen-transition midpoint (`400–500 ms`).

## 6. Independent Music and SFX toggles

- Persist `music` and `sfx` as **two independent settings** (`IsMusicEnabled` and `IsSoundEnabled`;
  in gamelabs.js web games, wire `new SettingsBinding({ audioFields: true })` so `music` and `sfx`
  map independently to `setMusicMute` and `setSfxMute` via `StorageService`).
- Turning SFX off must never mute or stop background music. Turning Music off must never mute SFX.
- Re-enabling Music fades in the active screen's track cleanly without restarting an already-running
  track.

## 7. Continuous actions get one loop, not repeated one-shots

Source: a maker rejected per-step engine sounds ("vın vın") and a background magnet hum (Nov-Dec 2026).

- **Applies when:** Sustained continuous actions and dense streams of rapidly arriving items. Skip
  for discrete tap, tile-step or turn-based actions where each step is meant to register as a beat.
- **Why (game goal):** A start-loop-stop envelope and soft pitch-stepped clinks keep long actions
  smooth and pleasant instead of mechanical or fatiguing, while leaving quiet room for music (use
  per-step ticks or a constant ambient bed only when rhythm, step counting or atmospheric drone is
  the game's goal).
- An action that lasts (dragging a car, a magnet pulling, a vacuum sucking, pouring sand) gets 3 rows:
  `<action>-start` (one-shot), `<action>-loop` (`loop: true`, steady, no pitch changes) and `<action>-stop`
  (one-shot). Start the loop when the action starts and stop it with a 100-200 ms fade when it ends.
- Never retrigger a one-shot on every step, cell or frame of a continuous action. Rapid identical one-shots
  sound mechanical and irritating.
- Many small items arriving close together (balls on a magnet, coins) use a short soft clink at low gain
  with small pitch steps, never a loud hit per item.
- No constant ambient hum under gameplay unless the design asks for one. Music already fills that space.
