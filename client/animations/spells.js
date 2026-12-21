// Spell effects: forked lightning, ice crystals, wind gusts, the Aegis dome and the
// Nova shockwave. Drawing only; the simulation has already applied every spell.
import { sin, cos, clamp, ease, PI, TAU, CX, CY, rng } from '../../engine/math.js';
import { WHITE } from '../paint.js';

const rand = (a, b) => a + Math.random() * (b - a);
const ICE = '#bfefff',
  GOLDEN = '#ffd36b',
  NOVA = '#ffa381';
// Shockwave speed on the ground plane; enemies take the hit when the front reaches them.
export const NOVA_SPEED = 1500;
export const groundDistance = (x, y) => Math.hypot(x - CX, (y - CY) / .5);

// Midpoint displacement: each pass splits every segment and nudges the middle sideways.
function channel(random, x1, y1, x2, y2, rough, depth) {
  let pts = [[x1, y1], [x2, y2]];
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1],
        [bx, by] = pts[i],
        dx = bx - ax,
        dy = by - ay,
        len = Math.hypot(dx, dy) || 1,
        off = (random() - .5) * rough * len;
      next.push([(ax + bx) / 2 - dy / len * off, (ay + by) / 2 + dx / len * off], pts[i]);
    }
    pts = next;
  }
  return pts;
}
const flat = pts => pts.flat();

// One lightning stroke from (x1, y1) to (x2, y2). It re-forms every 60 ms and
// flickers like return strokes, with side forks that die out quickly.
export function lightning(p, f) {
  if (f.age < 0) return;
  const { x1, y1, x2, y2, col, seed, age } = f,
    life = f.life || .39,
    fade = (1 - age / life) ** 1.3,
    random = rng(seed + Math.floor(age / .06)),
    flick = age < .05 ? 1 : .5 + .5 * Math.abs(sin(age * 83 + seed)),
    d = Math.hypot(x2 - x1, y2 - y1);
  const main = channel(random, x1, y1, x2, y2, .42, d > 260 ? 6 : 5);
  const forks = [];
  if (!p.opts.low) {
    for (let i = 4; i < main.length - 4; i++) {
      if (random() > .13) continue;
      const [x, y] = main[i],
        dir = Math.atan2(y2 - y1, x2 - x1) + (random() < .5 ? -1 : 1) * rand(.4, 1.1),
        len = d * rand(.12, .3);
      forks.push(channel(random, x, y, x + cos(dir) * len, y + sin(dir) * len, .5, 4));
    }
  }
  const c = p.c;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineJoin = c.lineCap = 'round';
  p.alpha(fade * flick);
  const path = flat(main);
  p.line(path, col + '24', 28);
  p.line(path, col + '70', 10);
  p.line(path, col, 4.6);
  p.line(path, WHITE, 2.2);
  for (const fork of forks) {
    const fp = flat(fork);
    p.line(fp, col + '90', 3);
    p.line(fp, WHITE + 'cc', 1);
  }
  c.restore();
  p.glow(x2, y2, 140 * flick, col, fade);
  p.glow(x1, y1, 90, col, fade * .8);
  p.glow((x1 + x2) / 2, (y1 + y2) / 2, d * .6, col, .22 * fade * flick);
}

// Electricity still crawling over a struck body, in local coordinates.
export function crackle(p, w, k) {
  const c = p.c;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineJoin = 'round';
  p.alpha(k);
  for (let i = 0; i < 3; i++) {
    const a = rand(0, TAU),
      b = a + rand(1, 2.6),
      r = w * .42;
    const arc = channel(Math.random, cos(a) * r, sin(a) * r * .9, cos(b) * r, sin(b) * r * .9, .7, 3);
    p.line(flat(arc), '#7fe9ff', 3);
    p.line(flat(arc), '#eaffff', 1.2);
  }
  c.restore();
  p.glow(0, 0, w * .8, '#7fe9ff', .35 * k);
}

// Deep Freeze: crystals sprout outward from the mage as the frost front passes.
export function freeze(p) {
  p.frostAge = 0;
  const n = p.opts.low ? 14 : 34;
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU),
      d = rand(150, 660);
    p.crystals.push(crystal(CX + cos(a) * d, CY + 22 + sin(a) * d * .48, d / 1400, rand(22, 56) * (1.2 - d / 1100)));
  }
  for (const u of p.run.units) {
    if (!u.live || u.burrow) continue;
    for (let j = -1; j <= 1; j++) {
      const d = groundDistance(u.x, u.y);
      p.crystals.push(crystal(u.x + j * u.size * .22, u.y + u.size * .36, d / 1400 + .03 * (j + 1), u.size * (.26 - Math.abs(j) * .07)));
    }
  }
}
const crystal = (x, y, delay, h) => ({ x, y, h, w: h * rand(.22, .34), lean: rand(-.35, .35), age: -delay });

// Ice breaks when the freeze ends: every crystal and frozen body throws shards.
export function shatter(p) {
  for (const s of p.crystals) {
    if (s.age < 0) continue;
    for (let i = 0; i < (p.opts.low ? 1 : 3); i++) {
      p.gore.push({
        kind: 'chunk',
        x: s.x,
        y: s.y,
        z: s.h * rand(.2, .8),
        vx: rand(-220, 220),
        vy: rand(-80, 80),
        vz: rand(150, 520),
        size: rand(3, 7),
        angle: rand(0, PI),
        spin: rand(-16, 16),
        col: ICE,
        age: 0,
        life: rand(.8, 1.3)
      });
    }
  }
  for (const u of p.run.units) if (u.live && !u.burrow) p.burst(u.x, u.y, ICE, 16, .9);
  p.crystals = [];
  p.sound.cue('shatter');
}

// Wind curls and a wake mark the direction of flight, even in a still frame.
export function windWake(p,x,y,w,side,k,t) {
  p.group(x,y,side*-.46,side*w,w);
  p.alpha(k);
  for(let i=0;i<(p.detail?6:3);i++) {
    const path=[];
    for(let j=0;j<=12;j++) {
      const f=j/12;
      path.push(-f*(1.34+.22*i), (i-2.5)*.126+sin(t*17+i+f*6)*(.03+.11*f));
    }
    p.line(path,i%2?'#aeffddac':'#80eaff86',.025-i*.002);
    p.diamond(path[16],path[17],.056,.014,'#f1fff4');
  }
  p.oval(0,0,.67,.32,'#bdfff3da',.017,t*8,t*8+4.9,.26);
  p.end();
}

export function shieldImpact(p,x,y,w,side,k) {
  p.group(x,y,0,side*w,w);
  p.alpha(k);
  p.glow(0,0,.83,'#ffb136',.92);
  const plate=[];
  for(let j=0;j<6;j++) {
    const a=j*PI/3;
    plate.push(.19*sin(a),.63*cos(a));
    p.line([0,0,sin(a)*.4,cos(a)*.84],'#fff4c1ad',.014);
  }
  p.line(plate,'#ffba4950',0,true);
  p.line(plate,'#ffea9f',.026,false,true);
  p.star(0,0,.42,'#fff9cb',0,.47);
  p.end();
}

// Wind Burst: curling gusts race outward and tear up leaves and grit.
export function gale(p) {
  for (const u of p.run.nearest()) u.fxGale=.45;
  for (let i = 0; i < (p.opts.low ? 16 : 46); i++) {
    p.gusts.push({
      a: rand(0, TAU),
      r: rand(50, 170),
      v: rand(850, 1500),
      len: rand(.22, .5),
      w: rand(1.5, 4.5),
      curl: rand(.5, 1.3) * (i % 2 ? 1 : -1),
      age: 0,
      life: rand(.55, .95)
    });
  }
  for (let i = 0; i < (p.opts.low ? 8 : 26); i++) {
    const a = rand(0, TAU),
      s = rand(600, 1100);
    p.gore.push({
      kind: 'chunk',
      x: CX + cos(a) * 90,
      y: CY + 20 + sin(a) * 45,
      z: rand(5, 40),
      vx: cos(a) * s,
      vy: sin(a) * s * .5,
      vz: rand(120, 420),
      size: rand(3, 6),
      angle: rand(0, PI),
      spin: rand(-20, 20),
      col: i % 3 ? '#4f8a55' : '#8b7a4d',
      age: 0,
      life: rand(.9, 1.4)
    });
  }
  for (let i = 0; i < 18; i++) {
    const a = i * TAU / 18;
    p.puff(CX + cos(a) * 80, CY + 22 + sin(a) * 38, cos(a) * 760, sin(a) * 380, 26, '#cfe8d8');
  }
  for (const u of p.run.units) {
    if (!u.live || u.burrow) continue;
    const dx = u.x - CX,
      dy = u.y - CY,
      d = Math.hypot(dx, dy) || 1;
    u.fxv = (u.fxv || 0) + 420;
    u.fxp ||= 0;
    u.fxdx = dx / d;
    u.fxdy = dy / d;
  }
}

// Nova: a white-hot core, a ground-splitting ring and debris thrown into the air.
export function nova(p) {
  p.novas.push({ age: 0 });
  for (let i = 0; i < 14; i++) {
    const a = i * TAU / 14 + rand(-.15, .15),
      end = rand(230, 470),
      pts = [];
    for (let j = 0; j <= 9; j++) {
      const r = 70 + (end - 70) * j / 9,
        b = a + (j ? rand(-.09, .09) : 0);
      pts.push(CX + cos(b) * r, CY + 22 + sin(b) * r * .48);
    }
    p.cracks.push({ pts, age: -end / NOVA_SPEED * .6, life: 2.6 });
  }
  for (let i = 0; i < (p.opts.low ? 10 : 36); i++) {
    const a = rand(0, TAU),
      r = rand(90, 520);
    p.gore.push({
      kind: 'chunk',
      x: CX + cos(a) * r,
      y: CY + 22 + sin(a) * r * .48,
      z: 2,
      vx: cos(a) * rand(80, 300),
      vy: sin(a) * rand(40, 150),
      vz: rand(300, 760),
      size: rand(4, 10),
      angle: rand(0, PI),
      spin: rand(-14, 14),
      col: i % 2 ? '#5a5566' : '#3c3846',
      age: -r / NOVA_SPEED,
      life: rand(1.4, 2)
    });
  }
  for (let i = 0; i < 24; i++) {
    const a = i * TAU / 24;
    p.puff(CX + cos(a) * 110, CY + 22 + sin(a) * 52, cos(a) * NOVA_SPEED * .55, sin(a) * NOVA_SPEED * .27, 34, '#b3aab8');
  }
}

// A reflected blow lights up the Aegis hexes nearest the impact.
export function ripple(p, u, delayed=false) {
  u.fxWard=.32;
  const dx = u.x - CX,
    dy = u.y - (CY - 14),
    d = Math.hypot(dx, dy) || 1;
  p.ripples.push({ x: dx / d * 112, y: dy / d * 112, age: 0 });
  if(!delayed) p.sound.cue('reflect');
}

export function stepSpells(p, dt) {
  const ice = p.run?.ice > 0;
  if (p.wasIce && !ice) shatter(p);
  p.wasIce = ice;
  if (ice) p.frostAge += dt;
  for (const s of p.crystals) s.age += dt;
  for (const g of p.gusts) {
    g.age += dt;
    g.r += g.v * dt;
    g.v *= Math.exp(-dt * 1.6);
    g.a += g.curl * dt;
  }
  p.gusts = p.gusts.filter(g => g.age < g.life);
  for (const n of p.novas) n.age += dt;
  p.novas = p.novas.filter(n => n.age < .9);
  for (const k of p.cracks) k.age += dt;
  p.cracks = p.cracks.filter(k => k.age < k.life);
  for (const r of p.ripples) r.age += dt;
  p.ripples = p.ripples.filter(r => r.age < .55);
  if (p.run?.barrier > 0) p.wardAge += dt;else p.wardAge = 0;
}

// Ground-level spell marks: rime, crystals, cracks and the shockwave ring.
export function drawSpellsFloor(p) {
  const c = p.c,
    r = p.run;
  if (r?.ice > 0) {
    const k = clamp(r.ice * 2),
      rad = 700 * ease(clamp(p.frostAge / .55));
    p.fade(.3 * k, () => {
      const g = c.createRadialGradient(CX, CY + 22, rad * .2, CX, CY + 22, rad);
      g.addColorStop(0, '#e9fbff55');
      g.addColorStop(.85, '#bfe9ff33');
      g.addColorStop(1, '#bfe9ff00');
      p.oval(CX, CY + 22, rad, rad * .48, g);
    });
  }
  for (const k of p.cracks) {
    if (k.age < 0) continue;
    const t = k.age / k.life,
      grow = ease(clamp(k.age / .2)),
      n = Math.max(4, Math.round(k.pts.length * grow / 2) * 2);
    const pts = k.pts.slice(0, n);
    p.fade((1 - t) * .9, () => {
      p.line(pts, '#0b0709', 4.5);
      p.line(pts, '#2a2026', 1.6);
    });
    if (k.age < .6) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      p.alpha(1 - k.age / .6);
      p.line(pts, NOVA, 2.4);
      p.line(pts, WHITE, .9);
      c.restore();
    }
  }
  for (const n of p.novas) {
    const t = n.age / .9,
      R = NOVA_SPEED * n.age,
      fade = (1 - t) ** 1.2;
    p.group(CX, CY + 22, 0, 1, .5);
    p.fade(fade * .22, () => p.ring(0, 0, R * .93, '#000000', 30));
    c.save();
    c.globalCompositeOperation = 'lighter';
    p.alpha(fade);
    p.ring(0, 0, R, NOVA + '66', 34);
    p.ring(0, 0, R, NOVA, 10);
    p.ring(0, 0, R * 1.01, WHITE, 4);
    p.ring(0, 0, R * .8, NOVA + '44', 6);
    c.restore();
    p.end();
  }
  for (const s of p.crystals) {
    if (s.age < 0) continue;
    const g = ease(clamp(s.age / .16)),
      h = s.h * g,
      tip = [s.x + s.lean * h, s.y - h];
    p.oval(s.x, s.y + 2, s.w * 1.2, s.w * .35, '#bfe9ff44');
    p.line([s.x - s.w / 2, s.y, tip[0], tip[1], s.x + s.w / 2, s.y, s.x + s.w * .1, s.y + s.w * .2], p.linear(s.x, s.y - h, s.x, s.y, '#ffffff', '#cdf3ff', '#6ab8ff99'), 0, true);
    p.line([s.x - s.w / 2, s.y, tip[0], tip[1], s.x + s.w / 2, s.y], '#ffffffaa', 1.1);
    p.line([s.x + s.w * .05, s.y, tip[0], tip[1]], '#ffffff77', 1);
    if (g > .9) p.glow(tip[0], tip[1], 14, ICE, .5 + .3 * sin(p.clock * 5 + s.x));
  }
}

// Gusts, the shockwave core and the frosted screen edge are drawn over the creatures.
export function drawSpellsAir(p) {
  const c = p.c,
    r = p.run;
  for (const g of p.gusts) {
    const t = g.age / g.life,
      pts = [];
    for (let j = 0; j <= 10; j++) {
      const b = g.a + g.len * j / 10,
        rr = g.r * (1 - .06 * j / 10);
      pts.push(CX + cos(b) * rr, CY + 10 + sin(b) * rr * .5);
    }
    p.fade(sin(PI * t) * .8, () => {
      c.lineCap = 'round';
      p.line(pts, '#e6fff1aa', g.w);
      p.line(pts.slice(0, 12), '#ffffff', g.w * .45);
    });
  }
  for (const n of p.novas) {
    if (n.age > .25) continue;
    const k = 1 - n.age / .25;
    p.glow(CX, CY - 20, 420 * (.4 + n.age * 3), NOVA, k);
    p.glow(CX, CY - 20, 160, WHITE, k);
    p.star(CX, CY - 30, 140 * k, WHITE, n.age * 4);
  }
  if (r?.ice > 0) {
    const k = clamp(r.ice * 2) * ease(clamp(p.frostAge / .4));
    p.fade(k * .55, () => {
      const g = c.createRadialGradient(800, 450, 420, 800, 450, 980);
      g.addColorStop(0, '#d8f4ff00');
      g.addColorStop(1, '#d8f4ffcc');
      p.rect(-20, -20, 1640, 940, g);
    });
  }
}

// The Aegis: a dome of golden hexagons, brightest at the rim, that knits itself
// together from the top, shimmers, flickers before it fails, and ripples when struck.
export function aegis(p, t, left) {
  const R = 112,
    x0 = CX,
    y0 = CY - 14,
    s = 17,
    c = p.c,
    built = p.wardAge * 520,
    fail = left < 1.2 ? .55 + .45 * (sin(t * 38) > 0) : 1;
  c.save();
  c.globalCompositeOperation = 'lighter';
  p.alpha(clamp(left * 2) * fail);
  p.glow(x0, y0, R * 1.5, GOLDEN, .32);
  for (let q = -7; q <= 7; q++) {
    for (let rr = -7; rr <= 7; rr++) {
      const x = s * 1.5 * q,
        y = s * 1.732 * (rr + q / 2),
        d = Math.hypot(x, y);
      if (d > R - s * .5 || y + R > built) continue;
      const rim = (d / R) ** 2.4,
        shimmer = .5 + .5 * sin(d * .07 - t * 5 + Math.atan2(y, x) * 2);
      let hit = 0;
      for (const w of p.ripples) hit = Math.max(hit, Math.exp(-Math.hypot(x - w.x, y - w.y) / 34) * (1 - w.age / .55));
      const a = .08 + rim * .6 + shimmer * .12 + hit * .9,
        hex = [];
      for (let k = 0; k < 6; k++) hex.push(x0 + x + cos(k * PI / 3) * s * .9, y0 + y + sin(k * PI / 3) * s * .9);
      p.fade(a, () => {
        p.line(hex, GOLDEN + '40', 0, true);
        p.line(hex, hit > .2 ? WHITE : '#ffc94d', 1.3, false, true);
      });
    }
  }
  p.ring(x0, y0, R, '#ffd76a', 2.4);
  p.oval(x0, y0 + R * .78, R * 1.02, R * .3, GOLDEN, 2);
  // Living aura: two rune rings turn in opposite directions at the feet, light bands
  // sweep around the dome like orbiting shields, and motes stream upward.
  for (const [rad, dir, n] of [[R * 1.28, 1, 12], [R * 1.5, -1, 18]]) {
    const spin = t * .9 * dir;
    p.oval(x0, y0 + R * .78, rad, rad * .3, GOLDEN + '90', 1.4);
    for (let k = 0; k < n; k++) {
      const a = spin + k * TAU / n;
      p.diamond(x0 + rad * cos(a), y0 + R * .78 + rad * .3 * sin(a), 3.5, 6, '#ffe7a0');
    }
  }
  for (let k = 0; k < 3; k++) {
    const a = t * 2.1 + k * TAU / 3,
      tilt = .35 + .25 * sin(t * .7 + k);
    for (let j = 0; j < 10; j++) {
      const b = a - j * .09;
      p.fade((1 - j / 10) * .85, () => p.line([x0 + R * 1.06 * cos(b), y0 + R * 1.06 * sin(b) * tilt - R * .1 * cos(b + k), x0 + R * 1.06 * cos(b - .09), y0 + R * 1.06 * sin(b - .09) * tilt - R * .1 * cos(b - .09 + k)], j ? '#ffd76a' : WHITE, 4 - j * .3));
    }
    p.glow(x0 + R * 1.06 * cos(a), y0 + R * 1.06 * sin(a) * tilt - R * .1 * cos(a + k), 26, GOLDEN, .9);
  }
  for (let k = 0; k < 14; k++) {
    const q = (t * .6 + k / 14) % 1,
      a = k * 2.39 + t * .4;
    p.fade(sin(q * PI) * .9, () => p.star(x0 + R * .95 * cos(a), y0 + R * .78 - q * R * 1.9, 3 + 2 * sin(k), '#fff2c2', a));
  }
  const pulse = (t * .8) % 1;
  p.fade((1 - pulse) * .6, () => p.ring(x0, y0, R * (1 + pulse * .35), GOLDEN, 2));
  for (const w of p.ripples) {
    const k = 1 - w.age / .55;
    p.ring(x0 + w.x, y0 + w.y, 14 + w.age * 140, WHITE, 3 * k);
    p.glow(x0 + w.x, y0 + w.y, 70, GOLDEN, k);
  }
  c.restore();
}
