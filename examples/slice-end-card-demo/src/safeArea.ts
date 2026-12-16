/**
 * The device's unsafe margins, in CSS pixels, read from the values index.html publishes.
 *
 * Why this exists as a function rather than a note in a document: the HUD is drawn into a canvas, so CSS padding
 * cannot inset it — every screen has to apply the margin itself, and a rule each screen re-implements is a rule
 * that drifts within a week. One symbol, read by everyone.
 *
 * The rule it serves: a full-cover screen (victory, defeat, continue-for-an-ad, out of energy, reward, pause)
 * must reach the real edges of the device — under the notch, under the home indicator, into the rounded corners.
 * Stopped short, it leaves a band of the game visible around itself and reads as a box pasted over the screen
 * rather than part of it. In a session-loop game that card is the screen the player sees most.
 *
 * And the half that keeps it from backfiring: BACKDROPS bleed, CONTENT does not. The plate, the dim and the
 * confetti go to the edge; the title, the score line, the buttons and any character stay inside these insets.
 * Bleeding the card as one piece trades a cosmetic band for an unpressable button.
 */
export interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const readPx = (style: CSSStyleDeclaration, name: string): number => {
  const raw = style.getPropertyValue(name).trim();
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Call this from `onResize` — the insets change with orientation, and on some devices they arrive a frame or two
 * after load, so a value captured once at startup is not the value the player is looking at.
 *
 * All zeroes is a legitimate answer (a desktop browser, or a phone without a notch). It is ALSO what you get when
 * `viewport-fit=cover` is missing from the viewport meta, which is why that tag is commented as load-bearing in
 * index.html: without it the browser insets the page itself, these variables report 0, and layout code written
 * against them does nothing at all while looking correct.
 */
export function getSafeInsets(): SafeInsets {
  if (typeof window === 'undefined') return { top: 0, right: 0, bottom: 0, left: 0 };
  const style = window.getComputedStyle(document.documentElement);
  return {
    top: readPx(style, '--safe-top'),
    right: readPx(style, '--safe-right'),
    bottom: readPx(style, '--safe-bottom'),
    left: readPx(style, '--safe-left'),
  };
}

/**
 * The rectangle content may occupy, in the same CSS-pixel space as the insets: use it to place anything read or
 * touched. Backdrops ignore it on purpose and cover the full canvas.
 */
export function getContentRect(viewportWidth: number, viewportHeight: number) {
  const s = getSafeInsets();
  return {
    x: s.left,
    y: s.top,
    width: Math.max(0, viewportWidth - s.left - s.right),
    height: Math.max(0, viewportHeight - s.top - s.bottom),
  };
}
