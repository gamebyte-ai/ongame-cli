// Finds visible Pixi labels that can hide a wrong value. Pixels cannot tell a label drawn twice, or a live number over
// a number painted into the art, from a changed value; the scene can, with one capture taken with the labels hidden.
// Run it in the page on every screen you compare, e.g. with Playwright:
//
//   const { stacked, onArt } = await page.evaluate(fs.readFileSync('skills/concept-diff/text-overlap.js', 'utf8'));
//
// It reads the app from globalThis.__PIXI_APP__ (the analytics package publishes it; else set it in main.ts).
// stacked: [{ a, b, share }] two texts on one spot; share is how much of the smaller box the overlap covers (0-1),
//   listed above 0.3. An empty list clears only text over text: a number painted into art has no text node.
// onArt: [{ text, label, box, art }] each text over textured art (a sprite, a 9-slice) by more than 0.3 of the smaller
//   box; art names those textures. Run __liveTexts.hide(), wait two frames, capture, run __liveTexts.show(), then read
//   each box on a `concept_diff.py labels SHOWN HIDDEN` page: a letter left in the hidden crop is baked into the art.
// box is "x0,y0,x1,y1" in the pixels of a full-page screenshot at the default device scale, ready for --box.
(() => {
  const app = globalThis.__PIXI_APP__;
  if (!app || !app.stage) throw new Error('text-overlap: globalThis.__PIXI_APP__ is not set');
  const r = (app.canvas || app.view).getBoundingClientRect();
  const k = r.width / app.screen.width, dpr = globalThis.devicePixelRatio || 1;
  const texts = [], nodes = [], arts = [];
  const bounds = (o) => {
    if (typeof o.getBounds !== 'function') return null;
    const { x, y, width: w, height: h } = o.getBounds();
    return w > 0 && h > 0 ? { x, y, w, h } : null;
  };
  const walk = (o, alpha) => {
    if (!o || o.visible === false || o.renderable === false) return;
    const a = alpha * (o.alpha ?? 1);
    if (a <= 0.02) return;
    if (typeof o.text === 'string') {  // a Pixi v7 Text also has a texture: it is never art
      const b = o.text.trim() && bounds(o);
      if (b) {
        const { x, y, w, h } = b;
        const box = [x, y, x + w, y + h].map((v, i) => Math.round((v * k + (i % 2 ? r.top : r.left)) * dpr));
        texts.push({ text: o.text, label: o.label || o.name || '', x, y, w, h, box: box.join(',') });
        nodes.push(o);
      }
    } else if (o.texture) {
      const b = bounds(o);
      const name = o.texture.label || o.texture.source?.label || o.label || o.name || 'unnamed sprite';
      if (b) arts.push({ name, ...b });
    }
    for (const c of o.children || []) walk(c, a);
  };
  walk(app.stage, 1);
  const share = (p, q) => {
    const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
    const h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
    return w > 0 && h > 0 ? (w * h) / Math.min(p.w * p.h, q.w * q.h) : 0;
  };
  const stacked = [], onArt = [];
  texts.forEach((p, i) => {
    for (const q of texts.slice(i + 1)) {
      const s = share(p, q);
      if (s > 0.3) stacked.push({ a: p, b: q, share: Math.round(s * 100) / 100 });
    }
    const art = arts.filter((q) => share(p, q) > 0.3).map((q) => q.name);
    if (art.length) onArt.push({ ...p, art });
  });
  globalThis.__liveTexts = {  // the found text nodes stay here, never in the returned data
    hide: () => nodes.forEach((n) => { n.visible = false; }),
    show: () => nodes.forEach((n) => { n.visible = true; }),
  };
  return { stacked, onArt };
})();
