import { guardianAura } from './guardians.js';
import { sin, cos, clamp, ease, PI, TAU, CX, CY } from '../../engine/math.js';
import { STAGES } from '../../engine/catalog.js';
import { MINT, IVORY, RED, WHITE } from '../paint.js';
import { BattleFX } from './effects.js';
import { wound, drawCorpse, GAIT, stride } from './impact.js';
import { drawTunnel, drawWorm, heading } from './burrow.js';
import { crackle, aegis } from './spells.js';
import { terrain, telegraph } from './terrain.js';
export class Arena extends BattleFX {
  drawStage(scale = 1) {
    const c = this.c,
      t = this.clock,
      r = this.run,
      lv = r.level,
      stage = STAGES[lv];
    const shake = this.opts.low ? 0 : this.shake;
    if (!this.opts.low) scale *= 1.006 + .005 * sin(t * .47);
    if (!this.opts.low && this.skillLight > 0) scale *= 1 + .022 * sin(PI * this.skillLight / .65);
    this.group(CX + sin(t * 173) * shake + (this.opts.low ? 0 : sin(t * .52) * 6), CY + cos(t * 143) * shake + (this.opts.low ? 0 : sin(t * .7) * 3), 0, scale * 1.013);
    c.translate(-CX, -CY);
    c.drawImage(this.images[stage.key], 0, 0, 1600, 900);
    this.rect(0, 0, 1600, 900, '#07102420');
    const lights = lv === 0 ? [[151, 332], [1449, 332], [631, 47], [943, 49], [552, 768], [1030, 774]] : [[163, 341], [1442, 345], [555, 786], [1032, 786], [620, 49], [951, 48]];
    for (let [x, y] of lights) {
      const f = .67 + .06 * sin(11 * t + x) + .08 * cos(4 * t + y);
      this.glow(x, y, 104, '#ff9220', f);
      this.star(x, y, 19 * f, '#fff9b5', .05 * sin(t * 7));
    }
    this.vignette(.67);
    terrain(this, t, lv);
    if (r.ice > 0) this.rect(0, 0, 1600, 900, '#4069bb35');
    if (lv === 2) this.glow(1070 + sin(t * .3) * 400, 841, 483, '#7e2bf3', .28);
    this.ambient(t, lv);
    this.glow(CX, CY + 21, 250, '#29ddef', .34, .51);
    this.fade(.51 + .13 * sin(t * 2), () => this.seal(CX, CY + 22, 120 + sin(t * 2) * 4, .55, t * .18, MINT));
    for (let i = 0; i < lv; i++) {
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
    if (r.lock && r.lock.x != null) {
      const u = r.lock,
        dx = u.x - CX,
        dy = u.y - CY;
      this.fade(.53, () => {
        c.setLineDash([3, 10]);
        c.lineDashOffset = -t * 40;
        this.line([CX, CY, u.x, u.y], MINT, 2.2);
        c.setLineDash([]);
        const f = t * 1.5 % 1;
        this.star(CX + dx * f, CY + dy * f, 7, IVORY);
      });
    }
    // Falling bodies sort with the living so depth stays correct.
    const bodies = [...active, ...this.corpses].sort((a, b) => a.y - b.y),
      draw = b => b.u ? drawCorpse(this, b) : this.enemy(b);
    for (let b of bodies) if (b.y < CY) draw(b);
    this.hero();
    for (let b of bodies) if (b.y >= CY) draw(b);
    this.drawEffects(false);
    if (this.skillLight) this.glow(CX, CY, 580, this.heroCol, this.skillLight * .93);
    if (this.flash && !this.opts.low) this.fade(this.flash * .48, () => this.rect(-20, -20, 1640, 940, this.heroCol));
    if (this.hurt || r.hp <= 3) {
      const k = this.hurt * 1.4 + (r.hp <= 3 ? .24 + .07 * sin(t * 5) : 0);
      const g = c.createRadialGradient(CX, CY, 265, CX, CY, 883);
      g.addColorStop(0, '#ff163200');
      g.addColorStop(1, 'rgba(255,21,50,' + clamp(k) + ')');
      this.rect(-10, -10, 1620, 920, g);
    }
    if (this.screen === 'play' || this.screen === 'pause') this.labels(active.filter(u => !u.burrow));
    this.end();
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
    this.oval(CX, CY + 30, 59, 12, '#020f1b78');
    this.glow(CX, CY + 20, 131, this.healing ? '#71ffbf' : MINT, .47, .46);
    const col = this.power > 0 ? this.heroCol : MINT;
    if (r.barrier > 0) this.glow(CX, CY, 151, '#ffb541', .43);
    if (this.casting > .09 && !this.opts.low) this.fade(.24, () => this.sprite(9, x - d * 15, y + 9, w, this.face));
    this.fade(r.invuln > 0 && !this.opts.low ? .87 + .13 * cos(t * 32) : 1, () => this.sprite(pose, x, y, w, this.face));
    const sx = x + d * gx,
      sy = y + gy;
    this.glow(sx, sy, 45 + sin(t * 6) * 7 + (r.input ? 27 : 0), col, .84);
    this.star(sx, sy, r.input ? 18 : 10, WHITE, t * .9);
    for (let i = 0; i < 5; i++) {
      let a = t * 2.24 + i * TAU / 5;
      this.star(sx + cos(a) * 21, sy + 9 * sin(a), i % 2 === 0 ? 3 : 2, WHITE, a);
    }
    if (r.barrier > 0) aegis(this, t, r.barrier);
  }

  enemy(u) {
    if (u.burrow) return drawTunnel(this, u, this.clock);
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
    const appear = this.opts.low ? 1 : ease(u.age / (greater ? .67 : .32)),
      grow = worm ? 1 : appear;
    // Recoil from the last hit, thrown away from the mage.
    c.save();
    c.translate((u.fxp || 0) * (u.fxdx || 0), (u.fxp || 0) * (u.fxdy || 0) * .6);
    if (greater) {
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
    this.oval(u.x, u.y + w * .4, w * .42, w * .103, '#0008198c');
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
    guardianAura(this, u, w);
    if (worm) drawWorm(this, 0, w * .3, w, heading(u), t + u.phase, appear);else this.sprite(u.sprite, 0, 0, w, u.x > CX, tilt);
    if (hurt) this.glow(0, w * .12, w * .5, '#ff1a2e', .1 + .12 * hurt * (.6 + .4 * sin(this.clock * 6)));
    if (u.fxFlash > 0) {
      if (worm) drawWorm(this, 0, w * .3, w, heading(u), t + u.phase, appear, clamp(u.fxFlash / .17));else this.whiteSprite(u.sprite, 0, 0, w, u.x > CX, tilt, clamp(u.fxFlash / .17));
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
    if (freeze) {
      this.fade(Math.min(1, this.run.ice * 2), () => {
        const f = w * .57;
        this.line([0, -f, f * .83, -f * .53, f * .98, f * .39, f * .37, f, -f * .6, f * .82, -f, f * .11, -f * .78, -f * .7], this.linear(-f, -f, f, f, '#fffaffaa', '#64ddff36', '#87f0ffba'), 0, true);
        this.line([0, -f, f * .83, -f * .53, f * .98, f * .39, f * .37, f, -f * .6, f * .82, -f, f * .11, -f * .78, -f * .7], '#bffaff', 2, false, true);
        this.icon('frost', f * .62, f * .5, 24, WHITE);
      });
    }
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
      y: 135,
      w: 295
    });
    if (units.some(u => u.guardian && u.channel > .76) || this.toast || this.announce || r.level === 0 && r.elapsed < 17 || this.error) rects.push({
      x: CX,
      y: this.announce ? 668 : 681,
      w: 480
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
        w = Math.max(len + 37, 82);
      let best = Infinity,
        x = u.x,
        y = u.y,
        candidates = [];
      const top = u.y - u.size * .53 - 32,
        bt = u.y + u.size * .43 + 27;
      for (let bias of [0, 49, -49, 91, -91]) {
        candidates.push([u.x + bias, top, Math.abs(bias) * .5], [u.x + bias, bt, 35 + Math.abs(bias) * .5]);
      }
      for (let s of [-1, 1]) candidates.push([u.x + s * (w * .5 + u.size * .54), u.y - 14, 60], [u.x + s * (w * .5 + u.size * .54), u.y + 36, 65]);
      for (let i = 1; i < 5; i++) candidates.push([u.x, top - i * 45, 80 + i * 22], [u.x, bt + i * 45, 95 + i * 22]);
      const overlap = (a, b, x1, y1, hw, hh) => Math.max(0, hw + w / 2 - Math.abs(a - x1)) * Math.max(0, hh + 24 - Math.abs(b - y1));
      for (let [a, b, cost] of candidates) {
        a = clamp(a, w / 2 + 30, 1570 - w / 2);
        b = clamp(b, 130, 719);
        cost += overlap(a, b, CX, CY - 20, 71, 78) * .6;
        if (Math.abs(a - 800) < 210 && b < 130) cost += 400;
        if (a < 495 && b < 130) cost += 7200;
        for (let q of rects) cost += overlap(a, b, q.x, q.y, q.w * .5 + 7, 27) * 10;
        for (let q of units) cost += overlap(a, b, q.x, q.y - 4, q.size * .35, q.size * .38) * .36;
        if (cost < best) {
          best = cost;
          x = a;
          y = b;
        }
      }
      rects.push({
        x,
        y,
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
      if (Math.abs(x - u.x) > 22 || Math.abs(y - u.y) > u.size * .7 + 31) this.line([u.x, u.y, x, y], color + 'b5', 1.4);
      this.group(x + (err && !this.opts.low ? sin(this.clock * 130) * 3 : 0), y);
      if (focused) this.glow(0, 0, w, color, .46, .36);
      this.box(-w / 2, -23, w, 46, focused ? '#062730f7' : '#060d1cf1', focused ? color : color + 'c0', 8, focused ? 2.3 : 1.5);
      const side = y > u.y ? -1 : 1;
      this.diamond(0, side * 23, 4.7, 4.7, color);
      if (u.max > 1) {
        const n = u.max;
        for (let i = 0; i < n; i++) this.diamond(11 * (i - (n - 1) / 2), -side * 23, 4.5, 4.5, i < u.hp ? color : '#424759');
      }
      let tx = -len / 2;
      for (let i = 0; i < u.word.length; i++) {
        const ch = u.word[i],
          tw = this.width(ch, size, 'JostBold');
        if (i === k && focused) this.rect(tx, 15, tw, 2.4, color);
        this.text(ch, tx, -1, size, i < k ? MINT : err && k === i ? RED : WHITE, 'JostBold', 'left');
        tx += tw + 1.15;
      }
      this.end();
    }
  }
}
