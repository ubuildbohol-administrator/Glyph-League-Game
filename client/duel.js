// Versus a friend on one screen: your arena large on the left, theirs live on the right.
// Both browsers start the same seeded stage at the same server time. Each streams its keystrokes;
// the other replays them on the shared deterministic engine, so the friend's arena is exact.
import { Run } from '../engine/simulation.js';
import { HZ, input } from '../engine/match.js';
import { STAGES } from '../engine/catalog.js';
import { clamp, sin } from '../engine/math.js';
import { call } from './api.js';
import { GOLD, IVORY, DIM, RED, MINT, WHITE } from './paint.js';
import { bars } from './animations/dissolve.js';

// Own arena placement on the 1600×900 canvas, and the friend's window.
export const VIEW = { x: 0, y: 135, s: .7 };
const FOE = { x: 1120, y: 135, w: 480, h: 270 };
const POLL = 350;

export class Duel {
  constructor(game, room) {
    this.game = game;
    this.secret = room.secret;
    this.code = room.code;
    this.seat = room.seat;
    this.round = 0;
    this.outbox = [];
    this.queue = [];
    this.seen = 0;
    this.wantReady = undefined;
    this.closed = false;
    this.listeners = new Set();
    this.apply(room);
    this.poll();
  }

  get host() {
    return this.seat === 'a';
  }

  now() {
    return Date.now() + this.offset;
  }

  apply(room) {
    this.room = room;
    this.offset = room.now - Date.now();
    if (room.round !== this.round && room.start) {
      this.round = room.round;
      this.seen = 0;
      this.queue = [];
      this.outbox = [];
      this.sentDone = false;
      this.final = false;
      this.game.startDuel(this);
    }
    if (room.round === this.round) {
      for (const pair of room.foe.events.split(';')) {
        if (!pair) continue;
        const cut = pair.indexOf(',');
        this.queue.push([Number(pair.slice(0, cut)), pair.slice(cut + 1)]);
      }
      this.seen = room.foe.length;
    }
    for (const listen of this.listeners) listen(room);
  }

  ready(value) {
    this.wantReady = value;
  }

  async poll() {
    if (this.closed) return;
    const g = this.game,
      body = { code: this.code, secret: this.secret, round: this.round, seen: this.seen };
    const live = this.round && g.duel === this && ['play', 'outro', 'duelresult'].includes(g.screen);
    let sent = [];
    if (live && !this.sentDone) {
      sent = this.outbox.splice(0);
      const done = g.run.state !== 'active';
      Object.assign(body, { events: sent, tick: g.tick, done, score: g.run.score });
      if (done) this.final = true;
    }
    if (this.wantReady !== undefined) body.ready = this.wantReady;
    if (this.host && this.stage !== undefined) body.stage = this.stage;
    try {
      const room = await call('duel-sync', body);
      if (this.wantReady === body.ready) this.wantReady = undefined;
      if (this.final) this.sentDone = true;
      this.error = '';
      if (!this.closed) this.apply(room);
    } catch (error) {
      this.outbox.unshift(...sent);
      this.final = false;
      this.error = error.message;
      if (error.status === 403 || error.status === 404) return this.game.leaveDuel(error.message);
    }
    if (!this.closed) this.timer = setTimeout(() => this.poll(), POLL);
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
  }

  // A muted second game that draws the friend's arena into its own small canvas.
  setupFoe() {
    const g = this.game,
      canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 450;
    const foe = new g.constructor(canvas, g.images, { ...g.opts, mute: true, music: false, sfx: false });
    foe.passive = true;
    foe.detail = 0;
    foe.run = new Run(1, this.room.seed, (e, v) => foe.onEvent(e, v), this.room.stage);
    foe.tick = 0;
    foe.screen = 'play';
    this.foe = foe;
  }

  // Replays the friend's keystrokes up to the moment they last reported.
  step(dt) {
    const foe = this.foe;
    if (!foe) return;
    const target = this.room.round === this.round ? this.room.foe.tick : 0;
    while (foe.tick < target && foe.run.state === 'active') {
      while (this.queue.length && this.queue[0][0] <= foe.tick) input(foe.run, this.queue.shift()[1]);
      foe.run.update(1 / HZ);
      foe.tick++;
    }
    foe.time += dt;
    foe.updateFx(dt);
  }

  get foeFinished() {
    const f = this.room.foe;
    return !!this.foe && (this.foe.run.state !== 'active' || f.done && this.foe.tick >= f.tick) || !f.present;
  }

  // Survivors beat the fallen, then the higher score wins.
  verdict() {
    const rank = r => [r.state === 'lost' ? 0 : 1, r.score];
    const [a, b] = [rank(this.game.run), rank(this.foe.run)];
    if (!this.room.foe.present && !this.room.foe.done) return 'win';
    if (a[0] !== b[0]) return a[0] > b[0] ? 'win' : 'loss';
    return a[1] === b[1] ? 'draw' : a[1] > b[1] ? 'win' : 'loss';
  }
}

function hpBar(g, x, y, w, run, col = '#f15964') {
  const len = w / run.maxHP;
  for (let i = 0; i < run.maxHP; i++) {
    g.box(x + i * len, y, len - 2, 9, '#2c1a2a', null, 2);
    const part = clamp(run.hp - i);
    if (part > 0) g.box(x + i * len, y, (len - 2) * part, 9, col, null, 2);
  }
}

export function drawDuel(g) {
  const d = g.duel,
    c = g.c,
    k = g.canvas.width / 1600,
    ky = g.canvas.height / 900,
    stage = STAGES[g.run.level],
    foe = d.foe;
  g.rect(0, 0, 1600, 900, g.linear(0, 0, 1600, 900, '#060d1c', '#0a1426', '#050a15'));
  // Your arena.
  c.save();
  c.setTransform(k * VIEW.s, 0, 0, ky * VIEW.s, k * VIEW.x, ky * VIEW.y);
  c.beginPath();
  c.rect(0, 0, 1600, 900);
  c.clip();
  g.drawStage();
  if (g.screen === 'play') g.drawHUD();
  c.restore();
  c.setTransform(k, 0, 0, ky, 0, 0);
  g.box(VIEW.x + 2, VIEW.y, 1600 * VIEW.s - 4, 900 * VIEW.s, null, MINT + '70', 6, 1.5);
  // Their arena, redrawn from their keystrokes.
  if (foe) {
    // The remote feed only receives fresh input a few times a second.
    // Keep simulation exact but cap the small preview at 24 redraws/s.
    if (foe.paintedAt == null || foe.time-foe.paintedAt >= 1/24) {
      foe.render();
      foe.paintedAt = foe.time;
    }
    c.setTransform(k, 0, 0, ky, 0, 0);
    c.drawImage(foe.canvas, FOE.x, FOE.y, FOE.w, FOE.h);
  }
  g.box(FOE.x, FOE.y, FOE.w, FOE.h, null, RED + '80', 6, 1.5);
  // Header: names, stage and the live score race.
  const mine = g.run.score,
    theirs = foe ? foe.run.score : 0,
    share = mine + theirs ? mine / (mine + theirs) : .5;
  g.caps('Versus  ·  Stage ' + stage.numeral + '  ·  ' + stage.name, 800, 26, 15, GOLD, 3);
  g.text(d.room.me.name || 'You', 40, 66, 28, MINT, 'JostBold', 'left');
  g.text(d.room.foe.name || 'Friend', 1560, 66, 28, '#ff8a8a', 'JostBold', 'right');
  g.text(mine.toLocaleString('en-US'), 40, 105, 22, IVORY, 'JostBold', 'left');
  g.text(theirs.toLocaleString('en-US'), 1560, 105, 22, IVORY, 'JostBold', 'right');
  const bx = 420,
    bw = 760;
  g.box(bx, 88, bw, 16, '#1a0d14', null, 8);
  if (share > 0) g.box(bx, 88, bw * share, 16, g.linear(bx, 0, bx + bw * share, 0, '#2a9c8a', MINT), null, 8);
  if (share < 1) g.box(bx + bw * share, 88, bw * (1 - share), 16, g.linear(bx + bw * share, 0, bx + bw, 0, '#ff6a6a', '#a3233a'), null, 8);
  g.star(bx + bw * share, 96, 11, WHITE, g.time);
  const clock = g.run.timer(),
    left = clock.up ? Math.floor(clock.seconds) : Math.ceil(clock.seconds);
  g.text(Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'), 800, 62, 34, !clock.up && left <= 10 ? '#ffaea3' : IVORY, 'JostBold');
  // Friend's panel.
  const py = FOE.y + FOE.h + 18;
  g.box(FOE.x, py, FOE.w, 330, '#071220ee', RED + 'aa', 10, 1.3);
  g.caps(d.room.foe.present ? 'Live' : 'Disconnected', FOE.x + 22, py + 30, 13, d.room.foe.present ? '#ff8a8a' : DIM, 2, 'left');
  if (foe) {
    const r = foe.run,
      s = r.stats(true);
    g.text(bars(r.hp) + ' / ' + r.maxHP + ' HP', FOE.x + FOE.w - 22, py + 30, 17, r.hp <= 3 ? RED : IVORY, 'JostBold', 'right');
    hpBar(g, FOE.x + 22, py + 50, FOE.w - 44, r);
    const rows = [['Kills', s.kills], ['Accuracy', s.accuracy == null ? '—' : s.accuracy + '%'], ['Streak', r.streak], ['Guardian', r.fallen ? 'Down' : 'Standing']];
    rows.forEach(([name, value], i) => {
      const x = FOE.x + 22 + (i % 2) * 230,
        y = py + 100 + Math.floor(i / 2) * 70;
      g.caps(name, x, y, 12, DIM, 2, 'left');
      g.text(String(value), x, y + 30, 26, IVORY, 'JostBold', 'left');
    });
    if (r.lock) g.text('typing  ' + r.input + '·' + r.lock.word.slice(r.input.length), FOE.x + FOE.w / 2, py + 290, 18, '#ffb4b4', 'Jost');
  }
  g.text(d.error || 'Same monsters, same words, same clock. Survive and outscore your friend.', 560, 868, 17, d.error ? RED : DIM, 'Jost');
  if (g.screen === 'countdown') countdown(g);
  if (g.screen === 'duelresult') result(g);
}

function countdown(g) {
  const d = g.duel,
    left = (d.room.start - d.now()) / 1000,
    n = Math.ceil(left),
    f = left - Math.floor(left);
  g.rect(0, 0, 1600, 900, '#020610a0');
  if (n > 3) {
    g.text('Get ready', 800, 450, 54, IVORY, 'Crown');
    return;
  }
  const label = n > 0 ? String(n) : 'GO',
    pop = 1 + (1 - f) * .5;
  g.glow(800, 440, 260, n > 0 ? GOLD : MINT, .45 * f + .2);
  g.group(800, 440, 0, pop);
  g.fade(clamp(f * 1.6), () => g.text(label, 0, 0, 220, n > 0 ? '#ffe7a6' : MINT, 'Crown'));
  g.end();
  g.caps(d.room.me.name + '   vs   ' + d.room.foe.name, 800, 600, 20, IVORY, 4);
}

function result(g) {
  const d = g.duel,
    waiting = !d.foeFinished,
    v = waiting ? '' : d.verdict();
  g.rect(0, 0, 1600, 900, '#030812c8');
  g.panelFrame(470, 170, 660, 560);
  const title = waiting ? 'Waiting for ' + d.room.foe.name : v === 'win' ? 'Victory' : v === 'loss' ? 'Defeat' : 'Draw';
  const color = waiting ? IVORY : v === 'win' ? GOLD : v === 'loss' ? '#ff8a8a' : IVORY;
  if (v === 'win') g.glow(800, 250, 300, GOLD, .25 + .08 * sin(g.time * 3));
  g.text(title, 800, 250, waiting ? 40 : 76, color, 'Crown');
  const side = (run, name, x, col) => {
    const s = run.stats(true);
    g.text(name, x, 345, 24, col, 'JostBold');
    g.text(run.score.toLocaleString('en-US'), x, 400, 44, IVORY, 'JostBold');
    g.caps(run.state === 'lost' ? 'Fell' : run.state === 'active' ? 'Fighting' : 'Survived', x, 440, 13, run.state === 'lost' ? RED : DIM, 2);
    g.text(s.kills + ' kills  ·  ' + (s.accuracy ?? 0) + '%', x, 475, 18, DIM, 'Jost');
  };
  side(g.run, d.room.me.name || 'You', 640, MINT);
  if (d.foe) side(d.foe.run, d.room.foe.name || 'Friend', 960, '#ff8a8a');
  g.line([800, 330, 800, 490], '#c4a77560', 1);
  const meReady = d.wantReady ?? d.room.me.ready;
  g.action('duel-ready', meReady ? 'Ready  ·  waiting' : 'Rematch', 800, 570, 360, meReady ? 'tick' : 'retry', !meReady, 'Enter');
  if (d.host) {
    const st = d.stage ?? d.room.stage;
    g.link('duel-prev', '‹', 590, 640, '', 30);
    g.caps('Stage  ' + STAGES[st].numeral + '  ·  ' + STAGES[st].name, 800, 642, 15, GOLD, 2);
    g.link('duel-next', '›', 1010, 640, '', 30);
  } else g.caps('Host picks the stage', 800, 642, 13, DIM, 2);
  g.caps(d.room.foe.ready ? d.room.foe.name + ' is ready' : d.room.foe.present ? 'Waiting for ' + d.room.foe.name : d.room.foe.name + ' left', 800, 680, 13, d.room.foe.ready ? MINT : DIM, 2);
  g.link('duel-leave', 'Leave room', 800, 712, 'left', 17);
}
