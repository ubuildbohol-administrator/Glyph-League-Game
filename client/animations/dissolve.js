// A monster that reaches the mage strikes once, then burns away from the top down into rising ash.
import { sin, clamp, PI, CX, CY } from '../../engine/math.js';
import { drawWorm, heading } from './burrow.js';

export const STRIKE = .16;

export function dissolver(u, lost) {
  return { u, x: u.x, y: u.y, age: 0, life: u.guardian ? 1.3 : .95, dissolve: true, lost, flip: u.x > CX };
}

// Cast shadow: the sprite's silhouette laid on the floor, stretched away from the mage's light.
export function castShadow(p, u, w, x, y, alpha = .34) {
  if (p.opts.low || u.type === 'burrower') return;
  const s = p.silhouette(u.sprite, '#000'),
    h = w * s.height / s.width,
    foot = y + h * .4,
    dx = x - CX,
    dy = (y - CY) / .45,
    len = Math.hypot(dx, dy) || 1;
  const c = p.c;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, foot);
  c.scale(1, .45);
  c.rotate(Math.atan2(dy / len, dx / len) + PI / 2);
  c.scale(u.x > CX ? -1 : 1, .55 + Math.min(.5, len / 900));
  c.drawImage(s, -w / 2, -h, w, h);
  c.restore();
}

export function drawDissolve(p, b) {
  const u = b.u,
    c = p.c,
    w = u.size,
    lunge = sin(clamp(b.age / STRIKE) * PI),
    melt = clamp((b.age - STRIKE) / (b.life - STRIKE)),
    x = b.x + (CX - b.x) * .16 * lunge,
    y = b.y + (CY - b.y) * .16 * lunge,
    line = -w * .55 + melt * w * 1.15,
    size = w * (1 + .08 * lunge);
  // The shadow shrinks as the body goes.
  p.fade(1 - melt, () => p.oval(x, y + w * .4, w * .42, w * .1, '#0008198c'));
  c.save();
  c.beginPath();
  c.rect(x - w * 1.5, y + line, w * 3, w * 2);
  c.clip();
  p.fade(1 - melt * .35, () => {
    if (u.type === 'burrower') drawWorm(p, x, y + w * .3, w, heading(u), u.walk + u.phase, 1);
    else {
      p.sprite(u.sprite, x, y, size, b.flip);
      // Charring: the body blackens as it burns away, after a white flash on the strike.
      p.fade(melt * .75, () => p.c.drawImage(p.silhouette(u.sprite, '#1a0508'), ...box(p, u.sprite, x, y, size, b.flip)));
      p.whiteSprite(u.sprite, x, y, size, b.flip, 0, lunge * .8);
    }
  });
  c.restore();
  if (melt <= 0) return;
  // Burning edge where the body turns to ash.
  const edge = y + line;
  p.fade(1 - melt * .6, () => {
    p.glow(x, edge, w * .45, u.color, .8, .25);
    p.line([x - w * .32, edge, x + w * .32, edge], '#ffd9a0', 2.2);
  });
  // Ash and embers lifting off the burn line.
  for (let i = 0; i < 22; i++) {
    const seed = i * 2.39 + u.id,
      k = (melt * 1.6 + i / 22) % 1,
      ax = x + sin(seed) * w * .32 + sin(seed * 3 + k * 6) * 16,
      ay = edge - k * w * .9;
    p.fade((1 - k) * (1 - melt * .5), () => i % 3 ? p.oval(ax, ay, 2.6, 2.6, i % 2 ? '#2a1a1f' : '#4a3438') : p.star(ax, ay, 3.5, u.color, seed));
  }
}

// drawImage arguments for a silhouette at a sprite's position. Flipping is not needed for a burn mask
// of a symmetric creature, but keep it for the asymmetric ones.
function box(p, index, x, y, width, flip) {
  const s = p.silhouette(index, '#1a0508'),
    h = width * s.height / s.width;
  if (flip) {
    p.c.translate(x * 2, 0);
    p.c.scale(-1, 1);
  }
  return [x - width / 2, y - h / 2, width, h];
}

// 1.5 health -> "1½", for damage pop-ups.
export function bars(n) {
  const whole = Math.floor(n),
    frac = ['', '¼', '½', '¾'][Math.round((n - whole) * 4)];
  return (whole || !frac ? String(whole) : '') + frac;
}
