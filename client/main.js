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
    mute: false,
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
      for (const name of ['mute', 'music', 'sfx', 'low']) if (typeof saved[name] === 'boolean') settings[name] = saved[name];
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

  practice(level = 0, mode = this.opts.mode) {
    this.ranked = false;
    this.demoted = false;
    this.ticket = null;
    this.resetEffects();
    this.opts.mode = mode;
    this.save();
    this.run = new Run(mode, Math.floor(Math.random() * 4294967296), (e, v) => this.onEvent(e, v), level);
    this.startArena();
  }

  // A friend duel round begins: same seed and stage for both, started together after a countdown.
  startDuel(duel) {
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
    if (this.screen !== 'play' || !ACCEPTED.test(key)) return;
    if (this.ranked) this.log.push([this.tick, key]);
    if (this.duel) this.duel.outbox.push([this.tick, key]);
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
        this.resetEffects();
        this.run.retry();
        return this.startArena();
      case 'next':
        if (this.ranked) return this.playRanked(true);
        this.resetEffects();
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
      case 'low':
        this.opts[id] = !this.opts[id];
        this.save();
        this.view.sync();
        break;
      case 'graphics':
        this.opts.graphics = (this.opts.graphics + 1) % 3;
        this.detail = [this.detail, 2, 0][this.opts.graphics];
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
      case 'result':
        if (this.run.state === 'clear') {
          if (key === 'arrowleft' || key === 'arrowright') this.selected = (this.selected + (key === 'arrowleft' ? 2 : 1)) % 3;
          if (/^[1-3]$/.test(key)) this.selected = +key - 1;
          if (key === 'enter') this.choose('next');
        } else if (key === 'enter') this.choose(this.ranked ? 'ranked' : this.run.state === 'lost' ? 'retry' : 'start');
        if (key === 'escape') this.choose('home');
        if (key === 'l') this.choose('board');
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
      this.remainder += dt * HZ;
      while (this.remainder >= 1 && run.state === 'active') {
        run.update(1 / HZ);
        this.tick++;
        this.remainder--;
      }
      this.updateFx(dt);
      this.duel?.step(dt);
      if (run.state !== 'active') {
        this.change('outro');
        if (this.ranked) this.submit();
      }
    } else if (this.screen === 'outro') {
      this.updateFx(dt);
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
      case 'play':
        this.drawStage();
        this.drawHUD();
        break;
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
