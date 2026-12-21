/* A small Web Audio score. The bell and string parts are scheduled from the
   same beat counter. Drums enter with the second arena and the boss. */
export class Orchestra {
  constructor(opts) {
    this.opts = opts;
    this.beat = 0;
    this.next = 0;
    this.scene = 'title';
  }

  wake() {
    try {
      if (this.ac) {
        if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const a = this.ac = new AC();
      this.master = a.createGain();
      this.melody = a.createGain();
      this.effects = a.createGain();
      const limiter = a.createDynamicsCompressor();
      limiter.threshold.value = -14;
      this.melody.connect(this.master);
      this.effects.connect(this.master);
      this.master.connect(limiter);
      limiter.connect(a.destination);
      const delay = a.createDelay();
      delay.delayTime.value = .29;
      const send = a.createGain();
      send.gain.value = .21;
      this.melody.connect(delay);
      delay.connect(send);
      send.connect(delay);
      send.connect(this.master);
      this.noise = a.createBuffer(1, a.sampleRate * 1.5, a.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let k = 0; k < data.length; k++) data[k] = Math.random() * 2 - 1;
      // A stone-hall reverb on the effects so impacts ring out in a real space.
      const room = a.createConvolver(),
        wet = a.createGain(),
        tail = a.createBuffer(2, a.sampleRate * 1.8, a.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = tail.getChannelData(ch);
        for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / d.length) ** 3.2;
      }
      room.buffer = tail;
      wet.gain.value = .26;
      this.effects.connect(room);
      room.connect(wet);
      wet.connect(this.master);
      this.levels();
      this.next = a.currentTime;
    } catch (_) {
      this.ac = null;
    }
  }

  levels() {
    const a = this.ac;
    if (!a) return;
    this.master.gain.cancelScheduledValues(a.currentTime);
    for (const [node, v] of [[this.master, this.opts.mute ? 0 : .78], [this.melody, this.opts.music ? .51 : 0], [this.effects, this.opts.sfx ? .78 : 0]]) node.gain.setTargetAtTime(v, a.currentTime, .025);
  }

  note(f, len, vol = .15, kind = 'sine', at = 0, finish = f, attack = .008, bus = this.effects) {
    const a = this.ac;
    if (!a || this.opts.mute) return;
    const t = a.currentTime + at,
      o = a.createOscillator(),
      v = a.createGain();
    o.type = kind;
    o.frequency.setValueAtTime(f, t);
    if (finish !== f) o.frequency.exponentialRampToValueAtTime(finish, t + len);
    v.gain.setValueAtTime(.00001, t);
    v.gain.linearRampToValueAtTime(vol, t + attack);
    v.gain.exponentialRampToValueAtTime(.00005, t + len);
    o.connect(v);
    v.connect(bus);
    o.start(t);
    o.stop(t + len + .05);
  }

  rush(f, end, len, vol, at = 0, attack = .01) {
    this.hiss('bandpass', f, end, len, vol, at, attack);
  }

  // Filtered noise from a random point in the buffer, so no two hits sound identical.
  hiss(type, f, end, len, vol, at = 0, attack = .004, q = .8) {
    if (!this.ac || this.opts.mute) return;
    const a = this.ac,
      o = a.createBufferSource(),
      t = a.currentTime + at,
      v = a.createGain(),
      bq = a.createBiquadFilter();
    o.buffer = this.noise;
    o.loop = true;
    bq.type = type;
    bq.Q.value = q;
    bq.frequency.setValueAtTime(f, t);
    if (end !== f) bq.frequency.exponentialRampToValueAtTime(end, t + len);
    v.gain.setValueAtTime(.0001, t);
    v.gain.linearRampToValueAtTime(vol, t + attack);
    v.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(bq);
    bq.connect(v);
    v.connect(this.effects);
    o.start(t, Math.random() * 1.4);
    o.stop(t + len + .05);
  }

  // A body blow: a sine that drops in pitch, felt more than heard.
  thump(f, end, len, vol, at = 0) {
    this.note(f, len, vol, 'sine', at, end, .002);
  }

  // Gravel, ice or bone fragments: many tiny clicks scattered over len seconds.
  grit(len, vol, at = 0, f = 2600, n = 12) {
    for (let i = 0; i < n; i++) this.hiss('bandpass', f * (.6 + Math.random()), f * .5, .018 + Math.random() * .03, vol * (.4 + Math.random() * .6), at + Math.random() * len, .001, 2.5);
  }

  // Struck metal: inharmonic partials that ring and fade at different rates.
  clang(f, len, vol, at = 0) {
    [[1, 1], [2.76, .5], [5.4, .3], [8.93, .18]].forEach(([m, k], i) => this.note(f * m, len / (1 + i * .6), vol * k, 'sine', at, f * m * .995, .001));
    this.hiss('highpass', 4000, 4000, .03, vol * .8, at);
  }

  // A creature's growl: a buzzing tone through a moving mouth-like filter.
  growl(f, len, vol, at = 0) {
    if (!this.ac || this.opts.mute) return;
    const a = this.ac,
      t = a.currentTime + at,
      o = a.createOscillator(),
      lfo = a.createOscillator(),
      depth = a.createGain(),
      mouth = a.createBiquadFilter(),
      v = a.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 1.3, t);
    o.frequency.exponentialRampToValueAtTime(f * .7, t + len);
    lfo.frequency.value = 23;
    depth.gain.value = f * .12;
    lfo.connect(depth);
    depth.connect(o.frequency);
    mouth.type = 'bandpass';
    mouth.Q.value = 3;
    mouth.frequency.setValueAtTime(400, t);
    mouth.frequency.linearRampToValueAtTime(900, t + len * .3);
    mouth.frequency.exponentialRampToValueAtTime(300, t + len);
    v.gain.setValueAtTime(.0001, t);
    v.gain.linearRampToValueAtTime(vol, t + .06);
    v.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(mouth);
    mouth.connect(v);
    v.connect(this.effects);
    for (const n of [o, lfo]) {
      n.start(t);
      n.stop(t + len + .05);
    }
  }

  thunder(vol = .5, at = 0) {
    this.hiss('highpass', 2600, 2600, .07, vol, at, .001);
    this.hiss('bandpass', 2200, 260, .3, vol * .8, at + .005, .002, .6);
    this.note(118, .28, vol * .16, 'sawtooth', at, 64);
    this.hiss('lowpass', 300, 55, 1.7, vol * .75, at + .07, .09);
  }

  chime(root, steps, pace = .088, v = .14) {
    for (const [i, n] of steps.entries()) {
      const f = root * 2 ** (n / 12);
      this.note(f, 1.06, v, 'sine', i * pace);
      this.note(f * 2.003, .41, v * .32, 'sine', i * pace + .02);
    }
  }

  cue(type, i = 0) {
    if (!this.ac || !this.opts.sfx || this.opts.mute) return;
    switch (type) {
      case 'pick':
        this.chime(440, [0, 7], .06, .1);
        break;
      case 'hover':
        this.note(740, .075, .042);
        break;
      case 'finisher': {
        const t = this.ac.currentTime;
        this.master.gain.setTargetAtTime(.012, t, .014);
        this.master.gain.setTargetAtTime(.78, t+.16, .012);
        this.thump(155, 34, .76, .62, .18);
        this.chime(330, [0,7,12,19], .09, .22);
        break;
      }
      case 'pulse':
        this.thump(95, 44, .18, .22);
        this.thump(82, 43, .15, .16, .19);
        break;
      case 'warning': {
        const pan = this.ac.createStereoPanner();
        pan.pan.value = i;
        pan.connect(this.effects);
        this.note(480, .24, .09, 'triangle', 0, 780, .01, pan);
        break;
      }
      case 'perfect':
        this.chime(880, [0, 7], .045, .045);
        break;
      case 'shatter':
        this.hiss('highpass', 5200, 1500, .34, .17);
        this.chime(659, [12, 7, 3, 0], .035, .09);
        break;
      case 'key':
        // Keycap click plus a soft rising note for each correct letter.
        this.hiss('highpass', 3800, 3800, .025, .06, 0, .001);
        this.note([330, 440, 494, 587, 659, 740, 880, 988, 1175][i % 9], .17, .05);
        break;
      case 'miss':
        this.hiss('lowpass', 900, 180, .13, .17);
        this.note(130, .15, .11, 'triangle', 0, 68);
        break;
      case 'cast':
        // Wand bolt: an airy whoosh that rises, a snap at the tip and a spark of shimmer.
        this.hiss('bandpass', 600, 4200, .2, .22, 0, .02, 1.3);
        this.hiss('highpass', 6000, 6000, .045, .1, 0, .001);
        this.thump(160, 60, .16, .22);
        this.note(1568, .22, .035, 'sine', .02, 2637);
        break;
      case 'break':
        // i: 0 flesh, 1 stone, 2 armour.
        this.thump(125, 45, .18, .36);
        if (i === 1) {
          this.hiss('highpass', 2400, 1100, .09, .24, 0, .001);
          this.grit(.22, .09);
        } else if (i === 2) this.clang(560, .5, .1);else this.hiss('bandpass', 1100, 220, .17, .28, 0, .003, 2.2);
        break;
      case 'kill':
        {
          // i: body family, plus 3 for guardians.
          const big = i >= 3,
            kind = i % 3;
          this.thump(big ? 80 : 98, 28, big ? .7 : .36, big ? .6 : .44);
          this.hiss('lowpass', 1400, 120, big ? .7 : .32, big ? .45 : .3, 0, .002);
          if (kind === 1) this.grit(big ? .9 : .5, .12, .02, 1800, big ? 26 : 14);else if (kind === 2) {
            this.clang(420, .9, .13);
            this.grit(.4, .06, .05, 3000);
          } else {
            this.hiss('bandpass', 1500, 170, .28, .3, 0, .003, 2);
            for (let k = 0; k < 4; k++) this.hiss('bandpass', 900 + k * 260, 400, .05, .08, .12 + k * .07 + Math.random() * .05, .002, 4);
          }
          this.note(880, .35, .03, 'sine', .04, 1760);
          if (big) this.hiss('lowpass', 220, 50, 1.8, .3, .1, .12);
          break;
        }
      case 'step':
        if (this.ac.currentTime - (this.stepAt || 0) < .07) break;
        this.stepAt = this.ac.currentTime;
        this.thump(i ? 64 : 82, 34, i ? .24 : .13, i ? .3 : .15);
        this.hiss('lowpass', 600, 160, .08, i ? .2 : .1, 0, .002);
        this.grit(.08, i ? .05 : .03, 0, 1500, 5);
        break;
      case 'dig':
        this.hiss('lowpass', 160, 70, 2.4, .26, 0, .35);
        this.grit(2, .035, .2, 1200, 18);
        break;
      case 'leap':
        this.hiss('bandpass', 260, 2100, .37, .2, 0, .06);
        break;
      case 'slam':
        this.thump(115, 28, .48, .46);
        this.hiss('lowpass', 1300, 90, .53, .3);
        this.grit(.36, .072, .03, 1100, 8);
        this.note([988,196,330,440,147,220,784,110,659,82][i],.55,.095,'triangle',.035);
        break;
      case 'erupt':
        this.thump(78, 28, .55, .62);
        this.hiss('lowpass', 1700, 110, .65, .48, 0, .002);
        this.grit(.8, .13, .03, 1600, 24);
        this.growl(92, .8, .2, .1);
        break;
      case 'launch':
        // Fire tears loose from the demon: a roaring whoosh over a low growl.
        this.hiss('bandpass', 260, 1700, .55, .32, 0, .04, 1.1);
        this.growl(78, .6, .16, .02);
        break;
      case 'impact':
        // A fireball or meteor strikes stone.
        this.thump(88, 30, .32, .4);
        this.hiss('lowpass', 1500, 140, .35, .26, 0, .002);
        this.grit(.3, .08, 0, 1400, 10);
        break;
      case 'zap':
        this.note(2300, .07, .05, 'square', 0, 800);
        this.hiss('highpass', 5200, 5200, .05, .09, 0, .001);
        break;
      case 'thunder':
        this.thunder(.45);
        break;
      case 'shatter':
        this.grit(.3, .16, 0, 4200, 22);
        this.hiss('bandpass', 5200, 2400, .35, .14, 0, .002, 1.5);
        for (let k = 0; k < 5; k++) this.note(2200 + Math.random() * 2600, .25, .03, 'sine', Math.random() * .2);
        break;
      case 'reflect':
        this.clang(760, .6, .16);
        this.thump(210, 90, .1, .16);
        break;
      case 'hurt':
        this.thump(105, 38, .32, .52);
        this.hiss('lowpass', 950, 120, .36, .36, 0, .002);
        this.note(146, .48, .18, 'triangle', 0, 32);
        break;
      case 'boss':
        this.note(110, 1.4, .29, 'triangle', 0, 41);
        this.note(147, 1.36, .25, 'triangle', .23, 62);
        this.rush(65, 430, 1.1, .36, .03, .33);
        this.growl(70, 1.3, .22, .15);
        break;
      case 'gather': {
        const tone = [123,185,165,110,73][i];
        this.note(tone, .72, .13, 'triangle', 0, tone*2, .15);
        if (i === 4) {
          this.rush(150, 1150, 1.48, .24, .54, .88);
          this.note(94, 1.59, .18, 'sine', .49, 34, .72);
        }
        this.hiss('bandpass', 180, 2400, i===4 ? 1.6 : .87, .17, 0, .28);
        break;
      }
      case 'skill':
        if (i === 0) {
          // Chain Lightning: the crack and roll of real thunder.
          this.thunder(.55);
          this.note(160, .5, .08, 'sawtooth', 0, 90);
        } else if (i === 1) {
          // Deep Freeze: ice crystallising, a cold gust and a muffled whump.
          this.thump(92, 40, .4, .26);
          this.hiss('highpass', 7000, 2600, 1.1, .13, 0, .25);
          this.grit(.6, .07, .03, 4800, 26);
          for (let k = 0; k < 8; k++) this.note(1800 + Math.random() * 3200, .5, .022, 'sine', .05 + k * .06);
        } else if (i === 2) {
          // Wind Burst: a gust that swells, howls past and trails off.
          this.hiss('bandpass', 280, 1700, .55, .32, 0, .14, .9);
          this.hiss('bandpass', 1700, 240, .95, .24, .45, .06, .9);
          this.hiss('lowpass', 520, 110, 1.3, .22, 0, .1);
        } else if (i === 3) {
          // Aegis: a rising shield hum and a bright metallic seal.
          this.note(220, 1.3, .1, 'sine', 0, 220, .2);
          this.note(331, 1.2, .06, 'sine', .05, 331, .2);
          this.note(440, .45, .05, 'triangle', 0, 880);
          this.clang(980, .8, .07, .18);
        } else {
          // Nova: a sub-bass boom, the blast's crack, rolling rumble and falling debris.
          this.thump(72, 24, 1.5, .78);
          this.hiss('highpass', 3200, 3200, .05, .34, 0, .001);
          this.hiss('lowpass', 1300, 70, 1.5, .58, 0, .003);
          this.hiss('lowpass', 190, 40, 2.4, .36, .14, .2);
          this.grit(1, .1, .25, 1600, 22);
        }
        this.chime([494, 740, 330, 440, 587][i], [[0, 7, 12], [0, 5, 9, 12], [7, 5, 0], [0, 4, 7, 12], [0, 7, 12, 16, 19]][i], .065, .07);
        break;
      case 'charged':
        this.chime(440, [0, 7, 12, 14, 19], .062, .12);
        break;
      case 'heal':
        this.chime(528, [0, 4, 7], .092, .10);
        break;
      case 'enter':
        this.rush(190, 1900, 1.42, .30, 0, .32);
        this.chime(293.66, [0, 7, 12, 15, 19], .115);
        this.note(94, 1.4, .28, 'sine', .36, 36);
        break;
      case 'won':
      case 'clear':
        this.chime(293.66, [0, 4, 7, 12, 14, 19, 24], .13, .17);
        break;
      case 'lost':
        this.chime(220, [7, 3, 0, -5, -12], .22, .18);
        break;
    }
  }

  update(scene, level = 0, boss = false) {
    const a = this.ac;
    if (!a || !this.opts.music || this.opts.mute || a.state !== 'running') return;
    const battle = scene === 'play',
      state = battle ? level : 'calm';
    if (state !== this.scene) {
      this.beat = 0;
      this.next = a.currentTime;
      this.scene = state;
    }
    if (this.next < a.currentTime - .1) this.next = a.currentTime;
    let step = battle ? Math.max(.19, .34 - .017 * level) : .46;
    while (this.next < a.currentTime + .10) {
      const b = this.beat++,
        idx = b % 8,
        bar = Math.floor(b / 8),
        t = Math.max(.003, this.next - a.currentTime);
      const chord = [[38, 45, 53, 57, 64], [34, 41, 50, 53, 60], [41, 48, 57, 60, 67], [36, 43, 52, 55, 62], [38, 45, 53, 60, 65], [34, 41, 50, 57, 65], [31, 38, 46, 53, 57], [33, 40, 49, 52, 59]][bar % 8];
      const hz = n => 440 * 2 ** ((n - 69) / 12);
      const play = (n, d, v, w = 'sine', attack = .02) => this.note(hz(n), d, v, w, t, hz(n) * 1.0008, attack, this.melody);
      if (idx === 0) {
        play(chord[0], step * 12, .23, 'triangle', .17);
        for (let n of chord.slice(1, 4)) play(n, step * 13, .11, 'sine', .38);
      }
      if (battle || idx % 2 === 0) {
        let n = chord[[1, 2, 3, 2, 4, 3, 2, 3][idx]] + 12;
        if (bar % 2 && idx === 6) n += 12;
        play(n, 1.1, idx % 2 === 0 ? .102 : .056);
        play(n + 12, .39, .019);
      }
      if (battle && (idx % 4 === 0 || (level > 0 || boss) && idx === 6)) this.note(105, .50, .245, 'sine', t, 29, .004, this.melody);
      if (battle && (level > 0 || boss) && [1, 3, 5, 7].includes(idx)) play(chord[0] + 12, .18, .102, 'triangle');
      if (boss && idx % 2 === 0) play(chord[0], .34, .137, 'triangle');
      this.next += step;
    }
  }
}
