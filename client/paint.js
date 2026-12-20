import { clamp, TAU } from '../engine/math.js';

/* Canvas drawing primitives. World-space design resolution is 1600 by 900.
   Sprites are atlas rectangles, not 1-image-per-frame downloads. */
const INK = '#071220',
  GOLD = '#e9c183',
  IVORY = '#fff3d7',
  MINT = '#7ff9ea',
  DIM = '#b4c6d0',
  WHITE = '#fffdf4',
  RED = '#ff8f85';
export const ATLAS = [[18, 6, 421, 434], [494, 1, 333, 421], [884, 1, 443, 363], [1335, 0, 439, 426], [8, 448, 418, 435], [444, 441, 425, 436], [874, 440, 448, 444], [1327, 441, 447, 439], [69, 105, 498, 445], [622, 52, 619, 485], [51, 618, 538, 594], [717, 748, 467, 469]];
const GLYPHS = {
  music: 'M-6 6V-8L8-11V3 M-6-4L8-7 M-6 6a4 3 0 1 1 -8 0a4 3 0 1 1 8 0M8 3a4 3 0 1 1 -8 0a4 3 0 1 1 8 0',
  sound: 'M-12-4H-7L-1-10V10L-7 4H-12Z M4-5Q9 0 4 5 M8-9Q16 0 8 9',
  mute: 'M-12-4H-7L-1-10V10L-7 4H-12Z M5-4L13 4M5 4L13-4',
  full: 'M-11-4V-11H-4M4-11H11V-4M11 4V11H4M-4 11H-11V4',
  exitfull: 'M-4-11V-4H-11M11-4H4V-11M4 11V4H11M-11 4H-4V11',
  close: 'M-8-8L8 8M8-8L-8 8',
  pause: 'M-6-10H-3V10H-6ZM3-10H6V10H3Z',
  play: 'M-7-10L10 0L-7 10Z',
  enter: 'M11-8V3H-11M-4-4L-11 3L-4 10',
  right: 'M-5-9L5 0L-5 9',
  left: 'M5-9L-5 0L5 9',
  book: 'M0 10Q-5 6-13 8V-9Q-5-11 0-7Q5-11 13-9V8Q5 6 0 10V-7 M-9-4L-4-3M-9 0L-4 1M9-4L4-3M9 0L4 1',
  trophy: 'M-8-10H8Q8 4 0 5Q-8 4-8-10Z M-8-7H-13Q-13 0-6 0M8-7H13Q13 0 6 0M0 5V10M-6 11H6',
  heart: 'M0 11L-10 1C-18-9 -5-15 0-7C5-15 18-9 10 1Z',
  bolt: 'M4-14L-10 2H-1L-4 14L10-3H2Z',
  chain: 'M2-13L-7 1H0L-1 13L9-4H2Z M-4-12L-13-3L-11 2L-15 7 M8 2L13 0L11 6L5 11',
  frost: 'M0-14V14M-12-7L12 7M12-7L-12 7M-4-11L0-7L4-11M-4 11L0 7L4 11M-12-2L-7-4L-8-9M12 2L7 4L8 9M12-2L7-4L8-9M-12 2L-7 4L-8 9',
  gale: 'M-13-5H0C7-5 3-14 -2-9M-10 0H9C16 0 13-10 8-6M-13 5H2C9 5 6 14 1 10',
  ward: 'M0-13Q6-8 11-9Q12 6 0 13Q-12 6-11-9Q-6-8 0-13Z M0-7L-4 0L0 6L4 0Z',
  nova: 'M0-15L3-5L10-10L5-3L15 0L5 3L10 10L3 5L0 15L-3 5L-10 10L-5 3L-15 0L-5-3L-10-10L-3-5Z',
  clock: 'M0-11A11 11 0 1 0 .1-11M0-7V1L6 4',
  crown: 'M-10 6L-13-8L-6-3L0-12L6-3L13-8L10 6ZM-10 10H10',
  gem: 'M0-14L9-2L0 14L-9-2ZM0-14L-3-2L0 14L3-2Z M-9-2H9',
  keyboard: 'M-14-8H14V8H-14ZM-10-3H-9M-5-3H-4M0-3H1M5-3H6M10-3H11M-6 3H6',
  settings: 'M-12-6H0M6-6H12M-12 6H-6M0 6H12M6-6A3 3 0 1 1 0-6A3 3 0 1 1 6-6M0 6A3 3 0 1 1-6 6A3 3 0 1 1 0 6',
  retry: 'M-11-2A11 11 0 1 1-10 6M-12-10L-11-2L-3-3',
  tick: 'M-11 0L-3 8L12-9'
};
const ICONS = {};
// Text is costly on a canvas: measuring and setting the font every frame. Widths are remembered, and spaced text
// (labels, captions, enemy words) is drawn once into a small bitmap and reused while it stays the same.
const WIDTHS = new Map(),
  RUNS = new Map();
const remember = (map, key, make, limit) => {
  let v = map.get(key);
  if (v === undefined) {
    if (map.size > limit) map.clear();
    map.set(key, v = make());
  }
  return v;
};
export class Painter {
  constructor(ctx, images, opts) {
    this.c = ctx;
    this.images = images;
    this.opts = opts;
    this.time = 0;
    this.clock = 0;
    this.gradients = {};
  }

  group(x, y, angle = 0, sx = 1, sy = sx) {
    const c = this.c;
    c.save();
    c.translate(x, y);
    if (angle) c.rotate(angle);
    if (sx !== 1 || sy !== 1) c.scale(sx, sy);
  }

  end() {
    this.c.restore();
  }

  alpha(k) {
    this.c.globalAlpha *= clamp(k);
  }

  fade(k, draw) {
    if (k <= 0) return;
    this.c.save();
    this.alpha(k);
    draw();
    this.end();
  }

  rect(x, y, w, h, col) {
    this.c.fillStyle = col;
    this.c.fillRect(x, y, w, h);
  }

  linear(x, y, x2, y2, ...colors) {
    let g = this.c.createLinearGradient(x, y, x2, y2);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    return g;
  }

  vfade(y, h, ...colors) {
    this.rect(-20, y, 1640, h, this.linear(0, y, 0, y + h, ...colors));
  }

  line(p, col, w = 1, fill = false, closed = false) {
    const c = this.c;
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    if (closed) c.closePath();
    if (fill) {
      c.fillStyle = col;
      c.fill();
    } else {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.stroke();
    }
  }

  oval(x, y, rx, ry, col, w = 0, a = 0, b = TAU, angle = 0) {
    const c = this.c;
    c.beginPath();
    c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), angle, a, b);
    if (w) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.stroke();
    } else {
      c.fillStyle = col;
      c.fill();
    }
  }

  ring(x, y, r, col, w = 1) {
    this.oval(x, y, r, r, col, w);
  }

  diamond(x, y, w, h, col, lw = 0) {
    this.line([x, y - h, x + w, y, x, y + h, x - w, y], col, lw, !lw, true);
  }

  box(x, y, w, h, col, outline, r = 8, lw = 1.4) {
    const p = [x + r, y, x + w - r, y, x + w, y + r, x + w, y + h - r, x + w - r, y + h, x + r, y + h, x, y + h - r, x, y + r];
    if (col) this.line(p, col, 0, true, true);
    if (outline) this.line(p, outline, lw, false, true);
  }
  // A cached additive light texture avoids full-canvas blurs on mobile GPUs.
  glow(x, y, r, col, k = .65, ratio = 1) {
    if (r <= 0 || k <= 0) return;
    let s = this.gradients[col];
    if (!s) {
      s = this.gradients[col] = document.createElement('canvas');
      s.width = s.height = 160;
      let c = s.getContext('2d'),
        g = c.createRadialGradient(80, 80, 0, 80, 80, 80);
      [[0, 'ff'], [.12, 'ba'], [.3, '5a'], [.57, '20'], [1, '00']].forEach(([t, a]) => g.addColorStop(t, col + a));
      c.fillStyle = g;
      c.fillRect(0, 0, 160, 160);
    }
    const c = this.c;
    c.save();
    this.alpha(k);
    c.globalCompositeOperation = 'lighter';
    c.drawImage(s, x - r, y - r * ratio, r * 2, r * 2 * ratio);
    c.restore();
  }

  star(x, y, r, col, angle = 0, wide = 1) {
    this.group(x, y, angle, wide, 1);
    this.line([0, -r, r * .12, -r * .14, r * .74, 0, r * .12, r * .14, 0, r, -r * .12, r * .14, -r * .74, 0, -r * .12, -r * .14], col, 0, true);
    this.end();
  }

  icon(id, x, y, size, color, w = 1.8) {
    if (!GLYPHS[id]) return;
    const c = this.c;
    this.group(x, y, 0, size / 28);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke(ICONS[id] || (ICONS[id] = new Path2D(GLYPHS[id])));
    this.end();
  }

  width(str, size, font = 'Jost', spacing = 0) {
    const c = this.c,
      measure = () => {
        c.font = size + 'px ' + font;
        return spacing ? [...String(str)].reduce((n, a) => n + c.measureText(a).width + spacing, 0) - spacing : c.measureText(String(str)).width;
      };
    // Until the web font arrives, measure live so fallback widths are not remembered.
    return document.fonts.check(size + 'px ' + font) ? remember(WIDTHS, size + font + spacing + '|' + str, measure, 3000) : measure();
  }

  text(str, x, y, size, col = WHITE, font = 'Jost', align = 'center', spacing = 0) {
    str = String(str);
    const c = this.c;
    c.fillStyle = col;
    c.font = size + 'px ' + font;
    c.textAlign = spacing ? 'left' : align;
    c.textBaseline = 'middle';
    if (!spacing) {
      c.fillText(str, x, y);
      return;
    }
    const total = this.width(str, size, font, spacing);
    if (align !== 'left') x -= total * (align === 'right' ? 1 : .5);
    const m = c.getTransform(),
      zoom = Math.max(.5, Math.round(Math.hypot(m.a, m.b) * 4) / 4);
    if (!document.fonts.check(size + 'px ' + font)) {
      for (const ch of str) {
        c.fillText(ch, x, y);
        x += c.measureText(ch).width + spacing;
      }
      return;
    }
    // Drawn at the canvas's own scale (rounded) so the cached bitmap stays crisp.
    const pad = size * .4,
      run = remember(RUNS, [size, font, spacing, col, zoom, str].join('|'), () => {
        const g = document.createElement('canvas').getContext('2d');
        g.canvas.width = Math.ceil((total + pad * 2) * zoom);
        g.canvas.height = Math.ceil(size * 1.8 * zoom);
        g.scale(zoom, zoom);
        g.font = size + 'px ' + font;
        g.fillStyle = col;
        g.textBaseline = 'middle';
        let px = pad;
        for (const ch of str) {
          g.fillText(ch, px, size * .9);
          px += g.measureText(ch).width + spacing;
        }
        return g.canvas;
      }, 600);
    c.drawImage(run, x - pad, y - size * .9, run.width / zoom, run.height / zoom);
  }

  caps(str, x, y, size = 16, col = GOLD, spacing = 3, align = 'center') {
    this.text(str.toUpperCase(), x, y, size, col, 'JostBold', align, spacing);
  }

  rule(x, y, w, color = GOLD) {
    for (let s of [-1, 1]) {
      this.line([x + s * 12, y, x + s * w * .5, y], this.linear(x, y, x + s * w * .5, y, color, color + '00'), 1.3);
      this.diamond(x + s * 22, y, 3, 3, color);
    }
    this.diamond(x, y, 6, 8, color, 1.2);
    this.star(x, y, 5, color);
  }

  sprite(index, x, y, width, flip = false, angle = 0) {
    const [a, b, w, h] = ATLAS[index],
      height = width * h / w;
    this.group(x, y, angle, flip ? -1 : 1, 1);
    this.c.drawImage(index < 8 ? this.images.cast : this.images.poses, a, b, w, h, -width / 2, -height / 2, width, height);
    this.end();
  }

  // One-colour silhouette of a sprite (hit flashes, cast shadows, charring). Cached per sprite and colour.
  silhouette(index, color) {
    const key = index + color;
    this.whites ??= {};
    let s = this.whites[key];
    if (!s) {
      const [a, b, w, h] = ATLAS[index];
      s = this.whites[key] = document.createElement('canvas');
      s.width = w;
      s.height = h;
      const g = s.getContext('2d');
      g.drawImage(index < 8 ? this.images.cast : this.images.poses, a, b, w, h, 0, 0, w, h);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = color;
      g.fillRect(0, 0, w, h);
    }
    return s;
  }

  whiteSprite(index, x, y, width, flip = false, angle = 0, k = 1) {
    if (k <= 0) return;
    const s = this.silhouette(index, '#fff'),
      [, , w, h] = ATLAS[index];
    const height = width * h / w;
    this.group(x, y, angle, flip ? -1 : 1, 1);
    this.alpha(k);
    this.c.drawImage(s, -width / 2, -height / 2, width, height);
    this.end();
  }

  vignette(amt = .65) {
    const g = this.c.createRadialGradient(800, 430, 275, 800, 430, 927);
    g.addColorStop(0, '#02061400');
    g.addColorStop(.62, 'rgba(2,6,17,' + amt * .26 + ')');
    g.addColorStop(1, 'rgba(0,3,12,' + amt + ')');
    this.rect(-20, -20, 1640, 940, g);
  }
}
export { INK, GOLD, IVORY, MINT, DIM, WHITE, RED };
