// Lists visible text objects that sit on top of each other in a running Pixi game: a value drawn twice, or a new
// label over an old one (a coin amount over a baked number). Pixels cannot tell that apart from a changed value; the
// scene can. Run it in the page on every screen you compare, e.g. with Playwright:
//
//   const overlaps = await page.evaluate(fs.readFileSync('skills/concept-diff/text-overlap.js', 'utf8'));
//
// It reads the app from globalThis.__PIXI_APP__ (the analytics package publishes it; else set it in main.ts).
// Returns [{ a, b, share }] where a and b are the two texts and share is how much of the smaller box the overlap
// covers (0-1). Two texts overlap when share > 0.3. An empty list means no stacked labels.
(() => {
  const app = globalThis.__PIXI_APP__;
  if (!app || !app.stage) throw new Error('text-overlap: globalThis.__PIXI_APP__ is not set');
  const texts = [];
  const walk = (o, alpha) => {
    if (!o || o.visible === false || o.renderable === false) return;
    const a = alpha * (o.alpha ?? 1);
    if (a <= 0.02) return;
    if (typeof o.text === 'string' && o.text.trim() && typeof o.getBounds === 'function') {
      const b = o.getBounds();
      if (b.width > 0 && b.height > 0) texts.push({ text: o.text, label: o.label || o.name || '', x: b.x, y: b.y, w: b.width, h: b.height });
    }
    for (const c of o.children || []) walk(c, a);
  };
  walk(app.stage, 1);
  const out = [];
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const p = texts[i], q = texts[j];
      const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
      const h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
      if (w <= 0 || h <= 0) continue;
      const share = (w * h) / Math.min(p.w * p.h, q.w * q.h);
      if (share > 0.3) out.push({ a: p, b: q, share: Math.round(share * 100) / 100 });
    }
  }
  return out;
})();
