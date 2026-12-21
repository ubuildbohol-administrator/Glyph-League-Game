import { drawCast } from './cinematic.js';
import { encase } from './frostbite.js';
import { debris } from './signatures.js';
import { bossFloor } from './quake.js';
import { styles, skinHues } from '../records.js';
import { guardianAura } from './guardians.js';
import { sin, cos, clamp, ease, PI, TAU, CX, CY } from '../../engine/math.js';
import { STAGES, WAVES } from '../../engine/catalog.js';
import { MINT, IVORY, RED, WHITE, GOLD } from '../paint.js';
import { BattleFX } from './effects.js';
import { wound, drawCorpse, GAIT, stride } from './impact.js';
import { drawTunnel, drawWorm, heading } from './burrow.js';
import { crackle, aegis, windWake, shieldImpact } from './spells.js';
import { drawMonster, drawHero3d } from './monsters.js';
import { drawColossus } from './colossus.js';
import { MOVES } from '../../engine/bosses.js';
import { flame } from './mesh.js';
import { godRays, bokeh, flare } from './lighting.js';
import { terrain, telegraph } from './terrain.js';

// Boss attacks: the share of the wind-up spent casting, how many meteors fall, and how much of it each one falls for.
const LAUNCH = .4,
  METEORS = 7,
  FALL = .34;
// Leave room for the boss's horns under the fixed HUD on high jumps.
// This projection does not alter the simulation or its landing position.
function flightHeight(u) {
  if(!u.jump) return 0;
  const crest=sin(PI*u.jump.progress);
  const clearance=u.anchored ? 248 : u.size*.91+74;
  return Math.min(u.lift,Math.max(0,u.y-clearance+22*(1-crest)));
}

export class Arena extends BattleFX {
  // Cache slow scenery separately from combat. Smooth keeps the floor still.
  scenery(stage, t) {
    const main = this.c, lv = stage.theme;
    // When the GPU runs short, Chrome wipes canvases; these two are opaque, so a wiped one shows black until repainted.
    const lost = this.floorLayer?.getContext('2d').isContextLost?.() || this.backdrop?.getContext('2d').isContextLost?.();
    const key = lost ? null : [this.run.level, this.detail, this.opts.low, main.canvas.width].join('/');
    const repaint = () => { this.floorKey = null; };
    const floor = this.floorLayer ??= Object.assign(document.createElement('canvas'), { oncontextrestored: repaint });
    const period = this.opts.low || !this.detail ? Infinity : this.detail === 1 ? .2 : .1;
    this.refreshedFloor = key !== this.floorKey || t - this.floorTime >= period || t < this.floorTime;
    if (this.refreshedFloor) {
      const width = Math.min(1600, main.canvas.width);
      if (floor.width !== width) {
        floor.width = width;
        floor.height = Math.round(width * 9 / 16);
      }
      const c = floor.getContext('2d', {alpha:false});
      c.setTransform(width/1600, 0, 0, floor.height/900, 0, 0);
      this.c = c;
      try {
        // The background and vignette are static, even when masonry moves.
        if (key !== this.floorKey) {
          this.backdrop = Number.isFinite(period) ? Object.assign(document.createElement('canvas'), { oncontextrestored: repaint }) : null;
          if (this.backdrop) {
            this.backdrop.width = width;
            this.backdrop.height = floor.height;
            this.c = this.backdrop.getContext('2d',{alpha:false});
            this.c.setTransform(width/1600,0,0,floor.height/900,0,0);
          }
          this.c.drawImage(this.images[stage.key], 0, 0, 1600, 900);
          this.rect(0, 0, 1600, 900, '#07102420');
          this.vignette(.67);
          this.c = c;
        }
        if (this.backdrop) c.drawImage(this.backdrop,0,0,1600,900);
        terrain(this, t, lv);
        godRays(this, t, lv);
        this.floorKey = lost ? null : key;
        this.floorTime = t;
      } finally { this.c = main; }
    }
    main.drawImage(floor, 0, 0, 1600, 900);
  }

  drawStage(scale = 1) {
    this.bakeSpent = 0;
    const c = this.c,
      t = this.clock,
      r = this.run,
      stage = STAGES[r.level],
      lv = stage.theme;
    const shake = this.opts.low || this.opts.steady ? 0 : this.shake;
    if (!this.opts.low) scale *= 1.006 + .005 * sin(t * .47);
    if (!this.opts.low && this.skillLight > 0) scale *= 1 + .022 * sin(PI * this.skillLight / .65);
    this.group(CX + sin(t * 173) * shake + (this.opts.low ? 0 : sin(t * .52) * 6), CY + cos(t * 143) * shake + (this.opts.low ? 0 : sin(t * .7) * 3), 0, scale * 1.013);
    c.translate(-CX, -CY);
    // Live tracking keeps the jump marker and interrupt word on screen.
    // Zoom about a point between the wizard and the moving guardian.
    const actor=r.units.find(u=>u.live && u.guardian && u.jump?.progress);
    const landing=this.landing;
    if(!this.opts.low && !this.opts.steady && this.opts.cinematics!==false && (actor || landing)) {
      const u=actor || landing.u;
      const k=actor ? sin(PI*u.jump.progress) : sin(PI*landing.age/.58)*(1-landing.age/.58);
      const factor=1+k*(this.opts.subtle ? .023 : actor ? .083 : .107);
      const x=(CX+u.x)/2, y=(CY+u.y-flightHeight(u))/2;
      c.translate(x,y+(actor && !this.opts.subtle ? 22*k : 0));
      c.scale(factor,factor);
      c.translate(-x,-y);
    }
    this.scenery(stage, t);
    if (this.detail && !this.opts.low && !this.opts.subtle) {
      // Drifting foreground particles and distant banks of haze move at different speeds.
      for (let i = 0; i < 4; i++) {
        this.glow(180 + i*405 + sin(t*.17+i)*110, 630 + 55*cos(t*.21+i), 360, stage.tint, .105, .21);
      }
      for (let i=0; i<26; i++) {
        const [x,y,z,a] = this.dust[i];
        const speed = 20 + z*50;
        if (!lv) {
          const px = x + 46*sin(t+a), py = (y+t*speed)%960;
          this.group(px, py, a+t*1.8);
          this.oval(0,0, 2+4*z, 1.8, '#ffe1edac');
          this.end();
          this.glow(px, 750-(py%65), 12, '#7ffaff', .16, .24);
        } else if (lv === 1) {
          const px = x + sin(t*2+a)*12, py = 930-((y+t*speed*2)%970);
          this.line([px,py,px-2,py+8*z], '#ffbc69bd', 2);
          this.glow(px,py,13,'#ff5614',.56);
        } else if (z > .68) {
          const f = (t*.23+a)%1, px = x-480*f, py = y+245*f;
          this.fade(sin(f*PI)*.65, () => {
            this.line([px+48,py-24,px,py], '#b4aeff94', 1.6);
            this.star(px,py,5,WHITE);
          });
        }
      }
    }
    const lights = lv === 0 ? [[151, 332], [1449, 332], [631, 47], [943, 49], [552, 768], [1030, 774]] : [[163, 341], [1442, 345], [555, 786], [1032, 786], [620, 49], [951, 48]];
    for (let [x, y] of lights) {
      const f = .67 + .06 * sin(11 * t + x) + .08 * cos(4 * t + y);
      this.glow(x, y, 104, '#ff9220', f);
      this.star(x, y, 19 * f, '#fff9b5', .05 * sin(t * 7));
    }
    // From stage IV the arena darkens and a blood-red rim pulses like a heartbeat.
    const dread = clamp((r.level - 2) / 7);
    if (dread) {
      const beat = Math.max(0, sin(t * 2.6)) ** 6;
      const g = c.createRadialGradient(800, 430, 240, 800, 430, 900);
      g.addColorStop(0, '#00000000');
      g.addColorStop(1, 'rgba(70,0,10,' + (dread * (.55 + .25 * beat)) + ')');
      this.rect(-20, -20, 1640, 940, g);
    }
    if (r.ice > 0) this.rect(0, 0, 1600, 900, '#4069bb35');
    if (lv === 2 && this.detail) this.glow(1070 + sin(t * .3) * 400, 841, 483, '#7e2bf3', .28);
    this.ambient(t, lv);
    this.glow(CX, CY + 21, 250, '#29ddef', .34, .51);
    this.fade(.51 + .13 * sin(t * 2), () => this.seal(CX, CY + 22, 120 + sin(t * 2) * 4, .55, t * .18, MINT));
    for (let i = 0; i < Math.min(2, r.level); i++) {
      this.fade(.21, () => {
        const rad = i ? 477 : 297,
          ratio = .51,
          angle = t * (i ? -.13 : .193);
        this.oval(CX, CY + 12, rad, rad * ratio, stage.tint, 1.25);
        for (let j = 0; j < 8; j++) {
          let a = j * TAU / 8 + angle;
          this.diamond(CX + rad * cos(a), CY + 12 + rad * ratio * sin(a), 4, 6, stage.tint);
        }
      });
    }
    this.drawEffects(true);
    // Spiral motes trace each spell aura, independently of the fixed HUD.
    if (r.ice > 0) {
      this.fade(clamp(r.ice * 2), () => {
        for (let i = 0; i < (this.opts.low ? 20 : 84); i++) {
          const ax = (i * 181.7 + sin(t + i) * 43) % 1590,
            ay = 40 + (i * 153.4 + t * 75) % 765;
          if (i % 7 === 0) this.icon('frost', ax, ay, 13, '#b6e9ff8c');else this.star(ax, ay, 2.5 + 1.3 * sin(i + t), '#e0f6ffbc', t + i);
        }
      });
    }
    const active = r.units.filter(u => u.live).sort((a, b) => a.y - b.y);
    for (const u of active) if (u.guardian) bossFloor(this,u);
    if (r.lock && r.lock.x != null) {
      const u = r.lock,
        dx = u.x - CX,
        dy = u.y - (this.opts.low ? 0 : flightHeight(u)) - CY;
      this.fade(.53, () => {
        c.setLineDash([3, 10]);
        c.lineDashOffset = -t * 40;
        this.line([CX, CY, u.x, CY+dy], MINT, 2.2);
        c.setLineDash([]);
        const f = t * 1.5 % 1;
        this.star(CX + dx * f, CY + dy * f, 7, IVORY);
      });
    }
    // Falling bodies sort with the living so depth stays correct.
    const bodies = this.corpses.length ? [...active, ...this.corpses].sort((a, b) => a.y - b.y) : active,
      draw = b => b.u ? drawCorpse(this, b) : this.enemy(b);
    for (let b of bodies) if (b.y < CY || b.lift > 0) draw(b);
    this.hero();
    for (let b of bodies) if (b.y >= CY && !b.lift) draw(b);
    if(landing && !this.opts.low && this.opts.cinematics!==false && this.detail) {
      const u=landing.u;
      debris(this,u.x,u.y+(u.anchored?155:u.size*.37),landing.age/.58,u.signature.color,.69);
    }
    this.drawEffects(false);
    this.eclipse();
    bokeh(this, t, lv);
    if (this.skillLight) this.glow(CX, CY, 580, this.heroCol, this.skillLight * .93);
    if (this.flash && !this.opts.low && !this.opts.subtle) this.fade(this.flash * .48, () => this.rect(-20, -20, 1640, 940, this.heroCol));
    if (this.hurt || r.hp <= 3) {
      const k = this.hurt * 1.4 + (r.hp <= 3 ? .24 + .07 * sin(t * 5) : 0);
      const g = c.createRadialGradient(CX, CY, 265, CX, CY, 883);
      g.addColorStop(0, '#ff163200');
      g.addColorStop(1, 'rgba(255,21,50,' + clamp(k) + ')');
      this.rect(-10, -10, 1620, 920, g);
    }
    if (this.cinema?.compact) drawCast(this);
    if (this.screen === 'play' || this.screen === 'pause') this.labels(active.filter(u => !u.burrow && r.visible(u)));
    this.end();
  }

  // The colossus's ranged attack: it casts for the first part, then its fire flies at the mage until the word is typed
  // or it lands. Whatever is still in the air when the word lands veers off and bursts beside the mage.
  eclipse() {
    const r = this.run,
      t = this.clock,
      boss = r.boss;
    this.strays = (this.strays || []).filter(s => {
      const e = (t - s.t0) / s.d;
      if (s.tide) {
        // The tide parts around the mage and gutters out.
        if (e < 1) this.fireWall(s.x0, s.y0, s.R + 240 * e, s.fire, 1 - e, true);
        return e < 1;
      }
      if (e >= 1) {
        this.burst(s.x1, s.y1, s.fire, 26, 1);
        if (this.detail) this.emit('flare', s.x1, s.y1, s.fire, .35, { radius: 240 });
        this.shake = Math.max(this.shake, 4);
        this.sound.cue('impact');
        return false;
      }
      const at = e => [s.x0 + (s.x1 - s.x0) * ease(e), s.y0 + (s.y1 - s.y0) * ease(e) - sin(e * PI) * s.lift];
      this.fireball(...at(e), ...at(Math.max(0, e - .12)), s.size, s.fire);
      return true;
    });
    if (!boss?.live || !boss.fx3d || !boss.attack) return;
    const k = clamp(boss.channel),
      left = 1 - k,
      kind = boss.attack,
      fire = boss.enraged ? '#ff3b2a' : boss.signature.color,
      gather = Math.min(1, k / LAUNCH),
      f = clamp((k - LAUNCH) / (1 - LAUNCH)),
      [mx, my] = boss.fx3d.mouth;
    boss.last = kind;
    boss.lastK = k;
    if (f > 0 && !boss.thrown) {
      boss.thrown = 1;
      this.shake = Math.max(this.shake, 5);
      this.sound.cue('launch');
    }
    if (kind === 'volley') {
      // Sparks pour into the jaw, then five fireballs arc across the arena.
      for (let i = 0; i < 12 && k < LAUNCH; i++) {
        const q = 1 - (k * 3 + i / 12) % 1,
          a = i * 2.4;
        this.glow(mx + cos(a) * 150 * q, my + sin(a) * 90 * q, 6, '#ffd08a', gather * (1 - q * .5));
      }
      this.glow(mx, my, 24 + 70 * gather * (1 - f), fire, .9);
    } else if (kind === 'tide') {
      // Fire pools at its feet, then two walls of flame roll out across the arena toward the mage.
      this.glow(boss.x, boss.y + 30, 80 + 160 * gather, fire, .55 * (1 - f * .6));
      for (const lag of [0, .22]) if (f > lag) this.fireWall(boss.x, boss.y, this.tideRadius(boss) * (f - lag) / (1 - lag * .2), fire, lag ? .6 : 1);
    } else {
      // The sky over the arena glows red, every landing spot is marked, and the meteors fall one after another;
      // the last and largest falls on the mage.
      this.glow(CX + 260, -60, 520, fire, .35 * gather);
      for (let i = 0; i < METEORS; i++) {
        const [x, y] = this.crater(boss, i),
          land = LAUNCH + (i + 1) / METEORS * (1 - LAUNCH);
        if (k < land) {
          const near = clamp(1 - (land - k) / FALL);
          this.oval(x, y, 46 + 16 * (i === METEORS - 1), 20, RED, 2 + 3 * near);
          this.fade(near * .5, () => this.oval(x, y, 46 * near, 20 * near, RED));
        } else this.fade(.8, () => this.oval(x, y, 50, 22, '#140606'));
      }
      let landed = 0;
      while (landed < METEORS - 1 && k >= LAUNCH + (landed + 1) / METEORS * (1 - LAUNCH)) landed++;
      for (; (boss.landed || 0) < landed; boss.landed = (boss.landed || 0) + 1) {
        const [x, y] = this.crater(boss, boss.landed || 0);
        this.burst(x, y, fire, 34, 1.1);
        if (this.detail) this.emit('flare', x, y, fire, .4, { radius: 300 });
        this.emit('ring', x, y, fire, .4, { radius: 90 });
        this.shake = Math.max(this.shake, 6);
        this.sound.cue('impact');
      }
    }
    for (const m of this.missiles(boss, kind, k)) {
      // Each shot lights the floor below it more strongly as it comes down.
      this.glow(m.x, m.gy, m.size * 6, fire, .2 + .7 * m.near, .42);
      this.fireball(m.x, m.y, m.px, m.py, m.size, fire);
    }
    // The mage is lit by the approaching fire.
    if (f > .5) this.glow(CX, CY - 20, 200, fire, .5 * (f - .5) * 2);
    // The countdown: a ring at the mage's feet drains as the attack closes in.
    this.oval(CX, CY + 20, 120, 54, '#0000007a', 7);
    this.oval(CX, CY + 20, 120, 54, left > .35 ? GOLD : RED, 5, -PI / 2, -PI / 2 + TAU * left);
  }

  // Where a meteor of this attack lands: scattered around the mage, the last one on the mage.
  crater(boss, i) {
    if (i === METEORS - 1) return [CX, CY + 10];
    const a = i * 2.4 + (boss.seed || 0),
      d = 170 + (i % 3) * 60;
    return [CX + cos(a) * d, CY + 10 + sin(a) * d * .45];
  }

  // The shots of an attack still in the air at channel k, with a point behind each for its trail.
  missiles(boss, kind, k) {
    const out = [],
      [mx, my] = boss.fx3d.mouth;
    if (kind === 'volley') {
      for (let i = 0; i < 5; i++) {
        // They fan out wide over the arena and curve back in onto the mage.
        const at = f => [mx + (CX + (i - 2) * 24 - mx) * f + (i - 2) * 230 * sin(f * PI), my + (CY - 30 - my) * f - sin(f * PI) * (110 + 50 * (i % 2))],
          f = (k - LAUNCH - i * .06) / .36;
        if (f > 0 && f < 1) {
          const [x, y] = at(f),
            [px, py] = at(Math.max(0, f - .22));
          out.push({ x, y, px, py, size: 22, gy: my + 60 + (CY + 30 - my - 60) * f, near: f });
        }
      }
    } else if (kind === 'meteor') {
      for (let i = 0; i < METEORS; i++) {
        const [tx, ty] = this.crater(boss, i),
          f = 1 - (LAUNCH + (i + 1) / METEORS * (1 - LAUNCH) - k) / FALL,
          at = f => [tx + 260 * (1 - f), ty - 560 * (1 - f)];
        if (f > 0 && f < 1) {
          const [x, y] = at(f),
            [px, py] = at(Math.max(0, f - .3));
          out.push({ x, y, px, py, size: i === METEORS - 1 ? 46 : 28, gy: ty, near: f });
        }
      }
    }
    return out;
  }

  // The dodge word lands: each shot still in the air veers off and bursts beside the mage.
  deflect(boss) {
    const kind = boss.last,
      k = boss.lastK ?? 0,
      fire = boss.enraged ? '#ff3b2a' : boss.signature.color;
    boss.last = null;
    if (!kind || !boss.fx3d || k <= LAUNCH) return;
    this.strays ||= [];
    if (kind === 'tide') {
      this.strays.push({ tide: true, x0: boss.x, y0: boss.y, R: this.tideRadius(boss) * clamp((k - LAUNCH) / (1 - LAUNCH)), fire, t0: this.clock, d: .7 });
      return;
    }
    this.missiles(boss, kind, k).forEach((m, i) => {
      const side = m.x < CX || (m.x === CX && i % 2) ? -1 : 1;
      this.strays.push({ x0: m.x, y0: m.y, x1: CX + side * (150 + 50 * (i % 3)), y1: CY + 40 + 24 * (i % 2), lift: 50, size: m.size, fire, t0: this.clock, d: .38 + .06 * i });
    });
  }

  // A fireball streaking from (px, py) to (x, y): a tapering trail, a burning halo and a white-hot core.
  fireball(x, y, px, py, size, fire) {
    const c = this.c,
      g = c.createLinearGradient(px, py, x, y);
    g.addColorStop(0, fire + '00');
    g.addColorStop(1, fire);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = g;
    c.lineCap = 'round';
    c.lineWidth = size * 1.2;
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(x, y);
    c.stroke();
    c.restore();
    this.glow(x, y, size * 2.6, fire, .9);
    this.glow(x, y, size * (.9 + .1 * sin(this.clock * 40)), '#fff1c4', 1);
  }

  tideRadius(boss) {
    return Math.hypot(CX-boss.x,(CY-boss.y)/.456);
  }

  // A rolling wall of flame: the near half of a ring of radius R around (x, y). With gap it parts in front of the mage.
  fireWall(x, y, R, fire, k, gap = false) {
    const n = this.opts.low || !this.detail ? 10 : 20;
    const arc = Math.atan2((CY-y)/.456,CX-x)-PI/2;
    this.fade(.5 * k, () => this.oval(x, y, R, R * .456, fire, 12, arc, arc+PI));
    for (let j = 0; j < n; j++) {
      const a = PI * (j + .5) / n;
      if (gap && Math.abs(a - PI / 2) < .35) continue;
      this.fade(k, () => flame(this, x + cos(a+arc) * R, y + sin(a+arc) * R * .456, 26 + 9 * sin(this.clock * 7 + j), this.clock + j, fire));
    }
  }

  hero() {
    const r = this.run,
      t = this.clock,
      d = this.face ? 1 : -1;
    let pose = 0,
      w = 127,
      x = CX,
      y = CY - 26 + sin(t * 2.55) * 3,
      gx = 46,
      gy = -43;
    if (r.state === 'lost' || this.hurt > .19) {
      pose = 11;
      w = 119;
      y = CY - 14;
      gx = 42;
      gy = -39;
    } else if (this.power > 0) {
      pose = 10;
      w = 139;
      y -= 13 + 13 * sin(clamp(this.power / .68) * PI);
      gx = 34;
      gy = -56;
    } else if (this.casting > .09) {
      pose = 9;
      w = 163;
      x += d * 9;
      y -= 15 * sin((this.casting - .09) / .33 * PI);
      gx = 64;
      gy = -25;
    } else if (r.input) {
      pose = 8;
      w = 139;
      gx = 52;
      gy = -19;
      y += 5;
    }
    const rank = r.streak >= 30 ? 5 : Math.min(4, Math.floor(r.streak/5));
    const aura = [MINT, '#69ffce', '#74caff', '#ba97ff', GOLD, '#fff6cd'][rank];
    const phase = this.opts.low ? 0 : t;
    if (rank) {
      this.glow(x-d*28,y+8,38,aura,.66);
      this.glow(x+d*gx,y+gy,60,aura,.87);
    }
    if (rank >= 2) this.fade(.55, () => this.seal(CX, CY+20, 145, .47, -phase*.36, aura, 0));
    if (rank >= 3 && !this.opts.subtle) {
      for (const side of [-1,1]) {
        const flick = sin(phase*18)*6;
        this.line([x+side*42,y+35,x+side*73,y+flick,x+side*57,y-5,x+side*81,y-42], aura, 2);
        if (rank === 5) for (let i=0; i<7; i++) {
          const tip = x + side*(152-i*12), h = y-85+i*18+sin(phase*3)*9;
          this.line([x+side*19,y+8,tip-side*35,h+13,tip,h], '#fff1b684', 7-i*.75);
          this.star(tip,h,4,aura);
        }
      }
    }
    if (rank >= 4) this.glow(x,y,176,aura,.47);
    if (rank === 5) y -= 18+sin(phase*3)*4;
    this.oval(CX, CY + 30, 59, 12, '#020f1b78');
    this.glow(CX, CY + 20, 131, this.healing ? '#71ffbf' : MINT, .47, .46);
    const col = this.power > 0 ? this.heroCol : aura;
    if (r.barrier > 0) this.glow(CX, CY, 151, '#ffb541', .43);
    if (this.casting > .09 && !this.opts.low) this.fade(.24, () => this.sprite(9, x - d * 15, y + 9, w, this.face));
    const look = this.book;
    const action=this.reaction;
    this.c.save();
    if(action && !this.opts.low) {
      const f=action.age/action.life, dir=action.dx<0?-1:1;
      const recoil=sin(PI*Math.sqrt(f))*action.strength;
      const slip=action.kind==='dodge', block=action.kind==='block';
      const dx=slip?-action.dy*115:block?action.dx*18:action.dx*46;
      const dy=slip?action.dx*70:block?action.dy*14:action.dy*31-22;
      const lean=dir*(slip?-.32:block?-.14:.46);
      const squash=sin(f*PI*2)*(block ? .04 : .105);
      this.c.translate(x+dx*recoil,y+dy*recoil);
      this.c.rotate(lean*recoil);
      this.c.scale(1+squash,1-squash);
      this.c.translate(-x,-y);
      if(slip || block) this.glow(x,y,127,slip?MINT:GOLD,recoil);
      else this.glow(x,y,134,RED,recoil);
    }
    this.c.save();
    // The 3D mage plays the clip matching the painted pose; Smooth detail keeps the painting.
    const clip = ['idle', 'aim', 'cast', 'surge', 'hurt'][[0, 8, 9, 10, 11].indexOf(pose)],
      at = pose === 9 ? 1 - (this.casting - .09) / .33 : pose === 10 ? 1 - clamp(this.power / .68) : pose === 11 ? (r.state === 'lost' ? 1 : 1 - this.hurt) : t / (pose ? 1.2 : 2.1);
    this.fade(r.invuln > 0 && !this.opts.low ? .87 + .13 * cos(t * 32) : 1, () => {
      if (this.detail && drawHero3d(this, clip, at, pose === 0 || pose === 8, x, y + 58, 150, this.face)) return;
      if (look?.skin) this.c.filter = 'hue-rotate(' + skinHues[look.skin] + 'deg)';
      this.sprite(pose, x, y, w, this.face);
    });
    this.c.restore();
    if (look?.familiar) {
      const fx = x + cos(phase*1.8)*93, fy = y-64+sin(phase*3)*14;
      const tint = styles[look.familiar][1];
      this.glow(fx,fy,36,tint,.8);
      for (const side of [-1,1]) this.oval(fx+side*10,fy-4,8,4+sin(phase*12)*2,tint);
      this.diamond(fx,fy,6,10,WHITE);
    }
    const sx = x + d * gx,
      sy = y + gy;
    this.glow(sx, sy, 45 + sin(t * 6) * 7 + (r.input ? 27 : 0), col, .84);
    if (look?.staff) {
      this.ring(sx,sy,14,styles[look.staff][1],2);
      this.diamond(sx,sy,8,16,styles[look.staff][1]);
    }
    this.star(sx, sy, r.input ? 18 : 10, WHITE, t * .9);
    // The wand tip flares like a light through a lens and throws its light on the floor, brightest as a spell leaves it.
    if (this.detail) {
      const burn = .3 + (r.input ? .25 : 0) + Math.min(1, this.casting * 3) * .6;
      flare(this, sx, sy, col, burn * (.9 + .1 * sin(t * 9)), 150 + 90 * burn);
      this.glow(sx, CY + 24, 120 + 80 * burn, col, .18 * burn, .4);
    }
    for (let i = 0; i < 5; i++) {
      let a = t * 2.24 + i * TAU / 5;
      this.star(sx + cos(a) * 21, sy + 9 * sin(a), i % 2 === 0 ? 3 : 2, WHITE, a);
    }
    this.c.restore();
    if (r.barrier > 0) aegis(this, t, r.barrier);
  }

  enemy(u) {
    if (!this.opts.low && (u.fxWard || u.fxGale || u.fxShock) && !u.jump && !u.burrow) {
      const side=u.x<CX?-1:1;
      const wind=u.fxGale ? sin(PI*u.fxGale/.45) : 0;
      const repel=u.fxWard ? sin(PI*u.fxWard/.32) : 0;
      const jolt=u.fxShock && !this.opts.subtle ? sin(this.clock*109)*u.fxShock : 0;
      const mass=u.guardian ? .18 : 1;
      const lift=mass*u.size*(wind*.39+repel*.18);
      const x=u.x+6*jolt, y=u.y-lift;
      if (wind) windWake(this,x,y,u.size,side,wind,this.clock);
      this.group(x,y,side*mass*(.49*wind+.36*repel)+.105*jolt);
      this.c.translate(-u.x,-u.y);
      this.drawCreature(u);
      this.end();
      if (repel) shieldImpact(this,x-side*u.size*.4,y,u.size,side,repel);
      return;
    }
    if (this.landing?.u===u && !u.jump && !this.opts.low && u.live) {
      const t=this.landing.age/.58;
      const load=sin(t*PI*2)*Math.exp(-t*3.7)*.29;
      const y=u.y+(u.anchored?155:u.size*.37);
      this.group(u.x,y,0,1+load*.57,1-load);
      this.c.translate(-u.x,-y);
      this.drawCreature(u);
      this.end();
      return;
    }
    if (!u.jump || this.opts.low || !u.live) return this.drawCreature(u);
    const c = this.c, j = u.jump, k = j.progress, style = j.style || 'leap',
      feet = u.y + (u.anchored ? 155 : u.size*.37);
    if (style === 'blink' || style === 'sink') return this.vanish(u, j, k, style, feet);
    if (style === 'charge' || style === 'dash') return this.rush(u, j, k, style, feet);
    c.save();
    if(style === 'leap' && this.opts.cinematics!==false && k>0) {
      const dx=j.x-j.fromX;
      this.fade(sin(PI*k),()=>{
        for(let i=-2;i<=2;i++) {
          const trail=[];
          for(let n=0;n<=8;n++) {
            const a=Math.max(0,k-n*.021), y=j.fromY+a*(j.y-j.fromY);
            const h=flightHeight(u)*a*(1-a)/Math.max(.001,k*(1-k));
            trail.push(j.fromX+a*dx,y-h+i*21+sin(i+n*.53)*8);
          }
          this.line(trail,u.signature.color+'62',7);
          this.line(trail,IVORY,1.4);
        }
      });
    }
    const h=flightHeight(u);
    // A glider's shadow stays on the floor under it and shrinks as it rises.
    if (style === 'glide') this.oval(u.x, feet, u.size*.4*(1-h/400), u.size*.09, '#0008198c');
    c.translate(u.x, u.y-h);
    // A leap pitches with its arc; a glide banks into its speed and bobs on its wingbeats.
    c.rotate(style === 'glide' ? clamp(j.vx/5200,-.22,.22) + .03*sin(this.clock*7) : Math.sign(j.x-j.fromX)*.11*sin(k*PI));
    const stretch = style === 'glide' ? .03*sin(this.clock*7) : k > 0 ? sin(k*PI)*.085 : -.08;
    const perspective=1-.28*sin(PI*k)*clamp((365-u.y+h)/110)*(style === 'glide' ? .4 : 1);
    c.scale((1-stretch)*perspective,(1+stretch)*perspective);
    c.translate(-u.x,-u.y);
    this.drawCreature(u);
    c.restore();
  }

  // A ground move: the body leans into the burst and back against the brake, dust kicks off its feet,
  // a dash leaves afterimages, a heavy charge shakes the floor with each stride.
  rush(u, j, k, style, feet) {
    const c = this.c, speed = Math.hypot(j.vx, j.vy), dir = Math.sign(j.vx) || 1;
    const lean = k > 0 ? clamp(j.ax/7000,-.3,.3) + dir*clamp(speed/9000,0,.14) : -dir*.06;
    if (style === 'dash' && k > 0 && this.opts.cinematics !== false) {
      const path = MOVES.dash.path;
      for (const g of [3, 2, 1]) {
        const s = path(clamp(k - g*.07)), b = 4*s*(1-s);
        const gx = j.fromX + (j.x-j.fromX)*s + j.bx*b, gy = j.fromY + (j.y-j.fromY)*s + j.by*b;
        this.fade(.32*(1-g/4)*sin(PI*k), () => {
          c.translate(gx-u.x, gy-u.y);
          this.drawCreature(u);
        });
      }
    }
    // Dust on a timer, so 240 Hz screens kick up no more than 60 Hz ones.
    if (speed > 250 && !this.opts.subtle && !(u.dustAt > this.clock) && (u.dustAt = this.clock + (style === 'charge' ? .04 : .06)))
      this.puff(u.x - dir*u.size*.2, feet, -j.vx*.18 + (Math.random()-.5)*60, -30 - Math.random()*50, style === 'charge' ? 22 : 14, '#968678');
    if (style === 'charge' && speed > 300) this.shake = Math.max(this.shake, this.opts.subtle ? 1 : 2.5);
    this.oval(u.x, feet, u.size*.42, u.size*.1, '#0008198c');
    this.group(u.x, feet, lean);
    c.translate(-u.x, -feet);
    this.drawCreature(u);
    this.end();
  }

  // A teleport: the guardian dissolves to a sliver of shadow and reforms on the far pad, which glows first.
  // A sink: it drops through a burning crack in the floor and bursts up from another.
  vanish(u, j, k, style, feet) {
    const c = this.c, col = u.signature.color, gone = k < .5 ? k*2 : (1-k)*2,
      tx = j.x, ty = j.y + (feet - u.y), r = u.size*.55;
    if (k > 0) {
      // Mark both ends: where it leaves, and where it will come out.
      this.glow(u.x, feet, r*(1+gone), style === 'sink' ? '#2a0c04' : '#09010f', .8*gone, .35);
      if (k < .5) {
        this.glow(tx, ty, r*(.4+k*1.4), col, .55*k*2, .35);
        this.oval(tx, ty, r*(.3+k*1.2), r*(.1+k*.4), col+'aa', 3);
      }
      this.glow(u.x, feet, r*.7, col, .7*sin(PI*gone), .35);
    }
    if (style === 'blink') {
      if (gone >= .98) return;
      // Squeezed thin and tall, fading out (or in) with a few rising sparks of its colour.
      this.fade(1-gone, () => {
        this.group(u.x, feet, 0, 1-.75*gone, 1+.45*gone);
        c.translate(-u.x, -feet);
        this.drawCreature(u);
        this.end();
      });
      for (let i = 0; i < 6 && gone > .05; i++) {
        const q = (this.clock*1.7 + i/6) % 1;
        this.glow(u.x + sin(i*2.1)*u.size*.3, feet - q*u.size*1.4, 7, col, (1-q)*gone);
      }
      return;
    }
    // Sink: clip to the floor line and lower the body through it.
    if (k > 0) this.line([u.x - r*.9, feet, u.x - r*.3, feet + 6, u.x + r*.2, feet - 4, u.x + r*.9, feet + 3], col, 3 + 4*gone);
    c.save();
    c.beginPath();
    c.rect(u.x - u.size*2, feet - u.size*3, u.size*4, u.size*3 + 6);
    c.clip();
    c.translate(0, gone*u.size*1.5);
    this.drawCreature(u);
    c.restore();
  }

  drawCreature(u) {
    if (u.burrow) return drawTunnel(this, u, this.clock);
    if (u.anchored) {
      if (u.awakened) {
        const col = u.finalPhase ? GOLD : '#ff6054';
        const count = u.finalPhase ? 12 : 6;
        this.glow(u.x, u.y, 265, col, .38);
        for (let i = 0; i < count; i++) {
          const angle = i*TAU/count + (this.opts.low ? 0 : this.clock*.42);
          this.diamond(u.x+cos(angle)*185, u.y+sin(angle)*111, 6, 13, col);
        }
      }
      u.fx3d = drawColossus(this, u);
      if(this.run.ice>0) encase(this,u.x,u.y+65,u.size,Math.min(1,this.frostAge*3,this.run.ice*2),u.phase);
      return;
    }
    const t = u.walk,
      freeze = this.run.ice > 0,
      focus = this.run.lock === u;
    const w = u.size * (1 + .061 * sin(u.a) * u.r);
    const wave = sin(t * (u.type === 'fast' ? 8 : 3.3) + u.phase);
    // Legged foes walk: the body rises mid-stride, sways onto each foot and squashes as it lands.
    const legs = GAIT[u.type],
      s = legs ? stride(u) : 0,
      land = legs ? (1 - Math.abs(sin(s))) ** 6 : 0,
      pulse = u.type === 'evolver' ? sin(t * 5 + u.phase) * .05 : 0,
      worm = u.type === 'burrower';
    // Badly hurt foes sink low and drag themselves forward with a limping lurch.
    const hurt = wound(u),
      crawl = hurt >= .5 ? hurt : hurt * .5,
      limp = Math.abs(sin(t * 1.7 + u.phase));
    const y = u.y - 6 + (legs ? -Math.abs(sin(s)) * w * .04 : worm ? 0 : wave * 5.2) * (1 - crawl * .7) + w * .08 * crawl - limp * 7 * crawl;
    const c = this.c,
      col = freeze ? '#74e8ff' : u.color;
    const greater = u.guardian;
    const appear = this.opts.low || u.jump ? 1 : ease(u.age / (greater ? .67 : .32)),
      grow = worm ? 1 : appear;
    // Recoil from the last hit, thrown away from the mage.
    c.save();
    c.translate((u.fxp || 0) * (u.fxdx || 0), (u.fxp || 0) * (u.fxdy || 0) * .6);
    if (greater && !u.jump) {
      telegraph(this, u, this.clock);
      const a = this.clock * (u.type === 'boss' ? .51 : -.43);
      this.fade((1 - appear) * .8 + .4, () => {
        this.seal(u.x, u.y + w * .34, w * .72, .42, a, col, 0);
        for (let j = 0; j < 5; j++) {
          const angle = a + j * TAU / 5;
          this.star(u.x + sin(angle) * w * .60, u.y + cos(angle) * w * .50, 6, col, angle);
        }
      });
    }
    if (!u.jump) this.oval(u.x, u.y + w * .4, w * .42, w * .103, '#0008198c');
    this.glow(u.x, u.y, w * 1.13, col, focus ? .59 : .36);
    this.glow(u.x, u.y + w * .39, w * .75, col, .43, .28);
    if (focus || u.r < .31) {
      this.oval(u.x, u.y + w * .39, w * .55, w * .165, focus ? MINT : RED, 2.1);
      for (let j = 0; j < 3; j++) {
        let a = this.clock * 2 + j * TAU / 3;
        this.star(u.x + cos(a) * w * .55, u.y + w * (.39 + .165 * sin(a)), 6, focus ? IVORY : RED);
      }
    }
    this.group(u.x, y - (greater ? (1 - appear) * 90 : 0), 0, grow * (1 + .06 * crawl) * (1 + .035 * land + pulse), grow * (1 - .2 * crawl) * (1 - .05 * land - pulse));
    this.alpha(grow);
    for (let i = 0; i < 6; i++) {
      const a = t * 2 + i * TAU / 6 + u.phase;
      const y0 = (t * .69 + i * .19) % 1;
      this.fade(sin(y0 * PI) * .8, () => this.star(cos(a) * w * .51, w * (.52 - y0), 2.9 + 1.4 * sin(a), col, a));
    }
    const lean = crawl * ((u.x > CX ? -.24 : .24) + .08 * sin(t * 1.7 + u.phase));
    const tilt = (u.type === 'fast' ? -.16 * cos(u.a) + .071 * wave : legs ? .06 * sin(s) : .045 * wave) * (1 - crawl * .6) + lean;
    // Later stages: a crimson miasma clings to every foe, and minions streak forward when they lunge.
    const dread = clamp((this.run.level - 2) / 7);
    if (dread) {
      this.glow(0, w * .1, w * .85, '#ff0a2a', dread * (.22 + .1 * sin(this.clock * 3 + u.phase)), .3);
      for (let i = 0; i < 5; i++) {
        const k = (this.clock * .5 + i / 5 + u.phase) % 1;
        this.fade(dread * sin(k * PI) * .5, () => this.oval(sin(i * 2.4 + u.phase) * w * .3, w * (.35 - k * .7), w * (.09 + k * .12), w * (.07 + k * .09), '#12000a'));
      }
      this.fade(dread * (.7 + .3 * sin(this.clock * 7 + u.phase)), () => {
        for (const side of [-1, 1]) this.glow(side * w * .07, -w * .13, w * .07, '#ff2236', 1, .2);
      });
    }
    const lunge = u.guardian ? 0 : WAVES[this.run.level].lunge * Math.max(0, sin(u.walk * 1.7 + u.phase)) ** 12;
    if (lunge > .12 && !freeze) {
      const dx = u.x - CX, dy = u.y - CY, d = Math.hypot(dx, dy) || 1;
      for (let i = -2; i <= 2; i++) {
        const ox = -dy / d * i * w * .09, oy = dx / d * i * w * .09;
        this.fade(Math.min(1, lunge) * (.8 - Math.abs(i) * .2), () => this.line([ox, oy, ox + dx / d * w * .9 * lunge, oy + dy / d * w * .9 * lunge], '#ff3048', 2.4));
      }
    }
    guardianAura(this, u, w);
    const raise=u.jump && !this.opts.low ? sin(PI*u.jump.progress) : 0;
    if (worm) drawWorm(this, 0, w * .3, w, heading(u), t + u.phase, appear, clamp((u.fxFlash || 0) / .17));
    else drawMonster(this, u, 0, 0, w, { tilt, raise, shadow:!raise, flash: clamp((u.fxFlash || 0) / .17), bake: true });
    if (hurt) this.glow(0, w * .12, w * .5, '#ff1a2e', .1 + .12 * hurt * (.6 + .4 * sin(this.clock * 6)));
    if (u.fxFlash > 0) {
      this.glow(0, 0, w, WHITE, u.fxFlash * 2.4);
    }
    if (u.fxShock > 0) crackle(this, w, clamp(u.fxShock / .3));
    if (u.guardian) {
      this.glow(0, -w * .20, w * .36, col, .64, .22);
      this.star(0, -w * .20, 9, IVORY, t * .62);
    }
    if (u.type === 'evolver') {
      for (let i = 0; i < 2; i++) this.oval(0, 0, w * .61, w * .24, col, 1.6, t + i * PI, t + i * PI + 2.58, .24);
    }
    if (freeze) encase(this,0,-w*.12,w*1.19,Math.min(1,this.frostAge*3,this.run.ice*2),u.phase);
    this.end();
    c.restore();
  }
  // Choose a free nameplate position. A locked enemy always gets first choice.
  labels(units) {
    const r = this.run,
      t = this.clock,
      rects = [],
      pos = [];
    // Leave space for transient notices and the boss bar.
    if (units.some(u => u.guardian)) rects.push({
      x: 1189,
      y: 154, hh: 52,
      w: 295
    });
    if (units.some(u => u.guardian && u.channel > .52) || this.toast || this.announce || r.level === 0 && r.elapsed < 17 || this.error) rects.push({
      x: CX,
      y: this.announce ? 668 : 681,
      w: 640
    });
    if (this.hover.startsWith('skill')) rects.push({
      x: CX,
      y: 729,
      w: 1200
    });
    const order = [...units].sort((a, b) => (b === r.lock) - (a === r.lock) || a.id - b.id);
    for (const u of order) {
      const focused = u === r.lock;
      const size = u.guardian ? 31 : focused ? 30 : 27,
        len = this.width(u.word, size, 'JostBold', 1.15),
        w = Math.max(len + 37, u.role ? 108 : 82);
      let best = Infinity, x = u.x, y = u.y;
      // Keep a guardian's word by the marked landing site during the leap.
      const anchor = u.jump || u;
      const top = anchor.y - u.size * .53 - 32,
        bt = anchor.y + u.size * .43 + 27;
      const overlap = (a, b, x1, y1, hw, hh) => Math.max(0, hw + w / 2 - Math.abs(a - x1)) * Math.max(0, hh + (u.role ? 37 : 24) - Math.abs(b - (u.role ? 13 : 0) - y1));
      // Overlap penalties only add to the cost. Stop as soon as the current
      // placement cannot win, keeping the original order for tied positions.
      function consider(a, b, cost) {
        if (cost >= best) return;
        a = clamp(a, w / 2 + 30, 1570 - w / 2);
        b = clamp(b, u.role ? 161 : 130, 719);
        cost += overlap(a, b, CX, CY - 20, 71, 78) * .6;
        if (cost >= best) return;
        for (const q of rects) {
          cost += overlap(a, b, q.x, q.y, q.w * .5 + 7, q.hh ?? 27) * 10;
          if (cost >= best) return;
        }
        for (const q of units) {
          cost += overlap(a, b, q.jump?.x ?? q.x, (q.jump?.y ?? q.y) - 4, q.size * .35, q.size * .38) * .36;
          if (cost >= best) return;
        }
        best = cost;
        x = a;
        y = b;
      }
      consider(anchor.x, top, 0);
      if (best > 0) {
        consider(anchor.x, bt, 35);
        for (const bias of [49, -49, 91, -91]) {
          consider(anchor.x + bias, top, Math.abs(bias) * .5);
          consider(anchor.x + bias, bt, 35 + Math.abs(bias) * .5);
        }
        for (const side of [-1, 1]) {
          const edge = anchor.x + side * (w * .5 + u.size * .54);
          consider(edge, anchor.y - 14, 60);
          consider(edge, anchor.y + 36, 65);
        }
        for (let i = 1; i < 5 && best > 80 + i * 22; i++) {
          consider(anchor.x, top - i * 45, 80 + i * 22);
          consider(anchor.x, bt + i * 45, 95 + i * 22);
        }
      }
      rects.push({
        x,
        y: u.role ? y-13 : y,
        hh: u.role ? 40 : 27,
        w
      });
      pos.push({
        x,
        y,
        w,
        u,
        size,
        focused,
        len
      });
    }
    for (const {
      x,
      y,
      w,
      u,
      focused,
      size,
      len
    } of pos.reverse()) {
      const k = focused ? r.input.length : 0,
        err = focused && this.error > .02;
      let color = err ? RED : focused ? MINT : u.r < .31 ? '#ff9478' : u.color;
      if (Math.abs(x - u.x) > 22 || Math.abs(y - u.y) > u.size * .7 + 31) this.line([u.x, u.y - (this.opts.low ? 0 : flightHeight(u)), x, y], color + 'b5', 1.4);
      this.group(x + (err && !this.opts.low ? sin(this.clock * 130) * 3 : 0), y);
      if (u.burn > 0) this.glow(0, 15, 80, '#ff6220', .8);
      if (u.role) {
        this.box(-49, -49, 98, 21, '#071123eb', color, 5, 1);
        this.text(u.role === 'Assassin' && u.trigger < 1.25 ? 'DASH !' : u.role, 0, -39, 14, WHITE, 'JostBold');
      }
      if (focused) this.glow(0, 0, w, color, .46, .36);
      this.box(-w / 2, -23, w, 46, focused ? '#062730f7' : '#060d1cf1', focused ? color : color + 'c0', 8, focused ? 2.3 : 1.5);
      const side = y > u.y ? -1 : 1;
      this.diamond(0, side * 23, 4.7, 4.7, color);
      if (u.max > 1) {
        const n = u.max;
        for (let i = 0; i < n; i++) this.diamond(11 * (i - (n - 1) / 2), -side * 23, 4.5, 4.5, i < u.hp ? color : '#424759');
      }
      // The word in up to three cached runs: typed letters, the wrong letter, the rest.
      let tx = -len / 2;
      const wrong = err && k < u.word.length ? 1 : 0;
      for (const [part, tone] of [[u.word.slice(0, k), MINT], [u.word.slice(k, k + wrong), RED], [u.word.slice(k + wrong), WHITE]]) {
        if (!part) continue;
        // The caret sits under the next letter to type.
        if (focused && tone !== MINT && tx === (k ? -len / 2 + this.width(u.word.slice(0, k), size, 'JostBold', 1.15) + 1.15 : -len / 2)) this.rect(tx, 15, this.width(part[0], size, 'JostBold'), 2.4, color);
        this.text(part, tx, -1, size, tone, 'JostBold', 'left', 1.15);
        tx += this.width(part, size, 'JostBold', 1.15) + 1.15;
      }
      this.end();
    }
  }
}
