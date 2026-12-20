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
      this.levels();
      this.next = a.currentTime;
    } catch (_) {
      this.ac = null;
    }
  }

  levels() {
    const a = this.ac;
    if (!a) return;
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
    if (!this.ac || this.opts.mute) return;
    const a = this.ac,
      o = a.createBufferSource(),
      t = a.currentTime + at,
      v = a.createGain(),
      q = a.createBiquadFilter();
    o.buffer = this.noise;
    q.type = 'bandpass';
    q.Q.value = .8;
    q.frequency.setValueAtTime(f, t);
    q.frequency.exponentialRampToValueAtTime(end, t + len);
    v.gain.setValueAtTime(.0001, t);
    v.gain.linearRampToValueAtTime(vol, t + attack);
    v.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(q);
    q.connect(v);
    v.connect(this.effects);
    o.start(t);
    o.stop(t + len);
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
      case 'key':
        this.note([330, 440, 494, 587, 659, 740, 880, 988, 1175][i % 9], .19, .072);
        this.rush(4300, 930, .06, .047);
        break;
      case 'miss':
        this.note(170, .16, .13, 'triangle', 0, 80);
        this.rush(670, 180, .08, .13);
        break;
      case 'cast':
        this.rush(6100, 210, .41, .31);
        this.note(190, .3, .30, 'triangle', .025, 44);
        this.note(1175, .37, .073, 'sine', .06, 2349);
        this.note(88, .33, .2, 'sine', 0, 48);
        break;
      case 'break':
        this.rush(2800, 400, .3, .27);
        this.chime(494, [0, 13], .045, .08);
        break;
      case 'hurt':
        this.note(146, .48, .37, 'triangle', 0, 32);
        this.rush(410, 80, .4, .43);
        break;
      case 'boss':
        this.note(110, 1.4, .29, 'triangle', 0, 41);
        this.note(147, 1.36, .25, 'triangle', .23, 62);
        this.rush(65, 430, 1.1, .36, .03, .33);
        break;
      case 'skill':
        this.rush(300, 3490, 1, .3, 0, .13);
        this.note(130, .68, .38, 'sine', .01, 30);
        this.chime([494, 740, 330, 440, 587][i], [[0, 7, 12], [0, 5, 9, 12], [7, 5, 0], [0, 4, 7, 12], [0, 7, 12, 16, 19]][i], .065, .118);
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
    let step = battle ? [.34, .30, .263][level] : .46;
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
