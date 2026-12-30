# Mechanics that make a game fun

A menu for the design step. Pick 1 to 3 that serve this game's core loop, and leave the rest.

*Source: a public list of 20 game mechanics by Gogna (<https://x.com/gognaa/status/2137959034422776174>, December
2026): lessons rewritten in our own words and fitted to touch games.*

## How to choose

1. Write the core loop in one sentence. List the mechanics below that the game already has.
2. Pick 1 to 3 that make that loop better. If a mechanic needs a new screen, currency or control to work, it
   probably does not fit.
3. Write each pick in `docs/GAME_DESIGN.md`: the mechanic, why it fits this loop, its numbers, and how the design
   avoids its mistake.
4. Teach one pick at a time. In a game with levels, each pick gets its own level (`ui-ux-standards.md` section 8). In a
   game without levels, bring them in one by one during play.

**What always wins over this menu:**

- The user's request. For a faithful remake, add no mechanic without asking first.
- The coin rules in [economy.md](economy.md). A mechanic that pays coins goes into the economy plan before code.
- The fail screen, the rescue offer and the lives in [ui-ux-standards.md](ui-ux-standards.md) sections 1 and 7.
- The effect sizes and times in `skills/juice/SKILL.md`.

Every number here is a **starting guess**, never a measurement. Copy that label with the number and tune it in play.

## Mechanics that often fit our games

### 1. Risk against reward

- **Fits:** the player chooses a route, a target or an order, as in runners, puzzles and shooters.
- **Build:** keep a safe choice that can finish the level. Put the bonus right at the danger, and show both before
  the finger commits.
- **Start with:** the risky choice pays 2 times the safe one (try 1.5 to 3).
- **Avoid:** a bonus so large that nobody plays safe. A bigger coin bonus must also pass the economy check.

### 2. Bank or bet

- **Fits:** short rounds with a growing score, such as stacking, merging or endless runs.
- **Build:** show the unbanked pot near the action and a Bank button in thumb reach. A mistake empties the pot.
  The pot holds only what this round earned, never the player's saved or bought coins.
- **Start with:** each step adds 1.5 times the last one (try 1.3 to 2).
- **Avoid:** banking for the player. The choice is the fun.

### 3. Combo timer

- **Fits:** fast repeated actions, such as matching, slicing or clearing. Skip it in a calm game sold as relaxing.
- **Build:** each success refills a short timer and raises the multiplier. Draw the timer beside the action, since a
  finger hides what is under it. Pause it while input is locked by an animation.
- **Start with:** 2 seconds (try 1.2 to 3). Think-first puzzles need the longer end.
- **Avoid:** one safe move repeated forever. Make a repeat of the same move refill less.

### 4. Perfect timing

- **Fits:** one-tap actions with a visible moment, such as a drop, a jump, a kick or a cut.
- **Build:** an ordinary tap still works. A tap in a small window earns more, with its own flash and sound. Judge the
  tap by the time of the touch, not by the next drawn frame.
- **Start with:** a window of 120 ms in total (try 80 to 180) and 2 times the effect.
- **Avoid:** a hidden cue. The moment must also read with the sound off.

### 5. Pick one of three

- **Fits:** runs, waves or chapters where the player grows stronger.
- **Build:** stop play and show three large cards, each with one icon and one short line. One tap picks. Prefer
  upgrades that change how the player plays.
- **Start with:** a choice every 1 to 2 minutes of play (try 45 seconds to 3 minutes).
- **Avoid:** a card that is always right. Count the picks in a simulation and rework one that wins nearly every time.

### 6. Synergy

- **Fits:** games with several upgrades, boosters or pieces held together. It works well with number 5.
- **Build:** give each item one or two visible traits. Let some items act on a trait, so a pair does more than its
  sum. Show the link on the card before the pick.
- **Start with:** one item in three reacts to another (try 1 in 4 to 1 in 2).
- **Avoid:** flattening every strong pair. Keep a few wild ones, and check that no pair skips the level.

### 7. Enemy types that counter each other

- **Fits:** defence, battle and shooter games with more than one weapon, unit or colour.
- **Build:** three types in a circle, each strong against one and weak against another. Tell them apart by outline
  as well as colour, at phone size. Then mix them in one wave.
- **Start with:** the right answer does 1.5 times the damage (try 1.3 to 2).
- **Avoid:** a counter so strong that the match is over at the pick.

### 8. Warning before an attack

- **Fits:** any danger the player must dodge, block or outrun, including falling blocks and traps.
- **Build:** three beats: a clear warning, a quick hit, a pause in which the player can answer. Mark the danger area
  on the ground or board, clear of the thumbs.
- **Start with:** a warning of 0.7 seconds (try 0.5 to 1), then a pause of 0.8 seconds.
- **Avoid:** two dangers that look the same as they start. The player cannot learn either one.

### 9. Short power moment

- **Fits:** games where the player is under pressure most of the time.
- **Build:** a rare pickup turns the tables for a few seconds: what chased the player now runs, or every tap clears.
  Change the music, and show the time left before it ends.
- **Start with:** 6 seconds (try 4 to 10), with an end cue 2 seconds before it stops, at most once per level.
- **Avoid:** giving it often. Power that is always there stops feeling like power.

### 10. A real near miss on the fail screen

- **Fits:** every game that can be lost and can measure how far the player got.
- **Build:** the fail card shows one bar for this attempt, with marks for the player's record and the finish.
  It sits with the broken-heart art, above the rescue offer, and does not replace either.
- **Start with:** show the bar from 50% progress (try 40 to 70). Below that, show the best attempt only.
- **Avoid:** inventing or rounding up the progress. Read it from the real game state, and test that it matches.

### 11. Fast retry

- **Fits:** every game with short levels.
- **Build:** once the player leaves the fail card or taps `Retry`, reset the level in memory with no loading screen.
  Let a tap skip the fail animation. The fail card, the rescue offer and the life cost all stay.
- **Start with:** under 1 second from the tap to the first possible move.
- **Avoid:** a reset that leaves old state behind. Test that a retry starts exactly like a first try.

### 12. Surprise reward

- **Fits:** chests, daily gifts and bonus levels, on top of the normal win reward.
- **Build:** always give something, and sometimes something big. Count the opens, so a big one is sure to come. Keep
  the reveal short and let a tap skip it.
- **Start with:** a big reward 1 time in 20 (try 1 in 10 to 1 in 30), certain by the 30th open. The average must fit
  the economy plan.
- **Avoid:** selling it. Never charge real money for a surprise, directly or through coins that are sold.

### 13. Tension and rest

- **Fits:** every game with levels or waves.
- **Build:** draw the peaks and rests before building content. After a peak, give an easy level or a calm stretch with
  softer music. Let each main peak top the one before. `skills/level-design/SKILL.md` sets the real curve.
- **Start with:** 1 rest level after each hard one, or 10 to 20 calm seconds inside a long level.
- **Avoid:** pressure without a break. It soon feels flat, not exciting.

### 14. Hidden shortcut

- **Fits:** runners, mazes, racing and boards with more than one solution.
- **Build:** leave a small clue that can be seen on a phone, and ask for some skill to use it. Finding it saves time or
  moves, and is never needed to win.
- **Start with:** a saving of 10% (try 5 to 15), in 1 level out of 5.
- **Avoid:** hiding it so deep that nobody finds it. Check also that it does not skip a hard level.

### 15. Rules that react to each other

- **Fits:** puzzles and sandboxes with a few kinds of tile, element or piece.
- **Build:** write each rule once and apply it everywhere, such as "water puts out fire". Connect each new piece to at
  least 2 others. Rerun the solver or simulation with each new rule.
- **Start with:** 3 elements (try 2 to 4), added one at a time.
- **Avoid:** blocking a clever solution because it was not planned. Keep it unless it breaks the level or the economy.

## Mechanics that rarely fit

Use one only when the user asks for it or the core loop clearly needs it.

- **One resource with two uses:** needs a player who weighs a scarce bar in action play. Most of our games give each
  booster one clear job.
- **Shrinking play area:** made for many players on one large map. On a small phone board it mostly hides pieces.
- **Racing your own ghost:** good for a time-trial racer. Elsewhere, the best attempt in number 10 does the same job.
- **Help for the player who is behind:** needs rivals in one match. For a solo game, use a rest level instead.
- **A tool that opens old areas:** needs a world to walk back through, not a list of levels.
