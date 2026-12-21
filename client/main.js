import { Expedition, schools } from '../engine/expedition.js';
import { journal, record, shareText } from './records.js';

// Smooth motion at any refresh rate: the simulation steps at 60 Hz, and each drawn frame shows
// every foe part way between its last two steps (one step behind, never guessed ahead).
function remember(run) {
  for (const u of run.units) {
    const prev = u.prev ??= [];
    prev[0] = u.x;
    prev[1] = u.y;
    prev[2] = u.r;
    prev[3] = u.age;
    prev[4] = u.walk;
    prev[5] = u.channel;
    prev[6] = u.lift || 0;
    prev[7] = u.jump?.progress;
  }
  run.prevElapsed = run.elapsed;
}
export function blend(run, k) {
  const saved = [];
  for (const u of run.units) {
    const p = u.prev;
    if (!p) continue;
    saved.push(u, u.x, u.y, u.r, u.age, u.walk, u.channel, u.lift, u.jump, u.jump?.progress);
    // A guardian's move (its height and how far through it is) blends too, so it flies at any refresh rate.
    if (u.jump && p[7] != null && u.jump.progress >= p[7]) {
      u.lift = p[6] + ((u.lift || 0) - p[6]) * k;
      u.jump.progress = p[7] + (u.jump.progress - p[7]) * k;
    }
    // A jump of more than 90 px is a teleport (surfacing, a landing): show it at once.
    if ((u.x - p[0]) ** 2 + (u.y - p[1]) ** 2 < 8100) {
      u.x = p[0] + (u.x - p[0]) * k;
      u.y = p[1] + (u.y - p[1]) * k;
      u.r = p[2] + (u.r - p[2]) * k;
    }
    // Counters that reset (a charge that fired) must not sweep backwards.
    if (u.age >= p[3]) u.age = p[3] + (u.age - p[3]) * k;
    if (u.walk >= p[4]) u.walk = p[4] + (u.walk - p[4]) * k;
    if (u.channel >= p[5]) u.channel = p[5] + (u.channel - p[5]) * k;
  }
  const elapsed = run.elapsed;
  if (run.prevElapsed != null && elapsed >= run.prevElapsed) run.elapsed = run.prevElapsed + (elapsed - run.prevElapsed) * k;
  return () => {
    for (let i = 0; i < saved.length; i += 10) {
      const u = saved[i];
      u.x = saved[i + 1];
      u.y = saved[i + 2];
      u.r = saved[i + 3];
      u.age = saved[i + 4];
      u.walk = saved[i + 5];
      u.channel = saved[i + 6];
      u.lift = saved[i + 7];
      if (saved[i + 8]) saved[i + 8].progress = saved[i + 9];
    }
    run.elapsed = elapsed;
  };
}
import { advanceCast, drawCast } from './animations/cinematic.js';
import { Screens } from './screens.js';
import { Orchestra } from './audio.js';
import { Run } from '../engine/simulation.js';
import { clamp } from '../engine/math.js';
import { HZ, PROTOCOL, makeRun, input, ACCEPTED } from '../engine/match.js';
import { call } from './api.js';
import { drawDuel, VIEW } from './duel.js';
import { STAGES } from '../engine/catalog.js';
const saveKey = 'glyph.league.preferences';
function preferences() {
  const settings = {
    cinematics: true, mute: false, steady: false, subtle: false,
    music: true,
    sfx: true,
    low: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    mode: 1,
    // 0 Auto (adapts to the device), 1 High detail, 2 Smooth (fastest).
    graphics: 0
  };
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey));
    if (saved) {
      for (const name of ['mute', 'music', 'sfx', 'low', 'steady', 'subtle', 'cinematics']) if (typeof saved[name] === 'boolean') settings[name] = saved[name];
      if ([0, 1, 2].includes(saved.mode)) settings.mode = saved.mode;
      if ([0, 1, 2].includes(saved.graphics)) settings.graphics = saved.graphics;
    }
  } catch {}
  return settings;
}
export class Game extends Screens {
  constructor(canvas, images, opts = preferences()) {
    super(canvas.getContext('2d', {
      alpha: false
    }), images, opts, new Orchestra(opts));
    this.canvas = canvas;
    this.book = journal();
    this.regions = [];
    this.screen = 'title';
    this.since = 0;
    this.selected = 0;
    this.focus = '';
    this.hover = '';
    this.passive = false;
    this.pointer = {
      x: -1,
      y: -1,
      type: 'mouse'
    };
    this.run = null;
    this.ranked = false;
    this.demoted = false;
    this.upload = '';
    this.full = false;
    this.busy = false;
    this.duel = null;
  }

  save() {
    try {
      localStorage.setItem(saveKey, JSON.stringify(this.opts));
    } catch {}
    this.sound.levels();
  }

  change(screen) {
    this.screen = screen;
    this.since = 0;
    this.hover = '';
    this.focus = '';
    this.regions = [];
    this.canvas.setAttribute('aria-label', screen === 'play' ? 'Type a monster word to attack. Spell keys 1 to 5. Escape pauses.' : 'Glyph — ' + screen);
    this.view?.sync();
  }

  startArena() {
    this.race = this.run.race;
    this.splits = [];
    const best = this.race && this.book.races[this.race.period];
    this.ghost = best && best.id === this.race.id ? best : null;
    this.selected = 0;
    this.tick = 0;
    this.remainder = 0;
    this.upload = '';
    this.log = [];
    this.submissionMessage = '';
    this.introTime = this.opts.low ? 1.36 : 2.54;
    this.change('intro');
    this.sound.cue('enter');
  }

  // Practice paces itself to the player: slower waves for slower typists, quicker ones for fast typists.
  // Ranked, duels and races keep the fixed pace so scores compare fairly.
  adapt(dt) {
    const r = this.run;
    if (!r || this.ranked || this.duel || this.race || this.passive) return;
    r.base ??= r.diff;
    const s = r.stats();
    if (s.words < 3 || s.time < 8) return;
    const want = clamp(55 / Math.max(s.wpm, 20), .8, 1.6);
    r.assist = (r.assist ?? 1) + (want - (r.assist ?? 1)) * Math.min(1, dt * .25);
    r.diff = { ...r.base, pace: r.base.pace * r.assist, travel: r.base.travel * r.assist };
  }

  practice(level = 0, mode = this.opts.mode, variant = 'Classic', school = 0, race = null) {
    this.ranked = false;
    this.demoted = false;
    this.ticket = null;
    this.resetEffects();
    if (!race) this.opts.mode = mode;
    this.save();
    const seed = race?.seed ?? Math.floor(Math.random() * 4294967296);
    const events = (e,v) => this.onEvent(e,v);
    this.run = variant === 'Classic' ? new Run(mode, seed, events, level) :
      new Expedition(mode, seed, events, level, school, variant === 'Endless');
    this.run.race = race;
    this.run.schoolName = schools[school][0];
    this.startArena();
  }

  // A friend duel round begins: same seed and stage for both, started together after a countdown.
  startDuel(duel) {
    this.race = this.ghost = null;
    this.duel = duel;
    this.ranked = false;
    this.ticket = null;
    this.resetEffects();
    this.run = new Run(1, duel.room.seed, (e, v) => this.onEvent(e, v), duel.room.stage);
    this.tick = 0;
    this.remainder = 0;
    duel.setupFoe();
    this.change('countdown');
    if (this.view?.dialog.open) this.view.dismiss();
    this.sound.cue('enter');
  }

  leaveDuel(message = '') {
    if (!this.duel) return;
    this.duel.close();
    this.duel = null;
    this.run = null;
    this.resetEffects();
    if (this.view?.dialog.open) this.view.dismiss();
    this.change('title');
    if (message) this.view?.message(message, 4000);
  }

  async playRanked(next = false) {
    if (this.busy || this.upload === 'waiting') return;
    if (this.upload === 'error') return this.submit();
    if (!this.view.me?.profile) return this.view.account(true);
    this.busy = true;
    this.view.message('Opening the ranked arena…');
    try {
      const body = next ? {
        prior: this.ticket.id,
        relic: this.selected
      } : {};
      const ticket = await call('start', {
        ...body,
        protocol: PROTOCOL
      });
      this.ticket = ticket;
      this.resetEffects();
      this.ranked = true;
      this.demoted = false;
      this.run = makeRun(ticket.challenge, (e, v) => this.onEvent(e, v));
      this.view.dismiss();
      this.view.message('');
      this.startArena();
    } catch (error) {
      this.view.message(error.message, 5000);
      if (error.status === 401 || error.status === 403) await this.view.refresh();
    } finally {
      this.busy = false;
    }
  }

  async submit() {
    if (this.upload === 'waiting' || !this.ticket) return;
    if (!this.run.credited) {
      this.upload = 'none';
      this.ranked = false;
      this.ticket = null;
      this.log = [];
      this.view?.message('Practice only. Type an enemy word to rank.', 5000);
      return;
    }
    const ticket = this.ticket;
    this.upload = 'waiting';
    this.submissionMessage = 'Verifying your run…';
    this.view?.touchMenu?.();
    try {
      const result = await call('finish', {
        id: ticket.id,
        events: this.log
      });
      if (ticket !== this.ticket) return;
      this.log = [];
      this.upload = 'ok';
      this.submissionMessage = 'Score saved  ·  ' + result.overall.score.toLocaleString() + ' points';
      this.view?.refreshBest();
      const rank = await call('board', undefined, {
        stage: 0,
        period: 'today'
      }).catch(() => null);
      if (ticket === this.ticket && rank?.me) this.submissionMessage = 'Score saved  ·  Daily best rank #' + rank.me.position;
    } catch (error) {
      if (ticket !== this.ticket) return;
      this.upload = 'error';
      this.submissionMessage = 'Score not saved. Retry or return home.';
      this.view?.message(error.message, 5400);
    } finally {
      this.view?.touchMenu?.();
    }
  }

  toggleFull() {
    try {
      const job = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      job?.catch(() => this.view?.message('Use your browser’s full-screen command.', 3000));
    } catch {
      this.view?.message('Use your browser’s full-screen command.', 3000);
    }
  }

  pause() {
    // A duel keeps running: your friend's clock does not stop.
    if (this.duel || this.screen !== 'play' && this.screen !== 'intro') return;
    if (this.ranked) {
      this.ranked = false;
      this.ticket = null;
      this.log = [];
      this.demoted = true;
    }
    this.change('pause');
  }

  act(key) {
    if (this.screen !== 'play' || this.run.pendingRound || !ACCEPTED.test(key)) return;
    if (this.ranked) this.log.push([this.tick, key]);
    if (this.duel) this.duel.outbox.push([this.tick, key]);
    // Typing through a solo cut-in returns control immediately. The same
    // keystroke still reaches the simulation and the picture fades out.
    const clip = this.cinema;
    // The keys that finished the boss must not skip its finale.
    if (clip && !clip.compact && clip.exit == null && !(clip.outcome === 'defeat' && clip.age < 1.2)) {
      clip.exit = 0;
      if (clip.boss) {
        if (clip.outcome==='hit' && clip.age<clip.duration*.64) this.sound.cue('hurt');
      } else if (!clip.released) this.sound.cue('skill',clip.id);
    }
    input(this.run, key);
    if (key === ' ' || key === '<') {
      if (this.toast?.hint) this.toast = null;
      this.error = 0;
    }
  }

  choose(id) {
    if (!id || this.busy) return;
    this.sound.wake();
    if (!id.startsWith('skill')) this.sound.cue('pick');
    switch (id) {
      case 'ranked':
        return this.playRanked();
      case 'start':
        return this.practice();
      case 'retry':
        if (this.race) return this.practice(this.race.level, 1, 'Expedition', this.race.school, this.race);
        this.resetEffects();
        this.run.retry();
        this.startArena();
        // The player knows this arena already: a short gate straight back in.
        this.introTime = Math.min(this.introTime, 1.1);
        return;
      case 'share-result': {
        if (this.view?.shareCard) return this.view.shareCard();
        const text = shareText(this);
        const copy = () => navigator.clipboard?.writeText(text).then(() => this.view?.message('Result copied. Paste it anywhere.'));
        // A cancelled share sheet rejects; that is not an error worth showing.
        (navigator.share ? navigator.share({ text }).catch(() => {}) : copy())?.catch?.(() => this.view?.message('Could not copy the result.'));
        return;
      }
      case 'next':
        if (this.ranked) return this.playRanked(true);
        this.resetEffects();
        this.run.race = null;
        this.run.advance(this.selected);
        return this.startArena();
      case 'home':
        this.ranked = false;
        this.ticket = null;
        this.run = null;
        this.upload = '';
        this.log = [];
        this.resetEffects();
        this.change('title');
        this.view.refreshBest();
        break;
      case 'pause':
        this.pause();
        break;
      case 'versus':
        return this.view.versus();
      case 'duel-ready':
        if (this.duel) this.duel.ready(!(this.duel.wantReady ?? this.duel.room.me.ready));
        break;
      case 'duel-prev':
      case 'duel-next':
        if (this.duel?.host) this.duel.stage = ((this.duel.stage ?? this.duel.room.stage) + (id === 'duel-prev' ? -1 : 1) + STAGES.length) % STAGES.length;
        break;
      case 'duel-leave':
        return this.leaveDuel();
      case 'resume':
        if (this.screen === 'pause') this.change('play');
        break;
      case 'book':
      case 'board':
      case 'practice':
      case 'options':
      case 'account':
        return this.view[id]();
      case 'fullscreen':
        this.toggleFull();
        break;
      case 'mute':
      case 'sfx':
      case 'music':
      case 'cinematics':
      case 'steady':
      case 'subtle':
      case 'low':
        this.opts[id] = !this.opts[id];
        this.save();
        this.view.sync();
        break;
      case 'graphics':
        this.opts.graphics = (this.opts.graphics + 1) % 3;
        this.detail = 2;
        this.view.resize();
        this.save();
        this.view.options();
        // The dialog was redrawn; keep keyboard focus on the setting just changed.
        this.view.dialog.querySelector('[data-action=graphics]')?.focus();
        break;
      default:
        if (id.startsWith('skill')) this.act(String(1 + Number(id.slice(-1))));
        if (id.startsWith('relic')) {
          this.selected = Number(id.slice(-1));
          this.view?.touchMenu?.();
        }
    }
  }

  key(e) {
    if (e.metaKey || e.altKey || e.ctrlKey || e.isComposing || this.busy) return;
    const key = e.key.toLowerCase();
    if (this.view?.dialog?.open) return;
    if (e.target?.closest?.('button, a, input') && ['enter', ' ', 'tab'].includes(key)) return;
    if (!['enter', 'escape', 'backspace', 'arrowleft', 'arrowright', 'arrowdown', 'arrowup', 'tab', 'f2'].includes(key) && key.length > 1) return;
    if (key === 'tab' && this.screen === 'title') return;
    e.preventDefault();
    if (e.repeat && (this.ranked || key !== 'backspace')) return;
    this.sound.wake();
    if (key === 'f2') return this.choose('mute');
    if (key === 'tab' || this.screen !== 'play' && ['arrowdown', 'arrowup'].includes(key)) {
      const ids = [...new Set(this.regions.map(it => it.id))],
        i = ids.indexOf(this.focus);
      this.focus = ids[(i + (key === 'arrowup' || e.shiftKey ? -1 : 1) + ids.length) % ids.length] || '';
      this.hover = '';
      return;
    }
    if (key === 'enter' && this.focus) return this.choose(this.focus);
    this.focus = '';
    switch (this.screen) {
      case 'title':
        {
          const id = {
            enter: 'ranked',
            ' ': 'practice',
            p: 'practice',
            l: 'board',
            b: 'book',
            s: 'options',
            f: 'fullscreen'
          }[key];
          if (id) this.view.dispatch(id);
          break;
        }
      case 'intro':
        if (key === 'escape') this.pause();else if (!this.ranked && (key === 'enter' || key === ' ')) this.change('play');else if (!this.ranked && this.since > .6 && /^[a-z]$/.test(key)) {
          this.change('play');
          this.act(key);
        }
        break;
      case 'play':
        if (key === 'escape') this.pause();else this.act(key === 'backspace' ? '<' : key);
        break;
      case 'duelresult':
        if (key === 'enter') this.choose('duel-ready');
        if (key === 'escape') this.choose('duel-leave');
        if (key === 'arrowleft' || key === 'arrowright') this.choose(key === 'arrowleft' ? 'duel-prev' : 'duel-next');
        break;
      case 'pause':
        if (key === 'escape' || key === 'enter') this.choose('resume');
        if (key === 'b') this.choose('book');
        if (key === 's') this.choose('options');
        break;
      case 'outro':
        // R goes straight back into a lost practice arena; Enter skips to the results. Keys typed
        // in the instant of the loss are ignored.
        if (this.since < .4 || this.duel) break;
        if (key === 'r' && this.run.state === 'lost' && !this.ranked) this.choose('retry');
        else if (key === 'enter' || key === 'r') this.change('result');
        break;
      case 'result':
        if (this.run.state === 'clear') {
          if (key === 'arrowleft' || key === 'arrowright') this.selected = (this.selected + (key === 'arrowleft' ? 2 : 1)) % 3;
          if (/^[1-3]$/.test(key)) this.selected = +key - 1;
          if (key === 'enter') this.choose('next');
        } else if (key === 'enter' || key === 'r') this.choose(this.ranked ? 'ranked' : this.run.state === 'lost' ? 'retry' : 'start');
        if (key === 'escape') this.choose('home');
        if (key === 'l') this.choose('board');
        if (key === 's' && this.run.state === 'lost') this.choose('share-result');
        break;
    }
  }

  move(e) {
    const rect = this.canvas.getBoundingClientRect();
    let x = (e.clientX - rect.left) * 1600 / rect.width,
      y = (e.clientY - rect.top) * 900 / rect.height;
    // In a duel your arena is drawn scaled down; its buttons live in arena coordinates.
    if (this.duel && this.screen === 'play') {
      x = (x - VIEW.x) / VIEW.s;
      y = (y - VIEW.y) / VIEW.s;
    }
    this.pointer = {
      x,
      y,
      type: e.pointerType
    };
    const target = this.regions.find(z => x >= z.x && x < z.x + z.w && y >= z.y && y <= z.y + z.h);
    const id = target?.id || '';
    if (this.hover !== id && id && this.screen !== 'play') this.sound.cue('hover');
    this.hover = id;
    this.focus = '';
    this.canvas.style.cursor = id ? 'pointer' : 'default';
    return id;
  }

  update(dt) {
    this.since += dt;
    this.time += dt;
    const run = this.run;
    if (this.screen === 'countdown') {
      this.updateFx(dt);
      this.duel.step(dt);
      const late = this.duel.now() - this.duel.room.start;
      if (late >= 0) {
        this.change('play');
        // Start on the shared clock even if this frame arrived a little late.
        this.remainder = Math.min(HZ, late / 1000 * HZ);
      }
    } else if (this.screen === 'duelresult') {
      this.updateFx(dt);
      this.duel.step(dt);
    } else if (this.screen === 'intro') {
      this.clock += dt * .35;
      if (this.since >= this.introTime) this.change('play');
    } else if (this.screen === 'play') {
      dt = advanceCast(this,dt);
      this.adapt(dt);
      if (this.cinema && !this.cinema.compact && !dt) {
        this.sound.update(this.screen, run.level, run.king && !run.fallen);
        return;
      }
      this.remainder += dt * HZ;
      while (this.remainder >= 1 && run.state === 'active') {
        if (run.pendingRound) this.resetEffects();
        remember(run);
        run.update(1 / HZ);
        this.tick++;
        if (this.race && this.tick % HZ === 0) this.splits.push(run.score);
        this.remainder--;
        // Don't advance through a slow frame behind a new solo scene.
        if (this.cinema?.boss && !this.cinema.compact && !this.cinema.age && this.cinema.exit==null) {
          this.remainder%=1;
          dt=1/HZ;
          break;
        }
      }
      this.updateFx(dt);
      this.duel?.step(dt);
      if (run.state !== 'active' && (!this.cinema || this.cinema.compact)) {
        record(this);
        this.cinema = null;
        this.change(this.finale ? 'result' : 'outro');
        this.finale = false;
        if (this.ranked) this.submit();
      }
    } else if (this.screen === 'outro') {
      this.updateFx(run.boss && run.fallen && !this.opts.low && this.since < .65 ? dt * .48 : dt);
      this.duel?.step(dt);
      if (this.since >= (this.opts.low ? .36 : 1.27)) this.change(this.duel ? 'duelresult' : 'result');
    }
    this.sound.update(this.screen, run?.level, run?.king && !run?.fallen);
  }

  render() {
    const c = this.c;
    c.setTransform(this.canvas.width / 1600, 0, 0, this.canvas.height / 900, 0, 0);
    c.globalAlpha = 1;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.imageSmoothingEnabled = true;
    this.regions = [];
    if (this.duel && ['countdown', 'play', 'outro', 'duelresult'].includes(this.screen)) return drawDuel(this);
    switch (this.screen) {
      case 'title':
        this.drawTitle();
        break;
      case 'intro':
        this.drawIntro();
        break;
      case 'play': {
        const clip = this.cinema;
        const t = clip && clip.age / clip.duration;
        const restore = this.run.state === 'active' ? blend(this.run, clamp(this.remainder)) : null;
        try {
          if (!clip || clip.compact || t < .115 || t > .81 || clip.exit != null) {
            this.drawStage();
            this.drawHUD();
          }
          if (clip && !clip.compact) drawCast(this);
        } finally {
          restore?.();
        }
        break;
      }
      case 'pause':
        this.drawPause();
        break;
      case 'outro':
        this.drawStage(this.opts.low ? 1 : 1 + clamp(this.since) * .1);
        this.fade(clamp((this.since - .4) * 1.24) * .78, () => this.rect(0, 0, 1600, 900, '#071220'));
        break;
      case 'result':
        this.drawResults();
        break;
    }
    this.tooltip();
  }
}
