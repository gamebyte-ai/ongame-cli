// The whole trick. Nothing in this sky is simulated: no spark remembers where it was a frame
// ago. Put in the seconds since the burst and out comes its place, so time can stop, jump or
// run backwards.
//
// Air slows a spark down with the square of its speed. On its own, that has an exact answer:
// a logarithm. A spark leaves fast, loses half its speed almost at once and then creeps on.
// Falling from rest through the same air has an exact answer as well. Adding the two up is a
// shortcut, because a spark that still flies outward feels more drag on its way down, too. It
// falls about as if gravity were 60% as strong. tools/check-flight.mjs compares the formula with
// a step-by-step simulation.
export const flight = `
uniform float speed;         // how fast sparks leave the shell, in metres per second
uniform float carry;         // how far one flies until the air has taken 63% of its speed, in metres
uniform float drag, gravity; // two of the layers, from 0 (off) to 1 (on)

float flown(float t) {
  float slowed = carry * log(1. + speed * t / carry);
  // Without air a spark keeps its speed. A real burst at that speed would be gone at once, so this
  // one is slower.
  return mix(speed * .34 * t, slowed, drag);
}
float fallen(float t) { return gravity * carry * log(cosh(t * sqrt(.6 * 9.81 / carry))); }`;
// The same two lines for code that doesn't run on the graphics chip.
export const flown = (speed, carry, t) => carry * Math.log(1 + speed * t / carry);
export const fallen = (carry, t) => carry * Math.log(Math.cosh(t * Math.sqrt(.6 * 9.81 / carry)));
