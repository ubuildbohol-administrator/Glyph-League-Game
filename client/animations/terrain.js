// Geometry is evaluated in arena coordinates. Rim blocks have independent
// heights, shadows and front faces. Spell impacts send a wave along the rim.
import { sin, cos, TAU, PI, clamp, rng } from '../../engine/math.js';
const PALETTES = [{
  top: '#234457',
  side: '#102136',
  edge: '#51868e',
  seam: '#4df4ef'
}, {
  top: '#473035',
  side: '#231729',
  edge: '#805646',
  seam: '#ff752d'
}, {
  top: '#3e3462',
  side: '#191730',
  edge: '#8a79ac',
  seam: '#cb91ff'
}];
const roll = rng(483);
const fragments = Array.from({
  length: 80
}, () => ({
  x: roll() * 1600,
  y: roll() * 900,
  speed: .4 + roll() * .65,
  phase: roll() * TAU,
  size: 2 + roll() * 6
}));
function masonry(p, t, level, impact) {
  const palette = PALETTES[level];
  const n = 56,
    sector = TAU / n;
  const offset = sin(t * .25) * .011;
  const point = (a, r, z) => [799 + cos(a) * 615 * r, 425 + sin(a) * 338 * r - z];
  for (let i = 0; i < n; i++) {
    const a = i * sector + offset;
    const front = sin(a);
    const cycle = t * 1.45 - i * .45;
    const lift = ((1 + sin(cycle)) * .5) ** 3 * [7, 10, 19][level] + impact * 22 * (.5 + .5 * sin(cycle * 3));
    const r = 1 + .007 * sin(t + .51 * i);
    const b = a + sector * .957;
    const v1 = point(a, r - .032, lift),
      v2 = point(b, r - .032, lift),
      v3 = point(b, r + .022, lift),
      v4 = point(a, r + .022, lift);
    let z = lift * .75 + 5;
    const below = v => [v[0], v[1] + z];
    p.line([...v1, ...v2, ...below(v3), ...below(v4)], '#0309189a', 0, true);
    const [left, right] = front > 0 ? [v4, v3] : [v1, v2];
    p.line([...left, ...right, ...below(right), ...below(left)], palette.side, 0, true);
    p.line([...v1, ...v2, ...v3, ...v4], p.linear(...v1, ...v4, palette.top, palette.side), 0, true);
    p.line([...v4, ...v1, ...v2], palette.edge, 1.25);
    p.line([...v3, ...v4], palette.edge + '80', 1);
    const a2 = a + sector * .49,
      power = clamp(.42 + .43 * sin(cycle) + impact);
    const [x, y] = point(a2, r - .007, lift);
    if (i % 2 === 0) {
      p.group(x, y, a2 + PI / 2, 1, .8);
      p.diamond(0, 0, 9, 4, palette.edge, 1);
      if (power > .2) p.diamond(0, 0, 6, 2, palette.seam);
      p.end();
    }
    if (power > .28) {
      p.fade(power, () => p.line([...v1, ...v2], palette.seam, 1.75));
      p.glow(x, y + 6, 40, palette.seam, power * .45, .58);
    }
  }
}
function waterfall(p, t, x, y, dx, height, width, color) {
  // Accelerated stream streaks follow the painted cliff faces.
  p.group(x, y);
  p.glow(0, 7, width * 1.55, color, .38, 1.26);
  for (let j = 0; j < 16; j++) {
    const q = (t * (.63 + j % 5 * .1) + j * .618) % 1;
    const u = q * q;
    const x0 = sin(j * 42.8 + t * .26) * width * .47;
    const px = x0 + dx * u * .62 + sin(q * 6 + j) * 3;
    p.fade(sin(q * PI) * .65, () => {
      p.line([px, u * height, px + dx * .055, (u + .07 + .13 * q) * height], j % 3 ? color : '#feffe0', j % 4 === 0 ? 2.2 : 1);
    });
  }
  p.end();
}
function shrine(p, t) {
  for (const stream of [[149, 539, 13, 147, 40], [1516, 537, -51, 179, 42], [108, 160, 9, 83, 25], [1525, 93, -5, 137, 37]]) waterfall(p, t, ...stream, '#58edff');
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4 + t * .1;
    const x = 800 + 540 * cos(a),
      y = 420 + 249 * sin(a),
      q = (t * .37 + i * .331) % 1;
    p.fade(sin(PI * q) * .35, () => {
      p.oval(x, y, 88 * q, 39 * q, '#80faf5', 1.6 * (1 - q) + .4);
      p.oval(x, y, 53 * q, 22 * q, '#7cd8f4', 1);
    });
  }
  // Tapered, turning leaves sweep across the battlements in the crosswind.
  for (const f of fragments.slice(0, 30)) {
    const xx = (f.x + t * f.speed * 59) % 1700 - 50,
      yy = (f.y + t * f.speed * 28) % 990 - 45;
    const a = t * f.speed * 2 + f.phase;
    p.group(xx + sin(a * .8) * 23, yy + 25 * sin(a * .56), a * .92, f.size * (.15 + .85 * Math.abs(cos(a))), f.size);
    p.line([0, -1.7, .7, -.5, .4, .76, 0, 1.55, -.5, .34, -.45, -.6], f.phase > 3 ? '#61d9c39c' : '#99baff87', 0, true);
    p.line([0, -1.6, 0, 1.36], '#baf3dfb5', .085);
    p.end();
  }
}
function citadel(p, t) {
  for (const side of [-1, 1]) {
    p.group(800, 0, 0, side, 1);
    for (let j = 0; j < 5; j++) {
      const x = 620 + j * 34,
        y = 488 + sin(j * 1.62) * 103;
      p.glow(x, y, 98 + 28 * sin(t * 5 + j), '#ff5921', .28 + .14 * sin(t * 7 + j));
      for (let k = 0; k < 5; k++) {
        const q = (t * .64 + k * .20 + j * .76) % 1;
        const px = x - 76 * q,
          py = y - 4 * (86 + 47 * cos(j + k)) * q * (1 - q);
        p.fade(sin(PI * q) * .87, () => {
          p.line([px, py, px + 3, py + (1 - 2 * q) * 19], '#ff9344', 2);
          p.glow(px, py, 14, '#ff661a', .8);
        });
      }
    }
    waterfall(p, t, 655, 566, 16, 224, 57, '#ff802c');
    waterfall(p, t, 725, 111, -12, 181, 19, '#ff6a19');
    p.end();
  }
  // Traveling heat pulses through fissures, away from the word plates.
  for (let i = 0; i < 14; i++) {
    const a = i * TAU / 14,
      f = (i * .627 + t * .35) % 1;
    const points = [];
    for (let k = 0; k < 10; k++) {
      const u = 1 - (k + 1) * .021,
        angle = a + .024 * sin(i * 12 + k * 4);
      points.push(800 + cos(angle) * 593 * u, 425 + sin(angle) * 321 * u);
    }
    p.fade(.7 * sin(PI * f), () => {
      p.line(points, '#f65c2544', 5);
      p.line(points, '#ff9e55', 1.25);
      const n = Math.floor(9 * f) * 2;
      p.glow(points[n], points[n + 1], 30, '#ff5210', .56);
    });
  }
}
function eclipse(p, t) {
  const c = p.c;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4,
      tick = (t * (.13 + .02 * (i % 3)) + i * .237) % 1;
    const x = i * 297 % 2100 - 280 * tick,
      y = -98 + tick * 940;
    p.fade(sin(tick * PI) * .73, () => {
      p.line([x, y, x + 50, y - 150], p.linear(x, y, x + 50, y - 150, '#fff6ff', '#c3a7ff00'), 1.6);
      p.star(x, y, 5, '#fffbed', a);
    });
  }
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12 + t * .073,
      z = 38 + 24 * sin(1.66 * t + 4 * i);
    const x = 800 + cos(a) * 685,
      y = 426 + sin(a) * 359;
    p.oval(x, y, 13, 5, '#09081aaa');
    p.group(x, y - z, .21 * sin(t * 1.7 + i));
    p.glow(0, 0, 56, '#b067ff', .51);
    const k = 8 * sin(t + i);
    p.line([-10, 0, 0, -25, k, 3, 0, 20], '#8859bd', 0, true);
    p.line([10, 0, 0, -25, k, 3, 0, 20], '#d6a1ff', 0, true);
    p.line([-10, 0, 0, -25, 10, 0, 0, 20, -10, 0], '#e4daff', .9);
    p.star(0, -24, 5, '#fffdee');
    p.end();
  }
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 4; k++) {
    const a = t * .26 + k * PI / 2;
    p.oval(799, 419, 564, 298, '#9985c770', 1.2, a, a + 1.14);
    p.star(799 + cos(a) * 564, 419 + sin(a) * 298, 7, '#e8ddff', -a);
  }
  p.end();
}
export function terrain(p, t, level) {
  const low = p.opts.low;
  if (!low) [shrine, citadel, eclipse][level](p, t);
  masonry(p, low ? 0 : t, level, low || !p.detail ? 0 : p.skillLight);
}

// A charging enemy telegraphs its release along the line to the player.
export function telegraph(p, enemy, time) {
  const {
    x,
    y,
    channel,
    size,
    color
  } = enemy;
  const danger = channel > .72 ? '#ff775c' : color;
  const angle = p.opts.low ? 0 : time * .94;
  const progress = clamp((channel - .54) * 2.5);
  const radius = size * .54;
  p.oval(x, y, radius, radius, '#040b1966', 6);
  p.oval(x, y, radius, radius, danger, 3.5, -PI / 2, -PI / 2 + TAU * channel);
  if (progress > 0) {
    p.fade(progress * .68, () => {
      p.line([x, y, 800, 442], '#ff53352a', 22);
      p.line([x, y, 800, 442], '#ff775e', 1.8);
      for (let j = 0; j < 4; j++) {
        const f = (time * .65 + j * .25) % 1;
        p.diamond(x + (800 - x) * f, y + (442 - y) * f, 4, 7, '#ffde83');
      }
    });
  }
  for (let i = 0; i < 7; i++) {
    const a = angle + i * TAU / 7;
    p.group(x + cos(a) * (radius + 10), y + sin(a) * (radius + 10), a + PI / 2);
    p.diamond(0, 0, 3.5, 10, danger, 1.8);
    if (channel > i / 7) p.diamond(0, 0, 2.5, 7, danger);
    p.end();
  }
}
