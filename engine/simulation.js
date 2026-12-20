// Pure simulation shared by the browser and the score verifier.
// Animation and audio subscribers must never consume the seeded random stream.
import { TAU, sin, cos, clamp, CX, CY, rng } from './math.js';
import { WAVES, TYPES, SKILLS, MODES, ATTACKS, relicsFor } from './catalog.js';
import { chooseWord } from './words.js';

// A normal stage sends monsters for this long, then lasts until the arena is empty.
export const STAGE = 90;
// Safety cap on any stage (a colossus has no clock of its own); verification replays at most this long.
export const CAP = 600;
export class Run {
  constructor(mode = 1, seed = Date.now(), notify = () => {}, stage = 0, carry = null) {
    this.mode = mode;
    this.diff = MODES[mode];
    this.random = rng(seed);
    this.notify = notify;
    this.hp = 10;
    this.maxHP = 10;
    this.charge = 0;
    this.score = 0;
    this.kills = 0;
    this.bestChain = 0;
    this.totalLetters = 0;
    this.words = 0;
    this.attacks = 0;
    this.keys = 0;
    this.correct = 0;
    this.seconds = 0;
    this.relics = [];
    this.uid = 1;
    this.recent = [];
    if (carry) Object.assign(this, carry, {
      relics: [...carry.relics]
    });
    this.start(stage);
  }

  start(i) {
    this.level = i;
    this.elapsed = 0;
    this.state = 'active';
    this.units = [];
    this.input = '';
    this.lock = null;
    this.timers = SKILLS.map(() => 0);
    this.ice = 0;
    this.barrier = 0;
    this.invuln = 0;
    this.spawnAt = 1.7;
    this.poolIndex = 0;
    this.streak = 0;
    this.mistake = false;
    this.king = false;
    this.reason = '';
    this.bossTime = 0;
    this.credited = 0;
    this.fallen = false;
    this.nextHeal = 10;
    this.levelKills = 0;
    this.before = {
      keys: this.keys,
      correct: this.correct,
      words: this.words,
      score: this.score,
      kills: this.kills,
      seconds: this.seconds
    };
    this.checkpoint = {};
    for (const k of ['totalLetters', 'hp', 'maxHP', 'charge', 'score', 'kills', 'words', 'attacks', 'seconds', 'keys', 'correct', 'bestChain']) this.checkpoint[k] = this[k];
    this.boss = null;
    // On a boss stage the arena holds only the colossus.
    if (WAVES[i].colossus) return;
    this.spawn('basic', -2.58, .84, this.mode === 0 && i === 0 ? 'rune' : null);
    this.spawn(i === 0 ? 'basic' : i === 1 ? 'tank' : 'evolver', -.35, .94, this.mode === 0 && i === 0 ? 'ash' : null);
    this.spawn('basic', 2.5, .99, this.mode === 0 && i === 0 ? 'mist' : null);
  }

  retry() {
    Object.assign(this, this.checkpoint);
    this.start(this.level);
  }

  advance(choice) {
    const offer = relicsFor(this.level);
    if (this.state !== 'clear' || this.level === WAVES.length - 1 || !offer[choice]) return;
    const title = offer[choice].title;
    // Boons (stage III on) apply once and are not kept as relics.
    if (this.level < 2) this.relics.push(title);
    if (title === 'Bulwark') this.maxHP += 2;
    if (title === 'Overcharge') this.charge = 10;
    this.hp = Math.min(this.maxHP, this.hp + (title === 'Mending' ? 6 : 2));
    if (this.level === 0 && this.has('Heartwood')) this.hp = this.maxHP = 12;
    if (this.has('Moonstone')) this.hp = Math.min(this.maxHP, this.hp + 3);
    this.start(this.level + 1);
  }

  has(name) {
    return this.relics.includes(name);
  }

  cd(i) {
    return SKILLS[i].cd * (this.has('Hourglass') ? .70 : 1);
  }
  get multiplier() {
    return 1 + Math.min(4, Math.floor(this.streak / 5)) * .25;
  }

  // The stage clock: a countdown on normal stages, the time spent on the colossus once it appears.
  timer() {
    const wave = WAVES[this.level];
    return wave.colossus ? { up: true, seconds: Math.max(0, this.elapsed - wave.intro) } : { up: false, seconds: Math.max(0, STAGE - this.elapsed) };
  }

  stats(stage = false) {
    const old = stage ? this.before : {},
      get = k => this[k] - (old[k] || 0),
      hits = get('correct'),
      total = get('keys'),
      time = get('seconds');
    return {
      accuracy: total ? Math.round(hits * 100 / total) : null,
      wpm: time >= 1 ? Math.round(hits * 12 / time) : 0,
      kills: get('kills'),
      words: get('words'),
      score: get('score'),
      time
    };
  }

  word(type, extra = 0) {
    const wave = WAVES[this.level],
      guardian = TYPES[type].guardian;
    let n = guardian ? wave.guardLength : wave.length;
    if (type === 'fast' || type === 'shard') n -= 2;
    if (type === 'tank') n++;
    n += extra;
    const change = this.mode === 0 ? guardian ? -3 : -2 : this.mode === 2 ? 2 : 0;
    return chooseWord(this.random, clamp(n + change + (this.random() < .5 ? 1 : 0), 3, 15), this.units, this.recent);
  }

  spawn(type, a, r = 1, forced = null) {
    if (this.units.filter(u => u.live).length >= 12) return;
    if (a == null) {
      let best = -1;
      for (let k = 0; k < 18; k++) {
        const theta = this.random() * TAU;
        const gap = Math.min(1.4, ...this.units.filter(u => u.live).map(u => Math.hypot((cos(theta) - cos(u.a) * u.r) * 1.55, sin(theta) - sin(u.a) * u.r)));
        let rating = gap + this.random() * .17 - .21 * (Math.abs(cos(theta)) < .28);
        if (rating > best) {
          a = theta;
          best = rating;
        }
      }
    }
    let cfg = TYPES[type],
      u = {
        ...cfg,
        id: this.uid++,
        type,
        hp: cfg.hp,
        max: cfg.hp,
        a,
        r,
        age: 0,
        walk: 0,
        channel: 0,
        kick: 0,
        flash: 0,
        struck: 0,
        live: true,
        word: forced || this.word(type),
        phase: this.random() * TAU
      };
    if (u.guardian) {
      const wave = WAVES[this.level];
      Object.assign(u, { name: wave.title, hp: wave.guardHP, max: wave.guardHP, chargeTime: wave.charge });
      if (this.mode === 0) u.max = u.hp = Math.max(3, u.max - 2);
    }
    this.units.push(u);
    this.point(u);
    this.notify('spawn', u);
    return u;
  }

  point(u) {
    u.x = CX + 614 * cos(u.a) * u.r;
    u.y = CY + 280 * sin(u.a) * u.r;
  }

  clear() {
    this.input = '';
    this.lock = null;
    this.mistake = false;
  }

  back() {
    this.input = this.input.slice(0, -1);
    if (!this.input) this.clear();
  }

  miss() {
    this.streak = 0;
    this.mistake = true;
    this.notify('miss', this.lock);
  }

  letter(ch) {
    if (this.state !== 'active' || !/^[a-z]$/.test(ch)) return;
    if (!this.lock) {
      this.lock = this.units.find(u => u.live && !u.burrow && this.visible(u) && u.word[0] === ch) || SKILLS.find(s => s.word[0] === ch) || null;
    }
    this.keys++;
    if (!this.lock || this.lock.word[this.input.length] !== ch) {
      this.miss();
      return;
    }
    this.correct++;
    this.input += ch;
    this.notify('key', {
      at: this.input.length,
      target: this.lock
    });
    if (this.input === this.lock.word) {
      const u = this.lock,
        idx = SKILLS.indexOf(u),
        clean = !this.mistake;
      this.clear();
      if (idx >= 0) {
        if (this.cast(idx)) this.words++;
        return;
      }
      this.words++;
      this.attacks++;
      if (clean) this.streak++;
      this.credited += u.word.length;
      this.totalLetters += u.word.length;
      this.score += u.word.length * (clean ? 13 : 8);
      this.bestChain = Math.max(this.bestChain, this.streak);
      this.notify('cast', {
        u,
        clean
      });
      this.hit(u, this.sunbreak(u));
      if (this.has('Stormglass') && this.attacks % 4 === 0) {
        let next = this.nearest().find(v => v !== u);
        if (next) {
          this.notify('bolt', {
            a: u,
            b: next,
            color: SKILLS[0].color
          });
          this.hit(next);
        }
      }
      if (this.streak && this.streak % 5 === 0) this.notify('streak', this.streak);
    }
  }

  // Between attacks the colossus shows no word: it can only be wounded by dodging.
  visible(u) {
    return !(u.anchored && u.rest > 0);
  }

  // The colossus winds up an attack. Typing its word before the blow lands dodges it and wounds the colossus.
  windup(boss) {
    const pick = ATTACKS[Math.floor(this.random() * ATTACKS.length)];
    if (this.lock === boss) this.clear();
    Object.assign(boss, { attack: pick.kind, rest: 0, channel: 0, damage: pick.hurt, chargeTime: pick.time * WAVES[this.level].colossus.pace * (boss.enraged ? .8 : 1) });
    boss.word = this.word(boss.type, pick.len);
    this.notify('windup', boss);
  }

  // Golems fall to one word. Every third word on a guardian hits twice (Eclipse King: 9 hits to 7).
  sunbreak(u) {
    if (!this.has('Sunbreaker')) return 1;
    if (u.type === 'tank') return 2;
    return u.guardian && ++u.struck % 3 === 0 ? 2 : 1;
  }

  // Health lost to a monster's attack, in quarter bars. Later stages hit harder; guardians cap at 3 bars.
  damage(u) {
    const raw = Math.round(u.damage * (1 + .08 * this.level) * 4) / 4;
    return u.guardian ? Math.min(3, raw) : Math.min(2, raw);
  }

  nearest() {
    return this.units.filter(u => u.live && !u.burrow).sort((a, b) => (a.r - .125) * a.time - (b.r - .125) * b.time);
  }

  cast(i) {
    if (this.state !== 'active' || !SKILLS[i]) return false;
    const skill = SKILLS[i],
      targets = this.nearest();
    const reason = this.timers[i] > 0 ? 'Ready in ' + Math.ceil(this.timers[i]) + 's' : skill.charge && this.charge < 10 ? 'Charge needs ' + (10 - this.charge) + ' more' : !targets.length && (i === 0 || i === 2 || i === 4) ? 'No enemies in range' : '';
    if (reason) {
      this.notify('blocked', {
        i,
        reason
      });
      return false;
    }
    if (this.lock === skill) this.clear();
    if (skill.charge) this.charge = 0;
    this.timers[i] = this.cd(i);
    this.notify('skill', i);
    if (i === 0) {
      let start = {
        x: CX,
        y: CY - 45
      };
      for (let u of targets.slice(0, 3)) {
        this.notify('bolt', {
          a: start,
          b: u,
          color: skill.color
        });
        this.hit(u);
        start = u;
      }
    } else if (i === 1) {
      this.ice = this.has('Moonstone') ? 5 : 3;
    } else if (i === 2) {
      for (const u of targets) u.kick = .49;
    } else if (i === 3) {
      this.barrier = 6;
    } else if (i === 4) {
      for (const u of targets) {
        this.hit(u, 2);
        u.kick = .38;
      }
    }
    return true;
  }

  hit(u, amount = 1) {
    if (!u.live) return;
    if (this.lock === u) this.clear();
    u.hp -= amount;
    u.channel = 0;
    if (u.hp > 0) {
      u.flash = .28;
      u.kick = .12;
      u.word = this.word(u.type);
      this.score += Math.round(50 * this.diff.pts);
      this.notify('break', u);
      if (u.anchored) {
        Object.assign(u, { rest: u.enraged ? .7 : 1.1, attack: null });
        this.notify('dodge', u);
      }
      return;
    }
    u.live = false;
    this.kills++;
    this.levelKills++;
    if (u.guardian) this.fallen = true;
    // The colossus falls and the stage is won on the spot.
    if (u === this.boss) {
      this.bossTime = this.elapsed - WAVES[this.level].intro;
      this.score += 1000 + Math.round(this.hp * 50) + Math.round(Math.max(0, 120 - this.bossTime) * 25);
      this.finish(this.level === WAVES.length - 1 ? 'won' : 'clear');
    }
    let pts = Math.round(u.value * this.diff.pts * this.multiplier);
    this.score += pts;
    const prev = this.charge;
    this.charge = Math.min(10, this.charge + (this.has('Starfire') ? 2 : 1));
    this.notify('kill', {
      u,
      pts
    });
    if (this.charge === 10 && prev < 10) this.notify('charged');
    if (this.levelKills >= this.nextHeal) {
      this.nextHeal += 10;
      if (this.hp < this.maxHP) {
        this.hp++;
        this.notify('heal');
      }
    }
    if (u.type === 'splitter') {
      for (const sign of [-1, 1]) this.spawn('shard', u.a + .34 * sign, clamp(u.r + .3, .66, 1));
    }
  }

  update(dt) {
    if (this.state !== 'active') return;
    this.seconds += dt;
    this.elapsed += dt;
    for (const k of ['ice', 'barrier', 'invuln']) this[k] = Math.max(0, this[k] - dt);
    this.timers = this.timers.map(t => Math.max(0, t - dt));
    this.units = this.units.filter(u => u.live);
    const l = this.level;
    const wave = WAVES[l];
    if (wave.colossus && !this.king && this.elapsed >= wave.intro) {
      // A colossus fills the top of the arena and prowls there.
      const unit = this.spawn(wave.guardian, -Math.PI / 2, 1);
      Object.assign(unit, { anchored: true, size: 330, rest: 1.6, attack: null });
      this.boss = unit;
      this.king = true;
      this.notify('boss', unit);
    }
    const boss = this.boss;
    if (boss?.live && this.ice <= 0) {
      if (!boss.enraged && boss.hp * 2 <= boss.max) {
        boss.enraged = true;
        this.notify('enrage', boss);
      }
      if (boss.rest > 0 && (boss.rest -= dt) <= 0) this.windup(boss);
    }
    if (!wave.colossus && !this.king && this.elapsed >= wave.intro) {
      const angle = l % 3 === 1 ? -.42 : -2.78;
      // Give the arrival a clear silhouette if a minion is already in that lane.
      const blocked = this.units.some(u => Math.hypot((cos(angle) * .94 - cos(u.a) * u.r) * 614, (sin(angle) * .94 - sin(u.a) * u.r) * 280) < 192);
      const unit = this.spawn(wave.guardian, blocked ? null : angle, .94);
      if (unit) {
        this.king = true;
        this.notify('boss', unit);
      }
    }
    // Fast typists should have a fresh word quickly after a clean sweep.
    if (!this.units.length) this.spawnAt = Math.min(this.spawnAt, this.elapsed + .52);
    if (!wave.colossus && this.elapsed >= this.spawnAt && this.elapsed < STAGE - 2.4) {
      const pool = wave.types;
      let type = pool[this.poolIndex % pool.length];
      if (l === 0 && this.elapsed < 7) type = 'basic';
      if (this.units.length < 9) {
        this.spawn(type);
        this.poolIndex++;
      }
      this.spawnAt = this.elapsed + wave.delay * this.diff.pace * (.87 + .24 * this.random());
    }
    for (let u of this.units) {
      u.age += dt;
      u.flash = Math.max(0, u.flash - dt);
      if (u.kick > 0) {
        const d = Math.min(u.kick, dt * (u.kick * 9 + .17));
        u.r = Math.min(1.02, u.r + d);
        u.kick -= d;
      }
      if (this.ice <= 0 && u.age > .32) {
        u.walk += dt;
        if (u.guardian && !(u.rest > 0)) {
          u.channel += dt / (u.chargeTime * this.diff.travel);
          if (u.channel >= 1) {
            u.channel = 0;
            if (this.barrier > 0 || this.invuln > 0) this.notify('reflect', u);else {
              const lost = this.damage(u);
              this.hp = Math.max(0, this.hp - lost);
              this.streak = 0;
              this.invuln = .9;
              this.notify('smite', { u, lost });
              if (this.hp === 0) {
                this.finish('lost');
                return;
              }
            }
            if (u.anchored) {
              if (this.lock === u) this.clear();
              Object.assign(u, { rest: u.enraged ? .7 : 1.2, attack: null });
            }
          }
        }
        if (u.anchored) {
          // It prowls along the rim and stoops toward the mage to slam.
          u.a = -Math.PI / 2 + .3 * sin(u.walk * .5 + u.phase);
          u.r = 1 - (u.attack === 'slam' ? .16 * u.channel : 0);
          u.kick = 0;
          this.point(u);
          continue;
        }
        const isOracle = u.type === 'evolver';
        const wave = isOracle ? Math.floor(u.walk / 2) % 3 : 0;
        u.a += dt * (wave === 2 ? .56 : wave === 1 ? sin(u.walk * 4) * .83 : sin(u.walk * 1.45 + u.phase) * .055);
        // Minions surge forward in short bursts on later stages.
        const surge = u.guardian ? 0 : WAVES[l].lunge * Math.max(0, sin(u.walk * 1.7 + u.phase)) ** 12 * 4;
        u.r -= dt * (wave === 2 ? .70 : 1) * (1 + surge) * WAVES[l].speed / (u.time * (u.burrow ? .42 : 1) * this.diff.travel);
      }
      this.point(u);
      // A burrower breaks the surface short of the mage; its word appears only now.
      if (u.burrow && u.r <= .5) {
        u.burrow = false;
        u.age = 0;
        this.notify('surface', u);
      }
      if (u.r > (u.guardian ? .29 : .16)) continue;
      if (this.barrier > 0 || this.invuln > 0) {
        u.kick = .53;
        u.r += .022;
        this.notify('reflect', u);
        continue;
      }
      if (u.guardian) {
        u.kick = .62;
        u.r += .05;
      } else {
        u.live = false;
        if (this.lock === u) this.clear();
      }
      const lost = this.damage(u);
      this.hp = Math.max(0, this.hp - lost);
      this.invuln = .9;
      this.streak = 0;
      this.notify('hurt', { u, lost });
      if (this.hp <= 0) {
        this.finish('lost');
        return;
      }
    }
    this.units = this.units.filter(u => u.live);
    if (this.elapsed >= CAP) {
      this.reason = 'time';
      this.finish('lost');
      return;
    }
    if (!wave.colossus && this.elapsed + 1e-7 >= STAGE && !this.units.length) {
      if (!this.fallen) {
        this.reason = 'guardian';
        this.finish('lost');
        return;
      }
      this.score += 1000 + Math.round(this.hp * 50);
      this.finish(l === WAVES.length - 1 ? 'won' : 'clear');
    }
  }

  finish(state) {
    this.state = state;
    this.clear();
    this.notify('finish', state);
  }
}
