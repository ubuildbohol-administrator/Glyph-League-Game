// Wand projectiles, hit reactions, blood, debris and falling bodies.
// Drawing only: nothing here touches the seeded simulation, so ranked replays are unchanged.
import { sin, cos, clamp, ease, PI, CX, CY } from '../../engine/math.js';
import { styles } from '../records.js';
import { crackle } from './spells.js';
import { WHITE, IVORY } from '../paint.js';
import { furrow, wormCorpse } from './burrow.js';
import { drawDissolve } from './dissolve.js';
import { drawMonster } from './monsters.js';
import { drawColossus } from './colossus.js';

// What each creature is made of decides what flies out when it is hit.
const MATTER = {
  basic: { kind: 'ichor', col: '#5b1f86' },
  fast: { kind: 'blood', col: '#8e0f16' },
  tank: { kind: 'stone', col: '#80828d', spark: '#ffc46b' },
  splitter: { kind: 'ichor', col: '#4f9a24' },
  shard: { kind: 'ichor', col: '#7fc94a' },
  evolver: { kind: 'blood', col: '#8e0f16' },
  titan: { kind: 'stone', col: '#7fd8e6', spark: '#d6fdff' },
  miniboss: { kind: 'metal', col: '#7d0c12', spark: '#ffb357' },
  boss: { kind: 'blood', col: '#7a0a1f' },
  burrower: { kind: 'ichor', col: '#b5651d' }
};
// Footfalls per second for creatures that walk on legs; the rest hover, fly or slither.
export const GAIT = { tank: 1.25, titan: .95, miniboss: 1.1 };
export const stride = u => u.walk * GAIT[u.type] * PI + u.phase;
const GRAVITY = 1500;
const rand = (a, b) => a + Math.random() * (b - a);
export const matter = u => MATTER[u.type] || MATTER.basic;
// Sound family for a creature's body: 0 flesh, 1 stone, 2 armour.
export const sounding = u => ({ stone: 1, metal: 2 })[matter(u).kind] || 0;
const bleeds = m => m.kind !== 'stone';

// Unit vector from the mage to the target: the direction everything is thrown.
export function away(u) {
  const dx = u.x - CX,
    dy = u.y - CY,
    d = Math.hypot(dx, dy) || 1;
  return [dx / d, dy / d];
}

export function launch(p, u, x, y) {
  const dist = Math.hypot(u.x - x, u.y - y);
  const shot = {
    u,
    x0: x,
    y0: y,
    x,
    y,
    age: 0,
    dur: clamp(dist / 2600, .09, .2),
    arc: dist * .05,
    tint: styles[p.book?.spell || 0][1],
    trail: [],
    events: []
  };
  p.shots.push(shot);
  return shot;
}

export function stain(p, x, y, r, col, grow = 0) {
  const blobs = Array.from({
    length: 3
  }, () => [rand(-.6, .6) * r, rand(-.25, .25) * r, rand(.45, .9) * r]);
  p.stains.push({
    x,
    y,
    r,
    col,
    blobs,
    grow,
    age: 0,
    life: rand(4.5, 6)
  });
  if (p.stains.length > 220) p.stains.shift();
}

// A soft cloud of dust that drifts, swells and settles.
export function puff(p, x, y, vx, vy, r, col) {
  if (p.opts.low && Math.random() < .6) return;
  p.puffs.push({ x, y, vx, vy, r, col, age: 0, life: rand(.6, 1.1) });
  if (p.puffs.length > 160) p.puffs.shift();
}

// A heavy foot comes down: dust, a footprint and, for guardians, a jolt.
function footfall(p, u, left) {
  const w = u.size,
    x = u.x + (left ? -1 : 1) * w * .15,
    y = u.y + w * .38;
  for (let i = 0; i < 4; i++) puff(p, x + rand(-8, 8), y, rand(-70, 70), rand(-18, 8), w * rand(.06, .1), u.guardian ? '#8a8090' : '#7d7a86');
  stain(p, x, y + 2, w * .05, '#05070c');
  if (u.guardian) p.shake = Math.max(p.shake, 2.6);
  p.sound.cue('step', u.guardian ? 1 : 0);
}

// Droplets leave through the far side of the wound; hard bodies throw sparks and chips.
export function spill(p, u, dir, amount) {
  const m = matter(u),
    w = u.size,
    n = Math.round((p.opts.low ? 6 : 18) * amount),
    big = u.guardian ? 1.4 : 1;
  const x = u.x + dir[0] * w * .12,
    y = u.y + dir[1] * w * .06;
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(dir[1], dir[0]) + rand(-.75, .75),
      s = rand(140, 520) * Math.sqrt(amount);
    if (bleeds(m)) p.gore.push({
      kind: 'drop',
      x,
      y,
      z: w * rand(.15, .45),
      vx: cos(a) * s,
      vy: sin(a) * s * .55,
      vz: rand(60, 420),
      size: rand(2, 5.5) * big,
      col: m.col,
      age: 0,
      life: 2
    });
    if (!bleeds(m) && i % 2 === 0) p.gore.push({
      kind: 'chunk',
      x,
      y,
      z: w * rand(.2, .5),
      vx: cos(a) * s * .8,
      vy: sin(a) * s * .45,
      vz: rand(120, 460),
      size: rand(4, 10) * big,
      angle: rand(0, PI),
      spin: rand(-14, 14),
      col: m.col,
      age: 0,
      life: rand(1.4, 2.2)
    });
  }
  if (m.spark) p.burst(x, y - w * .1, m.spark, Math.round(n * 1.2), 1.35);
  if (p.gore.length > 500) p.gore.splice(0, p.gore.length - 500);
}

export function corpse(u, standing) {
  return {
    u,
    x: u.x,
    y: u.y,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    fallTo: 0,
    age: 0,
    life: u.guardian ? 2.6 : 1.35,
    flip: u.x > CX,
    falling: !standing
  };
}

// The killing blow throws the body back; it tips over on its feet and settles.
export function fall(body, dir) {
  const u = body.u,
    push = u.guardian ? 150 : 430;
  body.falling = true;
  body.age = 0;
  body.vx = dir[0] * push;
  body.vy = dir[1] * push;
  body.vz = u.guardian ? 110 : 270;
  body.fallTo = (dir[0] >= 0 ? 1 : -1) * rand(1.1, 1.45);
  u.fxFlash = .2;
}

// 0 for unhurt or one-hit foes; near 1 when a tough foe is on its last hit.
export function wound(u) {
  return u.max > 1 && u.hp < u.max ? 1 - u.hp / u.max : 0;
}

export function step(p, dt) {
  for (const s of p.shots) {
    s.age += dt;
    const k = clamp(s.age / s.dur),
      tx = s.u.x,
      ty = s.u.y - (p.opts.low ? 0 : s.u.lift || 0) - 7;
    s.x = s.x0 + (tx - s.x0) * k;
    s.y = s.y0 + (ty - s.y0) * k - sin(PI * k) * s.arc;
    s.trail.unshift([s.x, s.y]);
    if (s.trail.length > 9) s.trail.pop();
  }
  const landed = p.shots.filter(s => s.age >= s.dur);
  p.shots = p.shots.filter(s => s.age < s.dur);
  for (const s of landed) p.land(s);

  for (const g of p.gore) {
    g.age += dt;
    if (g.age < 0) continue; // Debris waiting for a shockwave to reach it.
    g.vz -= GRAVITY * dt;
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.z += g.vz * dt;
    if (g.kind === 'chunk') g.angle += g.spin * dt;
    if (g.z > 0) continue;
    if (g.kind === 'drop') {
      stain(p, g.x, g.y, g.size * rand(1.4, 2.6), g.col);
      g.age = g.life;
    } else {
      g.z = 0;
      g.vz *= -.35;
      g.vx *= .55;
      g.vy *= .55;
      g.spin *= .5;
    }
  }
  p.gore = p.gore.filter(g => g.age < g.life);
  for (const d of p.puffs) {
    d.age += dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vx *= Math.exp(-dt * 3.2);
    d.vy *= Math.exp(-dt * 3.2);
  }
  p.puffs = p.puffs.filter(d => d.age < d.life);
  for (const s of p.stains) s.age += dt;
  p.stains = p.stains.filter(s => s.age < s.life);

  for (const b of p.corpses) {
    if (b.dissolve) b.age += dt;
    if (!b.falling) continue;
    b.age += dt;
    b.vz -= GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt * .6;
    b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      if (!b.landed) {
        b.landed = true;
        const m = matter(b.u);
        if (bleeds(m)) stain(p, b.x, b.y + b.u.size * .3, b.u.size * (b.u.guardian ? .34 : .26), m.col, 1.2);
        if (m.spark) p.burst(b.x, b.y + b.u.size * .3, m.spark, 10, .6);
      }
      b.vz = Math.max(0, -b.vz * .2);
      const drag = Math.exp(-dt * 6);
      b.vx *= drag;
      b.vy *= drag;
    }
    b.angle = b.fallTo * ease(b.age / (b.u.guardian ? .8 : .42));
    if (b.age > b.life * .6 && !b.dust) {
      b.dust = true;
      p.burst(b.x, b.y, b.u.color, 14, .35);
    }
  }
  p.corpses = p.corpses.filter(b => b.age < b.life);

  // Recoil spring, hit flash and a blood trail from badly wounded enemies.
  const frozen = p.run?.ice > 0;
  const units = [...(p.run?.units || []), ...p.corpses.map(b => b.u)];
  for (const u of units) {
    if (u.live && !frozen) {
      if (u.burrow) furrow(p, u, dt);
      else if (GAIT[u.type] && u.age > .32) {
        const n = Math.floor(stride(u) / PI);
        if (u.fxStep != null && n !== u.fxStep) footfall(p, u, n % 2);
        u.fxStep = n;
      }
      // Skid marks and dust while a spell shoves the creature back.
      if (u.kick > .04 && !u.burrow && (u.skid = (u.skid ?? 0) - dt) <= 0) {
        u.skid = .05;
        puff(p, u.x + rand(-.15, .15) * u.size, u.y + u.size * .38, rand(-40, 40), rand(-20, 20), u.size * .1, '#8b8793');
        stain(p, u.x, u.y + u.size * .38, u.size * .06, '#05070c');
      }
    }
    if (u.fxv || u.fxp) {
      // Fixed small steps: one long frame (lag, a background tab) would otherwise blow the stiff spring up.
      for (let left = dt; left > 0; left -= 1 / 60) {
        const h = Math.min(left, 1 / 60);
        u.fxv += (-260 * u.fxp - 22 * u.fxv) * h;
        u.fxp += u.fxv * h;
      }
      if (Math.abs(u.fxp) < .05 && Math.abs(u.fxv) < 1) u.fxp = u.fxv = 0;
    }
    if (u.fxFlash) u.fxFlash = Math.max(0, u.fxFlash - dt);
    if (frozen) u.fxFrozenAt ??= p.clock;
    else if (u.fxFrozenAt != null) u.fxFrozenAt=null;
    if (u.fxGale) u.fxGale=Math.max(0,u.fxGale-dt);
    if (u.fxWard) u.fxWard=Math.max(0,u.fxWard-dt);
    if (u.fxShock) u.fxShock = Math.max(0, u.fxShock - dt);
    if (wound(u) < .5 || !u.live || frozen) continue;
    u.drip = (u.drip ?? rand(0, .3)) - dt;
    if (u.drip > 0) continue;
    u.drip = rand(.16, .38);
    const m = matter(u);
    if (bleeds(m)) stain(p, u.x + rand(-.15, .15) * u.size, u.y + u.size * .36, rand(3, 6) * (u.guardian ? 1.5 : 1), m.col);
    else p.gore.push({
      kind: 'chunk',
      x: u.x + rand(-.2, .2) * u.size,
      y: u.y,
      z: u.size * .3,
      vx: rand(-40, 40),
      vy: rand(-10, 10),
      vz: rand(0, 80),
      size: rand(2.5, 5),
      angle: 0,
      spin: rand(-8, 8),
      col: m.col,
      age: 0,
      life: 1.2
    });
  }
}

export function drawStains(p) {
  for (const s of p.stains) {
    const k = clamp((s.life - s.age) / 1.6) * .55,
      g = s.grow ? .35 + .65 * ease(s.age / s.grow) : 1;
    p.fade(k, () => {
      for (const [ox, oy, r] of s.blobs) p.oval(s.x + ox * g, s.y + oy * g, r * g, r * .42 * g, s.col);
      p.oval(s.x, s.y, s.r * g, s.r * .4 * g, s.col);
    });
  }
}

export function drawAirborne(p) {
  const c = p.c;
  for (const g of p.gore) {
    if (g.age < 0) continue;
    const y = g.y - g.z,
      k = clamp((g.life - g.age) * 3);
    p.fade(k, () => {
      if (g.kind === 'drop') p.line([g.x, y, g.x - g.vx * .02, y - (g.vy - g.vz) * .02], g.col, g.size);else {
        p.group(g.x, y, g.angle);
        p.line([-g.size, 0, -g.size * .3, -g.size * .7, g.size * .8, -g.size * .3, g.size * .5, g.size * .6], g.col, 0, true);
        p.line([-g.size, 0, -g.size * .3, -g.size * .7, g.size * .8, -g.size * .3], '#ffffff55', 1.2);
        p.end();
      }
    });
  }
  for (const d of p.puffs) {
    const t = d.age / d.life,
      r = d.r * (1 + 1.6 * ease(t));
    p.fade(.24 * (1 - t) ** 1.4, () => {
      p.oval(d.x, d.y - r * .3, r, r * .62, d.col + '88');
      p.oval(d.x, d.y - r * .35, r * .6, r * .4, d.col);
    });
  }
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const s of p.shots) {
    if (s.hidden) continue;
    s.trail.forEach(([x, y], i) => {
      const k = 1 - i / s.trail.length;
      p.glow(x, y, 26 * k + 6, s.tint, .55 * k);
    });
    p.glow(s.x, s.y, 46, s.tint, .9);
    p.glow(s.x, s.y, 18, WHITE, 1);
    p.star(s.x, s.y, 15, IVORY, s.age * 20);
    if (p.book?.spell && !p.opts.subtle) {
      for (let i=0; i<=p.book.spell; i++) {
        const a = i*2*Math.PI/(1+p.book.spell) + s.age*22;
        p.diamond(s.x+cos(a)*19,s.y+sin(a)*19,3,6,s.tint);
      }
    }
  }
  c.restore();
}

export function drawCorpse(p, b) {
  const u = b.u,
    w = u.size * (1 + .061 * sin(u.a) * u.r);
  if (b.dissolve) return drawDissolve(p, b);
  if (u.anchored) return drawColossus(p, u, b.falling ? clamp(b.age / b.life) : 0);
  if (!b.falling) return p.enemy(u); // Still standing until the bolt lands.
  if (u.type === 'burrower') return wormCorpse(p, b);
  const k = clamp((b.life - b.age) / (b.life * .4));
  p.c.save();
  p.alpha(k);
  p.oval(b.x, b.y + w * .4, w * .42, w * .1, '#0008198c');
  drawMonster(p, u, b.x, b.y - b.z, w, { roll: b.angle, shadow: !b.landed, flash: clamp((u.fxFlash || 0) / .2) });
  if (u.fxShock && !p.opts.low) {
    p.group(b.x,b.y-b.z);
    crackle(p,w,clamp(u.fxShock/.45));
    p.end();
  }
  p.c.restore();
}
