"""Build the runtime TTF from its normalized vector source (requires fontTools)."""
from pathlib import Path
import json
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString

root = Path(__file__).resolve().parent
source = json.loads((root / "glyphs.json").read_text(encoding="utf-8"))
names = {c: f"uni{ord(c):04X}" if c != " " else "space" for c in source}
builder = FontBuilder(1000, isTTF=True)
builder.setupGlyphOrder([".notdef", *names.values()])
builder.setupCharacterMap({ord(c): n for c, n in names.items()})
glyphs, metrics = {}, {}
for c in [None, *source]:
    n = names[c] if c is not None else ".notdef"
    advance, commands = source[c] if c is not None else (500, [])
    p = TTGlyphPen(None)
    # Bitmap tracing returns opposite winding for counters. Reverse all
    # contours to the TrueType convention, preserving holes.
    q = Cu2QuPen(p, max_err=0.8, reverse_direction=True)
    for op, pts in commands:
        getattr(q, op)(*pts)
    g = p.glyph()
    glyphs[n] = g
    g.recalcBounds(glyphs)
    metrics[n] = (advance, g.xMin if g.numberOfContours else 0)
builder.setupGlyf(glyphs)
builder.setupHorizontalMetrics(metrics)
builder.setupHorizontalHeader(ascent=945, descent=-235)
builder.setupNameTable({"familyName": "OnGame Play", "styleName": "Black",
    "uniqueFontIdentifier": "onGame:OnGame Play Black:1.000",
    "fullName": "OnGame Play Black", "psName": "OnGamePlay-Black", "version": "Version 1.000"})
builder.setupOS2(sTypoAscender=945, sTypoDescender=-235, sTypoLineGap=0,
                 usWinAscent=945, usWinDescent=235, usWeightClass=900,
                 version=4, fsSelection=0xA0, sxHeight=530, sCapHeight=700)
builder.setupPost()
builder.font["head"].macStyle = 1
pairs = {"AV": -42, "AW": -30, "AT": -44, "AY": -52, "VA": -42,
         "WA": -30, "YA": -52, "LT": -36, "LV": -45, "LY": -55,
         "To": -38, "Ta": -34, "Te": -34, "Yo": -35, "Va": -30}
addOpenTypeFeaturesFromString(builder.font, "feature kern { " + " ".join(
    f"pos {names[a]} {names[b]} {value};" for (a,b),value in pairs.items()
) + " } kern;")
# Reproducible build (seconds since 1904-01-01).
builder.font["head"].created = builder.font["head"].modified = 3879705600
builder.font.recalcTimestamp = False
builder.save(root / "ongame-play-v1.ttf")
