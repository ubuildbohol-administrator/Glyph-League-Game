// A monster that reaches the mage strikes once, then burns away from the top down into rising ash.
import { sin, clamp, PI, CX, CY } from '../../engine/math.js';
import { drawWorm, heading } from './burrow.js';
import { drawMonster } from './monsters.js';

export const STRIKE = .16;

export function dissolver(u, lost) {
  return { u, x: u.x, y: u.y, age: 0, life: u.guardian ? 1.3 : .95, dissolve: true, lost, flip: u.x > CX };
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
      // Charring: the body blackens as it burns away, after a white flash on the strike.
      drawMonster(p, u, x, y, size, { flash: lunge * .8, char: melt * .75, shadow: false });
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

// 1.5 health -> "1½", for damage pop-ups.
export function bars(n) {
  const whole = Math.floor(n),
    frac = ['', '¼', '½', '¾'][Math.round((n - whole) * 4)];
  return (whole || !frac ? String(whole) : '') + frac;
}
