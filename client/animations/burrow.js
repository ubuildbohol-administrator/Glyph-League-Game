// The Deepmaw, drawn in code: a ridge of heaving earth while it tunnels, then an
// armoured head reared out of a trench of body humps once it breaks the surface.
// Drawing only; the simulation decides when it surfaces.
import { sin, cos, clamp, ease, PI, TAU, CX, CY } from '../../engine/math.js';
import { WHITE } from '../paint.js';

const SOIL = '#8a5a34',
  CLOD = '#a8743f',
  DARK = '#26140b',
  PLATE = '#74401f',
  EDGE = '#d98b4a',
  EYE = '#ffe86b',
  BONE = '#ecd9b0',
  SEAM = '#ff8a3d',
  INK = '#170a04',
  MAW = '#ff5a2e';
const rand = (a, b) => a + Math.random() * (b - a);

// Unit vector toward the mage, the way the worm is travelling.
export function heading(u) {
  const dx = CX - u.x,
    dy = CY - u.y,
    d = Math.hypot(dx, dy) || 1;
  return [dx / d, dy / d];
}

// Underground: a travelling ridge of cracked soil with clods bouncing on it.
export function drawTunnel(p, u, t) {
  const w = u.size,
    heave = 1 + .14 * sin(t * 15 + u.phase),
    x = u.x,
    y = u.y + w * .3;
  p.oval(x, y + 6, w * .42 * heave, w * .12, '#0006');
  const g = p.c.createRadialGradient(x, y - 8, 2, x, y, w * .4);
  g.addColorStop(0, CLOD);
  g.addColorStop(.55, SOIL);
  g.addColorStop(1, DARK + '00');
  p.oval(x, y - 3 * heave, w * .4 * heave, w * .16 * heave, g);
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 + u.phase;
    p.line([x + cos(a) * w * .1, y + sin(a) * w * .04, x + cos(a + .35) * w * .26, y + sin(a + .35) * w * .1, x + cos(a) * w * .44, y + sin(a) * w * .17], '#1c1109', 1.7);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * 2.39 + u.phase,
      rr = w * (.06 + .028 * i),
      hop = Math.abs(sin(t * 12 + i * 1.7)) * (6 + i);
    p.diamond(x + cos(a) * rr, y - 5 + sin(a) * rr * .38 - hop, 4 + i % 3 * 2, 3 + i % 2 * 2.5, i % 2 ? SOIL : CLOD);
  }
}

// x, y is the head's ground point. rise 0..1 lifts the head out of the earth.
export function drawWorm(p, x, y, size, dir, t, rise = 1, white = 0) {
  const w = size * 1.45,
    paint = col => white ? WHITE : col,
    [hx, hy] = dir,
    side = hx >= 0 ? 1 : -1,
    open = .5 + .5 * sin(t * 6.5),
    lift = w * .36 * rise,
    shell = (x0, y0, r) => white ? WHITE : p.linear(x0, y0 - r, x0, y0 + r, EDGE, PLATE, DARK),
    // One armour plate: shaded fill, ink outline and a glint, like the painted cast.
    piece = (cx, cy, rx, ry) => {
      p.oval(cx, cy, rx, ry, shell(cx, cy, ry));
      if (white) return;
      p.oval(cx, cy, rx, ry, INK, 2.6);
      p.oval(cx - rx * .3, cy - ry * .45, rx * .32, ry * .18, '#ffe2b066');
    };
  p.c.save();
  if (white) p.alpha(white);
  // Body humps arch out of the trench behind the head, each with bone spikes and a glowing seam.
  const humps = [];
  for (let k = 3; k >= 1; k--) {
    const d = w * .28 * k,
      r = w * (.15 - k * .018),
      arch = r * (.8 + .4 * sin(t * 7 - k * 1.25)) * rise;
    humps.push([x - hx * d, y - hy * d * .9, r, arch]);
  }
  humps.sort((a, b) => a[1] - b[1]);
  for (const [cx, cy, r, arch] of humps) {
    const top = cy - arch * .45 - arch * .75 - r * .2;
    if (!white) p.oval(cx, cy + 3, r * 1.5, r * .38, '#0008');
    for (const j of [-.35, .35]) p.line([cx + j * r - r * .13, top + r * .25, cx + j * r, top - r * .45, cx + j * r + r * .13, top + r * .25], paint(BONE), 0, true);
    piece(cx, cy - arch * .45, r, arch * .75 + r * .2);
    if (!white) {
      p.oval(cx, cy - arch * .45, r * .82, arch * .6 + r * .15, SEAM, 1.6, PI * 1.15, PI * 1.85);
      p.glow(cx, cy - arch * .6, r * .9, SEAM, .25);
    }
    p.oval(cx, cy, r * 1.3, r * .36, paint(SOIL));
    if (!white) p.oval(cx, cy - r * .08, r * 1.08, r * .2, CLOD);
  }
  // Neck: overlapping armour rings curving up out of the burrow mouth.
  const nx = x - hx * w * .13,
    ny = y - hy * w * .11,
    hx0 = x,
    hy0 = y - lift;
  p.oval(nx, ny + 2, w * .17, w * .06, paint(SOIL));
  for (let i = 0; i <= 5; i++) {
    const k = i / 5,
      cx = (1 - k) ** 2 * nx + 2 * (1 - k) * k * (x + side * w * .05) + k * k * hx0,
      cy = (1 - k) ** 2 * ny + 2 * (1 - k) * k * (y - lift * .2) + k * k * hy0,
      r = w * (.13 - .03 * k);
    piece(cx, cy, r, r * .92);
    if (!white) {
      p.oval(cx, cy, r * .98, r * .9, '#1a0c06', 1.8, PI * .1, PI * .9);
      p.oval(cx, cy, r * .7, r * .65, SEAM + 'aa', 1.2, PI * 1.2, PI * 1.8);
    }
  }
  // Armoured head: crest spikes, three eyes and a round maw ringed with teeth between hooked mandibles.
  const hr = w * .17;
  p.group(hx0, hy0, side * .12 * (1 - rise * .4));
  if (!white) p.glow(side * hr * .6, 0, hr * 2, MAW, .45 * open);
  for (let i = 0; i < 3; i++) {
    const bx = -side * hr * (.1 + i * .32),
      by = -hr * (.78 - i * .12);
    p.line([bx - hr * .14, by + hr * .1, bx - side * hr * .2, by - hr * (.55 - i * .1), bx + hr * .14, by + hr * .1], paint(BONE), 0, true);
  }
  piece(0, 0, hr * 1.15, hr * .95);
  const mx = side * hr * .62,
    mr = hr * .5 * (.7 + .3 * open);
  for (const v of [-1, 1]) {
    const reach = hr * (1.05 + .25 * open),
      spread = hr * (.25 + .45 * open);
    const hook = [mx - side * hr * .1, v * mr * .9, mx + side * reach * .55, v * (spread + hr * .25), mx + side * reach, v * spread * .55, mx + side * reach * .7, v * spread * .5, mx + side * hr * .2, v * mr * .55];
    p.line(hook, white ? WHITE : p.linear(mx, 0, mx + side * reach, 0, '#9c8358', BONE, '#fff6dd'), 0, true);
    if (!white) p.line(hook, INK, 2.2, false, true);
  }
  if (!white) {
    p.oval(mx, 0, mr * .75, mr, '#2a0404');
    p.glow(mx, 0, mr * 1.4, MAW, .8 * open);
    p.oval(mx, 0, mr * .4, mr * .55, MAW);
    for (let i = 0; i < 10; i++) {
      const a = i * TAU / 10,
        ex = mx + cos(a) * mr * .72,
        ey = sin(a) * mr * .95,
        ix = mx + cos(a) * mr * .38,
        iy = sin(a) * mr * .5;
      p.line([ex - sin(a) * 3, ey + cos(a) * 3, ix, iy, ex + sin(a) * 3, ey - cos(a) * 3], BONE, 0, true);
    }
    p.oval(0, 0, hr * 1.1, hr * .9, '#1a0c06', 2, PI * .15, PI * .85);
    p.oval(-side * hr * .1, -hr * .1, hr * .8, hr * .6, SEAM + '99', 1.4, PI * 1.15, PI * 1.85);
    for (let i = 0; i < 3; i++) {
      const ex = side * hr * (.1 + i * .16),
        ey = -hr * (.52 - i * .06);
      p.oval(ex, ey, hr * .13, hr * .1, INK);
      p.oval(ex, ey, hr * .09, hr * .07, EYE);
      p.glow(ex, ey, hr * .5, EYE, .7);
    }
  }
  p.end();
  p.c.restore();
}

// Breaking the surface: the ground caves in and earth sprays upward.
export function erupt(p, u) {
  const w = u.size,
    x = u.x,
    y = u.y + w * .3;
  p.stain(x, y, w * .42, '#1a0f07', .25);
  for (let i = 0; i < (p.opts.low ? 10 : 30); i++) {
    const a = rand(0, TAU),
      s = rand(90, 420);
    p.gore.push({
      kind: 'chunk',
      x,
      y,
      z: w * rand(.05, .3),
      vx: cos(a) * s,
      vy: sin(a) * s * .5,
      vz: rand(380, 900),
      size: rand(4, 11),
      angle: rand(0, PI),
      spin: rand(-14, 14),
      col: i % 3 ? SOIL : CLOD,
      age: 0,
      life: rand(1.6, 2.4)
    });
  }
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10;
    p.puff(x + cos(a) * w * .25, y + sin(a) * w * .1, cos(a) * 240, sin(a) * 100, w * .15, '#9a7350');
  }
  p.emit('ring', x, y, CLOD, .5, {
    radius: w * 1.1
  });
  p.shake = Math.max(p.shake, 7);
}

// Soil turned over behind a tunnelling worm, and the odd clod thrown up.
export function furrow(p, u, dt) {
  u.dig = (u.dig ?? 0) - dt;
  if (u.dig > 0) return;
  u.dig = .06;
  const y = u.y + u.size * .3;
  p.stain(u.x + rand(-6, 6), y, rand(10, 16), DARK);
  if (Math.random() < .35) p.puff(u.x, y, rand(-40, 40), rand(-15, 15), u.size * .16, '#8d6a49');
  if (Math.random() < .5) p.gore.push({
    kind: 'chunk',
    x: u.x + rand(-12, 12),
    y,
    z: 4,
    vx: rand(-90, 90),
    vy: rand(-30, 30),
    vz: rand(160, 380),
    size: rand(3, 6),
    angle: 0,
    spin: rand(-10, 10),
    col: CLOD,
    age: 0,
    life: 1.2
  });
}

// A dead Deepmaw slumps back toward the earth and fades.
export function wormCorpse(p, b) {
  const u = b.u,
    k = clamp((b.life - b.age) / (b.life * .45)),
    rise = Math.max(.05, b.falling ? 1 - ease(b.age / .5) : 1),
    dir = heading(u);
  p.fade(k, () => {
    drawWorm(p, b.x, b.y + u.size * .3, u.size, dir, b.age * .4, rise);
    if (u.fxFlash > 0) drawWorm(p, b.x, b.y + u.size * .3, u.size, dir, b.age * .4, rise, clamp(u.fxFlash / .2));
  });
}

// Bestiary picture: the page's security policy blocks data URLs, so draw straight into a canvas.
export function portrait(canvas, Painter) {
  const p = new Painter(canvas.getContext('2d'), {}, { low: false });
  p.c.scale(canvas.width / 200, canvas.height / 200);
  drawWorm(p, 120, 150, 210, [-.88, .47], 1.1);
}
