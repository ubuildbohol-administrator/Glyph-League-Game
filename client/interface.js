import { sin, cos, clamp, mix, PI, TAU, CX } from '../engine/math.js';
import { STAGES, SKILLS, RELICS } from '../engine/catalog.js';
const ALL_RELICS = RELICS.flat();
import { DIM, GOLD, MINT, IVORY, RED, WHITE } from './paint.js';
import { Arena } from './animations/world.js';
import { scoreLine } from '../engine/match.js';
import { bars } from './animations/dissolve.js';
const pad = n => String(n).padStart(2, '0');
const numeral = n => Math.round(n).toLocaleString('en-US');
export class Interface extends Arena {
  area(id, x, y, w, h, tip = '') {
    if (this.passive) return false;
    this.regions.push({
      id,
      x,
      y,
      w,
      h,
      tip
    });
    return this.hover === id || this.focus === id;
  }

  circleButton(id, icon, x, y, tip, rad = 25) {
    const active = this.area(id, x - rad - 3, y - rad - 3, rad * 2 + 6, rad * 2 + 6, tip);
    if (active) this.glow(x, y, rad * 2.3, GOLD, .36);
    this.oval(x, y, rad, rad, active ? '#3a3328' : '#061323ce');
    this.ring(x, y, rad, active ? GOLD : '#dfc89990', 1.4);
    this.icon(icon, x, y, rad * .93, active ? '#ffe9a4' : IVORY, 1.92);
  }

  topControls(play = false) {
    if (play) this.circleButton('pause', 'pause', 1534, 57, 'Pause  /  Esc', 26);else this.circleButton('fullscreen', this.full ? 'exitfull' : 'full', 1534, 57, this.full ? 'Exit full screen' : 'Full screen', 26);
    this.circleButton('mute', this.opts.mute ? 'mute' : 'sound', 1463, 57, this.opts.mute ? 'Unmute audio' : 'Mute audio', 26);
  }

  action(id, label, x, y, w = 366, icon = 'play', primary = true, shortcut = '') {
    const h = primary ? 69 : 58,
      hot = this.area(id, x - w / 2 - 6, y - h / 2 - 3, w + 12, h + 6);
    this.group(x, y, 0, hot && !this.opts.low ? 1.025 : 1);
    let bg = primary ? this.linear(0, -34, 0, 34, ...(hot ? ['#fffada', '#ffe59d', '#edbb6a'] : ['#ffecb4', '#f5d28a', '#dba559'])) : hot ? '#2b4051' : '#0a192bdd';
    let stroke = primary ? '#ffdf93' : hot ? GOLD : '#b19e7b';
    const fg = primary ? '#21180f' : IVORY;
    if (primary) this.glow(0, 0, w * .93, '#ff9d28', hot ? .32 : .17, .30);
    const plaque = (a, b, fill, lw) => {
      let points = [-a + 13, -b, a - 13, -b, a - 7, -b + 8, a - 7, -14, a + 6, 0, a - 7, 14, a - 7, b - 8, a - 13, b, -a + 13, b, -a + 7, b - 8, -a + 7, 14, -a - 6, 0, -a + 7, -14, -a + 7, -b + 8];
      this.line(points, fill, lw, !lw, true);
    };
    plaque(w / 2, h / 2, bg);
    plaque(w / 2 + 4, h / 2 + 4, stroke, 1.3);
    plaque(w / 2 - 4, h / 2 - 4, primary ? '#93612b' : '#897b65', 1);
    const shift = shortcut ? 17 : 0,
      sz = primary ? 22 : 18,
      step = primary ? 2.3 : 1.7;
    const tw = this.width(label.toUpperCase(), sz, 'JostBold', step);
    if (icon) this.icon(icon, -tw / 2 - 23 - shift, 0, 24, fg, 2.15);
    this.caps(label, (icon ? 13 : 0) - shift, 0, sz, fg, step);
    if (shortcut) {
      this.box(w / 2 - 72, -12, 47, 24, '#37231114', '#744b2e94', 3, 1);
      this.caps(shortcut, w / 2 - 48, 0, 11.5, '#5a3920', .65);
    }
    if (primary) {
      const t = this.time * .32 % 1;
      if (!this.opts.low) this.fade(sin(t * PI), () => this.star(mix(-w / 2 + 14, w / 2 - 14, t), -h / 2 - 3, 10, IVORY, .15));
    }
    this.end();
  }

  link(id, txt, x, y, icon = '', size = 20) {
    const w = this.width(txt, size, 'JostBold') + (icon ? 38 : 0),
      hot = this.area(id, x - w / 2 - 15, y - 21, w + 30, 42);
    if (hot) {
      this.glow(x, y, 1.05 * w, GOLD, .17, .4);
      this.line([x - w / 2, y + 20, x + w / 2, y + 20], GOLD, 1);
    }
    if (icon) this.icon(icon, x - w / 2 + 12, y, size + 3, hot ? IVORY : GOLD);
    this.text(txt, x + (icon ? 18 : 0), y, size, hot ? '#ffeaaa' : IVORY, 'JostBold');
  }

  panelFrame(x, y, w, h) {
    this.box(x, y, w, h, this.linear(x, y, x + w, y + h, '#102638fa', '#071220fa', '#101c2efa'), '#c4a775', 19, 1.6);
    this.box(x + 6, y + 6, w - 12, h - 12, null, '#daba7648', 16, 1);
    for (let [a, b] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
      this.group(a, b, 0, a === x ? 1 : -1, b === y ? 1 : -1);
      this.line([0, 65, 0, 19, 19, 0, 65, 0], GOLD, 2);
      this.star(12, 12, 9, GOLD, PI / 4);
      this.end();
    }
  }

  drawHUD() {
    const r = this.run,
      t = this.clock,
      stats = r.stats(true),
      stage = STAGES[r.level];
    this.vfade(0, 151, '#020712fa', '#030c1cbe', '#050b1600');
    this.vfade(705, 201, '#03091700', '#020a19da', '#020818ff');
    this.topControls(true);
    this.caps(this.ranked ? 'Ranked' : this.duel ? 'Versus' : this.race?.period || (r.endless ? 'Round ' + r.round : r.expedition ? r.schoolName : 'Practice'), 1135, 56, 15, this.ranked || this.duel ? GOLD : DIM, 2.3);
    if (this.race) {
      const second = Math.floor(this.tick / 60);
      const pace = this.ghost ? (second ? this.ghost.splits[second-1] ?? this.ghost.score : 0) : 0;
      const delta = r.score - pace;
      this.text(this.ghost ? 'Ghost  ' + (delta>=0 ? '+' : '') + delta : 'Set your pace', 1135, 87, 17, delta>=0 ? MINT : RED);
    }
    // Vitality and streak
    this.oval(81, 63, 42, 42, '#102232');
    this.ring(81, 63, 43, GOLD, 1.6);
    this.c.save();
    this.c.beginPath();
    this.c.arc(81, 63, 39, 0, TAU);
    this.c.clip();
    this.sprite(0, 76, 83, 112);
    this.end();
    this.ring(81, 63, 39, '#d6c39e80', 1.2);
    this.diamond(81, 106, 5, 7, GOLD);
    this.caps('Vitality', 143, 32, 15, IVORY, 2, 'left');
    this.text(bars(r.hp) + ' / ' + r.maxHP, 434, 32, 19, r.hp <= 3 ? RED : IVORY, 'JostBold', 'right');
    this.box(141, 48, 294, 21, '#160e20', '#d4bc8bb8', 6, 1.4);
    const len = 284 / r.maxHP,
      health = this.linear(0, 50, 0, 66, '#ffaaa5', '#f15964', '#c42a4e');
    for (let i = 0; i < r.maxHP; i++) {
      this.box(147 + i * len, 52, len - 3, 13, '#493045', null, 2);
      const part = clamp(r.hp - i);
      if (part > 0) this.box(147 + i * len, 52, (len - 3) * part, 13, health, null, 2);
    }
    this.caps('Streak', 144, 91, 13.5, DIM, 1.7, 'left');
    this.text(r.streak, 222, 90, 21, r.streak ? GOLD : WHITE, 'JostBold', 'left');
    if (r.streak >= 5) this.text('×' + +r.multiplier.toFixed(2), 272, 90, 20, GOLD, 'JostBold', 'left');
    for (let [j, rel] of r.relics.entries()) {
      let artifact = ALL_RELICS.find(q => q.title === rel);
      this.icon(artifact.icon, 390 + j * 38, 89, 22, artifact.color);
    }
    this.caps('Level ' + stage.numeral + '   ·   ' + stage.name, CX, 31, 17, GOLD, 3);
    const clock = r.timer(),
      remaining = clock.up ? Math.floor(clock.seconds) : Math.ceil(clock.seconds - 1e-7);
    const tone = !clock.up && remaining <= 10 ? '#ffaea3' : IVORY;
    // Out of time on a normal stage: the stage goes on until every monster is down.
    if (!clock.up && !remaining) this.caps('Clear the arena', CX, 112, 13, '#ffaea3', 2.4);
    this.text(pad(Math.floor(remaining / 60)) + ':' + pad(remaining % 60), CX, 77, 46, tone, 'JostBold', 'center', 2);
    for (let s of [-1, 1]) {
      this.diamond(CX + s * 100, 76, 5, 7, GOLD);
      this.line([CX + s * 109, 76, CX + s * 188, 76], this.linear(CX, 76, CX + s * 185, 76, GOLD, GOLD + '00'), 1.25);
    }
    this.caps('Score', 1386, 32, 15, GOLD, 2, 'right');
    this.text(numeral(r.score), 1388, 71, 38, IVORY, 'JostBold', 'right', 1);
    // Casting strip. Enemy words do not require a confirmation key.
    this.caps('Speed', 51, 791, 14, DIM, 2.2, 'left');
    stats.wpm = scoreLine(r, true).wpm;
    const speedSize = stats.wpm > 99 ? 29 : 34;
    this.text(stats.wpm, 50, 828, speedSize, WHITE, 'JostBold', 'left');
    this.caps('WPM', 57 + this.width(stats.wpm, speedSize, 'JostBold'), 834, 14, GOLD, 1, 'left');
    this.line([180, 788, 180, 847], '#edd59c4d', 1);
    this.caps('Accuracy', 204, 791, 14, DIM, 2, 'left');
    this.text(stats.accuracy == null ? '—' : stats.accuracy + '%', 203, 828, 33, WHITE, 'JostBold', 'left');
    const charged = r.charge >= 10;
    this.icon('gem', 1351, 793, 24, GOLD);
    this.caps(charged ? 'Charged' : 'Charge', 1371, 793, 15, charged ? '#ffe190' : IVORY, 1.25, 'left');
    this.text(r.charge + '/10', 1547, 792, 20, charged ? GOLD : IVORY, 'JostBold', 'right');
    for (let j = 0; j < 10; j++) {
      const xx = 1350 + j * 21.1;
      if (j < r.charge) this.glow(xx, 831, 22, '#ffb244', charged ? .69 + .14 * cos(t * 6) : .36);
      this.diamond(xx, 831, 8.2, 12, j < r.charge ? '#ffdd86' : '#182330');
      this.diamond(xx, 831, 8.2, 12, j < r.charge ? '#fff5be' : '#c0ae81aa', 1.3);
    }
    if (this.handLabel) this.caps(this.handLabel, 1445, 864, 13, MINT, 1.5);
    let xs = [472, 635, 798, 961, 1124];
    this.line([373, 804, 1227, 804], this.linear(373, 0, 1227, 0, '#f7d89900', '#f7d89999', '#f7d89999', '#f7d89900'), 1.3);
    for (const [i, sk] of SKILLS.entries()) {
      let x = xs[i],
        y = 806,
        unavailable = sk.charge && r.charge < 10,
        cd = r.timers[i],
        choosing = sk === r.lock;
      const hot = this.area('skill' + i, x - 73, y - 42, 146, 117, sk.title + '   ·   ' + sk.desc + (sk.charge ? '   ·   10 charge' : ''));
      const ready = !unavailable && cd <= 0,
        col = sk.color;
      const k = choosing ? r.input.length : 0,
        ratio = i === 1 ? r.ice / (r.has('Moonstone') ? 5 : 3) : i === 3 ? r.barrier / 6 : 0;
      if (ready) this.glow(x, y, 69, col, choosing ? .63 : hot ? .48 : .26);
      this.oval(x, y, 35, 35, '#07121ff9');
      this.ring(x, y, 35, ready || hot ? col : '#726d69', 1.75);
      this.oval(x, y, 30, 30, this.linear(x - 23, y - 21, x + 15, y + 36, ready ? col + '44' : '#293747', '#071220'));
      this.ring(x, y, 30, col + '60', 1);
      if (cd > 0) {
        // Cooling: the spell sits dimmed while a light circles its rim and the filled arc shows progress.
        const done = 1 - cd / this.run.cd(i),
          spin = -PI / 2 + this.time * 3.2;
        this.oval(x, y, 34, 34, '#02060cb0');
        this.fade(.45, () => this.icon(sk.word, x, y, 36, '#8d99ab', 1.9));
        this.oval(x, y, 35, 35, col + 'a0', 2.5, -PI / 2, -PI / 2 + TAU * done);
        for (let k = 0; k < 12; k++) this.fade(1 - k / 12, () => this.oval(x, y, 35, 35, k < 3 ? WHITE : col, 4.5 - k * .25, spin - (k + 1) * .09, spin - k * .09));
        this.glow(x + 35 * cos(spin), y + 35 * sin(spin), 26, col, 1);
        this.star(x + 35 * cos(spin), y + 35 * sin(spin), 5, WHITE, spin);
      } else this.icon(sk.word, x, y, 36, ready ? col : '#a0aaba', 1.9);
      if (ratio > 0) this.oval(x, y, 40, 40, col, 3, -PI / 2, -PI / 2 + TAU * ratio);
      const note = this.skillNote;
      if (note && note.i === i && cd > 0) {
        const k = 1 - note.life / 1.3,
          ny = y - 66 - 14 * k;
        this.fade(Math.min(1, note.life * 3), () => {
          this.box(x - 34, ny - 19, 68, 38, '#050f20f0', col, 9, 1.6);
          this.text(Math.ceil(cd) + 's', x, ny, 23, col, 'JostBold');
        });
      }
      this.box(x - 52, y - 29, 24, 24, '#111d2c', ready ? col : '#727378', 4, 1.25);
      this.text(i + 1, x - 40, y - 17, 16, IVORY, 'JostBold');
      const font = 'JostBold',
        size = 21,
        spacing = 1.5;
      const name = sk.word.toUpperCase();
      let xx = x - this.width(name, size, font, spacing) / 2;
      for (let j = 0; j < name.length; j++) {
        const ch = name[j];
        this.text(ch, xx, 864, size, choosing ? j < k ? MINT : WHITE : ready ? IVORY : '#9baaba', font, 'left');
        xx += this.width(ch, size, font) + spacing;
      }
      if (choosing) this.rect(x - 42, 880, 84 * k / name.length, 2, MINT);
    }
    const u = r.units.find(u => u.live && u.guardian);
    if (u) {
      const x = 1189,
        y = 135;
      this.box(x - 146, y - 21, 292, 46, '#080d1cdc', u.color + '9a', 8, 1.15);
      this.icon('crown', x - 121, y + 1, 23, u.color);
      this.caps(u.name, x - 101, y, 14, IVORY, 1.3, 'left');
      this.text(u.hp + ' / ' + u.max, x + 126, y, 17, u.color, 'JostBold', 'right');
      this.box(x-142,y+24,284,28,'#060c1be6',null,5);
      const cue = u.jump ? 'Landing' : u.signature.name;
      this.text(cue + (r.has('Sunbreaker') ? '   ·   Sun ' + (u.struck%3) + '/3' : ''), x, y+38, 16, u.signature.color, 'JostBold');
      this.rect(x - 132, y + 19, 264 * u.channel, 4, u.channel > .72 ? RED : u.color);
    }
    if (u && u.channel > .52) {
      this.banner((u.anchored ? 'Dodge' : 'Interrupt') + '  ·  ' + u.word + '  ·  ' + ((1-u.channel)*u.chargeTime*r.diff.travel).toFixed(1) + 's', RED, 662);
    } else if (this.announce) {
      const {
        life,
        msg,
        color
      } = this.announce;
      this.fade(Math.min(life * 2, (2.3 - life) * 3), () => this.banner(this.announce.plain ? msg : msg + ' approaches', color, 668));
    } else if (this.toast) {
      const {
        text,
        color,
        life,
        max
      } = this.toast;
      this.fade(Math.min(life * 4, (max - life) * 8), () => this.banner(text, color, 684));
    } else if (r.elapsed < 9 && r.words === 0 && r.level === 0 && !r.input) {
      this.banner('Type a monster’s word to attack', IVORY, 675, 'keyboard');
    } else if (this.error && !r.lock) this.banner('Start with a glowing word', RED, 680);
  }

  banner(text, color, y, icon = '') {
    const w = this.width(text, 21, 'JostBold') + 72 + (icon ? 32 : 0);
    this.box(800 - w / 2, y - 22, w, 44, '#050f20e8', color + '85', 10, 1.1);
    if (icon) this.icon(icon, 800 - w / 2 + 37, y, 27, color);
    this.text(text, icon ? 817 : 800, y, 21, color, 'JostBold');
  }

  tooltip() {
    const region = this.regions.find(z => z.id === this.hover);
    if (!region || !region.tip || this.pointer.type === 'touch') return;
    const {
      x,
      y,
      w,
      h,
      tip
    } = region;
    const width = this.width(tip, 18, 'Jost') + 34;
    let cx = clamp(x + w / 2, width / 2 + 18, 1582 - width / 2),
      cy = y < 250 ? y + h + 28 : y - 27;
    this.box(cx - width / 2, cy - 20, width, 40, '#031021fa', '#dfbd80a8', 7);
    this.text(tip, cx, cy, 18, IVORY);
  }
}
export { numeral };
