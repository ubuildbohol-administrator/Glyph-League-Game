// Cinematic light for the arena: shafts of light, an out-of-focus foreground, lens flares and rim light.
// Each is a few drawImage calls of sprites rendered once, and each thins out or stops at lower detail.
import { sin, clamp } from '../../engine/math.js';

const shafts = {};

// A soft beam of light falling from above, tinted col, rendered once per colour.
function shaft(col) {
  if (shafts[col]) return shafts[col];
  const s = shafts[col] = document.createElement('canvas');
  s.width = 128;
  s.height = 512;
  const c = s.getContext('2d'),
    v = c.createLinearGradient(0, 0, 0, 512);
  v.addColorStop(0, col + 'e6');
  v.addColorStop(.5, col + '40');
  v.addColorStop(1, col + '00');
  c.fillStyle = v;
  c.beginPath();
  c.moveTo(46, 0);
  c.lineTo(82, 0);
  c.lineTo(128, 512);
  c.lineTo(0, 512);
  c.fill();
  // Feather the edges so the beam has no hard sides.
  const h = c.createLinearGradient(0, 0, 128, 0);
  h.addColorStop(0, '#0000');
  h.addColorStop(.5, '#000f');
  h.addColorStop(1, '#0000');
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = h;
  c.fillRect(0, 0, 128, 512);
  return s;
}

const TINT = ['#9fe8ff', '#ffb36b', '#caa2ff'];

// Three slow shafts of light fall across the arena floor.
export function godRays(p, t, lv) {
  if (!p.detail) return;
  const c = p.c,
    img = shaft(TINT[lv] ?? TINT[0]);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    c.save();
    c.globalAlpha = (.1 + .045 * sin(t * .4 + i * 2.1)) * (p.detail > 1 ? 1 : .7);
    c.translate(330 + i * 420 + sin(t * .11 + i) * 60, -60);
    c.rotate(.22 - i * .07);
    const w = 260 + 60 * i;
    c.drawImage(img, -w / 2, 0, w, 900);
    c.restore();
  }
  c.restore();
}

// Large soft motes drifting close to the camera, out of focus, framing the arena.
export function bokeh(p, t, lv) {
  const n = p.opts.low ? 0 : [0, 4, 8][p.detail ?? 2];
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1,
      x = 800 + side * (560 + 160 * sin(i * 3.7)) + sin(t * .09 + i) * 70,
      y = (i * 211 + t * (9 + i * 2)) % 1100 - 100,
      r = 40 + 26 * (i % 3);
    p.glow(x, y, r, TINT[lv] ?? TINT[0], .1 + .06 * sin(t * .7 + i));
  }
}

// A lens flare: a hot core and a long horizontal streak, like light through a cinema lens.
export function flare(p, x, y, col, k, r = 260) {
  if (k <= 0) return;
  p.glow(x, y, r, col, .85 * k, .045);
  p.glow(x, y, r * .45, col, .4 * k, .12);
  p.glow(x, y, r * .1, '#fffdf4', k);
}

// Magic light on a walker's bitmap: the side that faces the mage picks up a cool sheen from the seal.
export function rimLight(g, x, y, w, dx, dy) {
  const d = Math.hypot(dx, dy) || 1,
    near = clamp(1.25 - d / 700);
  if (near <= 0) return;
  const nx = dx / d,
    ny = dy / d,
    cy = y - w * .8,
    grad = g.createLinearGradient(x + nx * w * .9, cy + ny * w * .5, x - nx * w * .2, cy - ny * w * .1);
  grad.addColorStop(0, 'rgba(127,249,234,' + .34 * near + ')');
  grad.addColorStop(1, 'rgba(127,249,234,0)');
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = grad;
  g.fillRect(x - w * 1.6, y - w * 2.2, w * 3.2, w * 3);
  g.restore();
}
