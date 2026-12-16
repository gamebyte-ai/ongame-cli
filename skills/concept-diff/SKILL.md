---
name: concept-diff
description: After a game's concept is approved and before calling a screen done — compare each live screen with its concept element by element, with layout never auto-aligned, level-specific content masked, and special checks for text style, asset edges and cuts, single objects per state, stacked labels, numbers painted into art and a dead carousel. Fix every finding, then run it again.
---

Read and apply [the mandatory game rules](../game-design/game-rules.md) for every build and later change.

Use it on every screen that has an approved concept picture, after each change to that screen. One whole-screen
score hides the faults a player sees, so compare one element at a time. A whole-screen score also lets a 48 px
misplaced window pass when the tool slides the picture to fit. Layout is never slid here.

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

## 1. Capture fairly

- Capture the live screen at the concept's aspect ratio when you can (a 9:19.5 phone for a phone concept).
- Capture it still. Pause tweens and particles, or wait until the screen is idle. Then take two captures 300 ms
  apart and run `motion A B --expect still`. `MOVING` means the capture is mid-animation, so take it again.
- Capture each state you compare (idle, pressed, selected, placed) as its own picture. Compare the same state on
  both sides.

## 2. Layout: `screen`, never slid

- Give one `--box` per element group: the HUD, each window, the board, the tray, the bottom bar.
- `--anchor` says where the screen grows on a taller phone: `top` for a top HUD, `bottom` for a bottom bar,
  `center` for a centred window. Run the tool once per anchor group.
- The **layout** score compares the box where the layout puts it. The tool also measures the best-fitting shift
  and prints it. More than 3 px off is `LAYOUT_SHIFT`: move the element in code, never re-crop the
  picture to make it fit.
- The **style** score is taken after that shift. Use it only for colour and look, never as a layout pass.
  Below 80% fixed UI it is `STYLE_MISMATCH`: an element is missing or drawn differently. Find which with `text`,
  `edges` or `object`.

## 3. Level-specific content: `--mask`

Some content changes with the level or the player: board pieces, a Hard badge, coins, score, lives, level number
and user name. Mask each with `--mask why=x0,y0,x1,y1`. The page shows masked areas in blue.
- **fixed UI** scores leave the masks out. Hold them to the concept.
- **full** scores keep the masks in. Read them, but do not chase them.
- A masked element still has a look. Compare it on its own with `text`, `edges` or `object`, against a concept of
  the same state (for example, a Hard level against the Hard concept). Mask only what truly varies. Never mask a
  fault away.

## 4. Text style: `text`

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

## 5. Asset edges and cuts: `edges` and `clip`

`edges` places the live element by colour, then compares only its edges, so colour cannot hide a moved line:
- `LINE_MISSING`, `LINE_MOVED`, `LINE_EXTRA`: one straight frame line (a pill border, a 9-slice seam) is missing,
  moved or added. Re-cut the frame from the concept, or fix the 9-slice insets.
- `EDGE_SHIFT`: the element's lines sit 2+ px off inside the element. The asset is cut or scaled differently.
- `CUT_<side>`: a side lacks the concept's edges. The asset is cut there, or something is drawn over it. Re-cut it
  with padding, widen its mask, or fix the draw order (a coin under its pill).

`clip` reads asset files with alpha. `CLIPPED_ASSET` means visible pixels touch the file's border, so the art was
cut when it was cropped or generated. Re-cut it from the source with transparent padding, or regenerate it.

## 6. One object, per state: `object`

For beads, tiles, gems and pieces, compare one object at a time. Give one `--pair` per state:
`name=CONCEPT_BOX@LIVE_BOX`. The live box only needs to be close: the tool scales it to the concept's size and
centres it. Each side becomes 128x128 on the page. The report reads from the centre out: highlight, inner body,
body, outer body, rim, edge. `OBJECT_RING` names the ring and the change. `HIGHLIGHT_MOVED` means the shine sits
elsewhere. Fix the object's art or its shader, then compare every state again. Two states of one colour must
differ the way the concept's two states differ.

## 7. Stacked labels, painted numbers and a dead carousel

- **A label drawn twice, or a live number over a number painted into the art,** looks like a changed value in
  pixels. On every screen you compare, run `text-overlap.js` in the page (`page.evaluate`). It returns 2 lists:
  - `stacked`: two visible Pixi texts on one spot. Remove the extra label. A deliberate shadow copy of the same
    text is fine. Say so in your report.
  - `onArt`: each text drawn on textured art (a sprite, a 9-slice), with the art's name and the text's `box` in
    screenshot pixels. A number painted into art has no text node. An empty `stacked` list never clears it
    ([visual-quality.md](../game-design/visual-quality.md), "Limits").
- **Check every `onArt` label with its labels hidden.** Capture the screen. Run `__liveTexts.hide()` in the page,
  wait two frames and capture again. Run `__liveTexts.show()`. Then run `labels SHOWN HIDDEN` with one
  `--box "NAME=BOX"` per `onArt` entry, and open the page.
  - A letter or number in a hidden crop is painted into the art. Remove it from the art; the live label shows the
    value.
  - `NOT_HIDDEN` means the box did not change. Open the art file that `onArt` names. A number painted in it is
    the fault. Otherwise the hide missed the label: capture again.
- **A carousel or a scrolling row** must move. Capture it, swipe it with real input, wait 500 ms, and capture it
  again. Then run `motion BEFORE AFTER --box ... --expect moving`. `STATIC` means the swipe did nothing. Fix the
  input handler or the ticker. Also count the page dots against the concept on the `screen` page.

## 8. Done means

Each element's page has been opened and read. Every finding is fixed or named as level-specific. The fixed-UI
layout scores show no `LAYOUT_SHIFT` and no `STYLE_MISMATCH`. Put the pages in the report beside the concept.
