const TAU = Math.PI * 2,
  sin = Math.sin,
  cos = Math.cos,
  PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t,
  ease = t => 1 - (1 - clamp(t)) ** 3;
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
const CX = 800,
  CY = 442;
function rng(seed) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  };
}
export { TAU, sin, cos, PI, clamp, mix, ease, smooth, CX, CY, rng };
