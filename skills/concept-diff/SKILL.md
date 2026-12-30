---
name: concept-diff
description: Standard step for every game with an approved concept, web or Unity - run it without being asked. Before building the UI kit, measure the concept's buttons, panels, bottom menu, ribbons, letters, icons and coins and build the shared parts from those numbers. Before calling a screen done, compare it with its concept element by element on zoomed parts, skip what the concept draws wrong, fix every finding and compare again.
---

Read and apply [the mandatory game rules](../game-design/game-rules.md) for every build and later change.

An approved concept starts this step by itself, in every engine. Do not ask first; it is not extra polish.
1. **Before the UI kit or any UI asset:** measure the parts (section 1) and build from the numbers.
2. **After each change to a screen with a concept:** compare it (sections 2-9). A whole-screen score or a small
   side-by-side hides the faults a player sees, so compare one element at a time. A small text, colour or
   number edit on `/make-game`'s fast path needs only its one screenshot.

The approved concept outranks a starter kit's skin, the default font and stock coin art. Keep the kit's behaviour.

## 1. Measure the parts before you build them

Crop each part from the full-size concept and enlarge it 4x or more. Read colours and sizes from the pixels, not by
eye. Write sizes as a share of the part's height, so they hold at any resolution. Put the numbers in
`docs/ART_DIRECTION.md` under "UI parts":

| part | measure |
|---|---|
| button | gradient stops top to bottom; top shine (height, edge, strength); glints (place, size); lower lip; rim width and colours; corner radius |
| panel | frame thickness; the two tones of its edge; inner highlight; paper colour and fade; corner radius and ornament |
| bottom menu | frame line (width, colours); the S-curve from the bar into the active tab (start, height, both radii); bar fade |
| ribbon | fold shape and shade; tail cut; shine; edge line; text curve |
| font | letter shapes, weight, width, slant, outline, shadow |
| icons and coins | outline width and colour; light direction; shine shape; shading steps; colour count |

- Build each part once as a shared component or 9-slice, then use it on every screen. All ribbons share one style.
- **Font:** make the letters from the concept. A near font is a mismatch. If you cannot make one, say so.
- **Icons and coins:** one outline and one light style for the whole set. Redraw any coin, chest, bag or stock icon in
  another style, anchored to a concept crop (`skills/asset-anchor/SKILL.md`).

**Skip what the concept draws wrong.** A concept picture can hold mistakes. Do not copy these:
- an active tab drawn differently on one screen: use one active tab shape for all tabs;
- a value that changes in play, such as coins, level or name: mask it (section 4);
- a layout fault, such as an overlap, a cut element, uneven spacing or a button out of reach.

List each skipped fault in the same file with one reason. A finding caused only by a listed fault needs no fix; every
other finding on that element does. A fault you did not list is a mismatch to fix.

## 2. Run the tool

The boxes below are an example; measure each box on your own concept picture.

```sh
D=<this skill's dir>
python3 $D/concept_diff.py screen CONCEPT LIVE --out screen.png --anchor top \
  --box hud=0,0,756,150 --box board=120,250,640,800 --box tabs=0,1170,756,1344 \
  --mask "board pieces=160,290,600,770" --mask "coins=560,60,690,110"
python3 $D/concept_diff.py text   CONCEPT LIVE --out level.png --box "level label=55,22,305,110"
python3 $D/concept_diff.py edges  CONCEPT LIVE --out coin.png  --box "coin pill=318,26,420,80"
python3 $D/concept_diff.py object CONCEPT LIVE --out bead.png \
  --pair "red idle=172,96,228,152@155,240,211,296" --pair "red placed=60,40,116,96@300,200,356,256"
python3 $D/concept_diff.py clip   public/assets/ui/*.png
python3 $D/concept_diff.py motion before-swipe.png after-swipe.png --box "carousel=0,330,573,418" --expect moving
python3 $D/concept_diff.py labels shown.png hidden.png --out labels.png --box "coin amount=598,1012,702,1050"
```

Each mode prints one line per finding and writes one page. Exit 0 means no finding, 1 means findings, 2 means bad
input. Boxes are `name=x0,y0,x1,y1` in concept pixels (`labels`: in the captures' pixels). The live capture is
scaled to the concept's width first.
Needs python3 with numpy and Pillow.

## 3. Capture fairly

- Unity: capture the Game view in play mode. The tool reads any picture.
- Capture the live screen at the concept's aspect ratio when you can (a 9:19.5 phone for a phone concept).
- Capture it still: pause tweens and particles, or wait until the screen is idle. Only run `motion A B --expect still`
  when a capture looks mid-animation; do not double-capture every screen by default.
- Capture each state you compare (idle, pressed, selected, placed) once and compare the same state on both sides.

## 4. Layout and masks: `screen`, never slid

- Give one `--box` per element group: the HUD, each window, the board, the tray, the bottom bar.
- `--anchor` says where the screen grows on a taller phone: `top` for a top HUD, `bottom` for a bottom bar,
  `center` for a centred window. Run the tool once per anchor group.
- The **layout** score compares the box where the layout puts it. The tool also measures the best-fitting shift
  and prints it. More than 3 px off is `LAYOUT_SHIFT`: move the element in code, never re-crop the
  picture to make it fit.
- The **style** score is taken after that shift. Use it only for colour and look, never as a layout pass.
  Below 80% fixed UI it is `STYLE_MISMATCH`: an element is missing or drawn differently. Find which with `text`,
  `edges` or `object`.

**Level-specific content: `--mask`.** Some content changes with the level or the player: board pieces, a Hard badge,
coins, score, lives, level number and user name. Mask each with
`--mask why=x0,y0,x1,y1`. The page shows masked areas in blue.
- **fixed UI** scores leave the masks out. Hold them to the concept.
- **full** scores keep the masks in. Read them, but do not chase them.
- A masked element still has a look. Compare it on its own with `text`, `edges` or `object`, against a concept of
  the same state (for example, a Hard level against the Hard concept). Mask only what truly varies. Never mask a
  fault away.

## 5. Text style: `text`

Draw the box so its border crosses only the plate behind the text. Leave 6 px or more of plate between the letters
and the border: ink that reaches the outer 5 px is plate art (a shine stripe, a gloss band), not letters. The tool
aligns the live crop, then finds the letters on each side on its own. So a different value in the same style
(Level 1 against Level 12) is no finding.
It reports:
- `TEXT_MISSING` when live shows no letters in the box: the text is missing, or nearly its plate's colour.
- the letter fill colour in the top, middle and bottom third. `GRADIENT_MISSING` and `GRADIENT_EXTRA` compare the
  top-to-bottom lightness change.
- `TEXT_EDGE` for each 1-4 px ring inside the letter edge (outline) and outside it (shadow, glow).
- `PLATE_COLOUR` and `PLATE_SHINE` for the plate. A shine stripe the concept lacks shows up here.
Each line says how live differs: lighter or darker (L), greyer or more saturated (C), and hue in degrees. Change
that value in the text style or the plate art.

## 6. Asset edges and cuts: `edges` and `clip`

`edges` places the live element by colour, then compares only its edges, so colour cannot hide a moved line:
- `LINE_MISSING`, `LINE_MOVED`, `LINE_EXTRA`: one straight frame line (a pill border, a 9-slice seam) is missing,
  moved or added. Re-cut the frame from the concept, or fix the 9-slice insets.
- `EDGE_SHIFT`: the element's lines sit 2+ px off inside the element. The asset is cut or scaled differently.
- `CUT_<side>`: a side lacks the concept's edges. The asset is cut there, or something is drawn over it. Re-cut it
  with padding, widen its mask, or fix the draw order (a coin under its pill).

`clip` reads asset files with alpha. `CLIPPED_ASSET` means visible pixels touch the file's border, so the art was
cut when it was cropped or generated. Re-cut it from the source with transparent padding, or regenerate it.

## 7. One object, per state: `object`

For beads, tiles, gems and pieces, compare one object at a time. Give one `--pair` per state:
`name=CONCEPT_BOX@LIVE_BOX`. The live box only needs to be close: the tool scales it to the concept's size and
centres it. Each side becomes 128x128 on the page. The report reads from the centre out: highlight, inner body,
body, outer body, rim, edge. `OBJECT_RING` names the ring and the change. `HIGHLIGHT_MOVED` means the shine sits
elsewhere. Fix the object's art or its shader, then compare every state again. Two states of one colour must
differ the way the concept's two states differ.

## 8. Stacked labels, painted numbers and a dead carousel

- **Unity:** `text-overlap.js` reads Pixi only. List the active text components with their screen boxes through the
  Unity CLI (`skills/unity/SKILL.md`) and remove any extra label on the same spot. Then disable those texts, capture
  the Game view again, enable them, and use that capture as HIDDEN in the `labels` check below.
- On every Pixi screen you compare, run `text-overlap.js` in the page (`page.evaluate`). It returns 2 lists:
  - `stacked`: two visible Pixi texts on one spot. Remove the extra label (a deliberate shadow copy is fine).
  - `onArt`: each text drawn on textured art (a sprite or 9-slice), with the art's name and the text's `box` in
    screenshot pixels. A number painted into art has no text node, so an empty `stacked` list never clears it.
- **Check every `onArt` entry with live texts hidden.** When `onArt` is non-empty, capture the screen (or reuse the
  current live capture), run `__liveTexts.hide()` in the page, wait two frames and capture again, then run
  `__liveTexts.show()`. Run `labels SHOWN HIDDEN` once with one `--box "NAME=BOX"` per `onArt` entry, and open the
  page:
  - A letter or number in a hidden crop is painted into the art. Remove it from the art; the live label shows the value.
  - `NOT_HIDDEN` means the box did not change. Open the art file that `onArt` names (a painted number is the fault;
    otherwise the hide missed the label and needs another capture).
- **A carousel or a scrolling row** must move. When a screen has a carousel, capture it before and 500 ms after a real
  swipe and run `motion BEFORE AFTER --box ... --expect moving`. `STATIC` means the swipe did nothing.

## 9. Done means

Every part in the section 1 table was compared zoomed on each screen that shows it: `edges --zoom 4` for buttons,
panels, the bottom menu and ribbons, `text --zoom 4` for letters, `object` for icons and coins.
- **Box each corner, curve and ribbon fold alone too, with `--zoom 8`.** A box around the whole button passes a wrong
  corner radius, because the straight sides outweigh the corners.
- Open each page. Look at shine, corners, frame, curve, folds and letter shape. The numbers can pass while the
  drawing style is wrong.

Run one focused pass per concept-backed screen: fix every `LAYOUT_SHIFT` and `STYLE_MISMATCH` on fixed UI (plus any
`text`, `edges`/`clip`, or `object` finding), and re-verify only the screens you changed. Do not run repeated full
multi-mode sweeps on already clean screens.
