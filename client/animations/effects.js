import { sin, cos, clamp, ease, PI, TAU, CX, CY, rng } from '../../engine/math.js';
import { SKILLS } from '../../engine/catalog.js';
import { GOLD, MINT, IVORY, RED, WHITE, Painter } from '../paint.js';
import { dissolver, bars } from './dissolve.js';
import { away, launch, spill, corpse, fall, step, drawStains, drawAirborne, stain, puff, sounding } from './impact.js';
import { lightning, freeze, gale, nova, ripple, stepSpells, drawSpellsFloor, drawSpellsAir, groundDistance, NOVA_SPEED } from './spells.js';
import { erupt } from './burrow.js';
import { beginBossScene } from './boss-scene.js';
import { beginCast } from './cinematic.js';
import { impactFloor } from './quake.js';
import { flare } from './lighting.js';
import { expire } from './lifetime.js';

/* Combat events fan out into audio, transient lights and simulated debris.
   The visual random stream never changes future words or enemy spawns. */
const FXCOLORS = ['#7dfbff', '#a7c4ff', '#75ffbf', '#ffe293', '#ffac67'];
export class BattleFX extends Painter {
  constructor(c, images, opts, sound) {
    super(c, images, opts);
    this.sound = sound;
    const random = rng(721);
    this.dust = Array.from({
      length: 155
    }, () => [random() * 1660 - 30, random() * 920, random(), random() * TAU]);
    this.resetEffects();
  }

  resetEffects() {
    this.cinema = null;
    this.lastBoss = null;
    this.finale = false;
    this.reaction = null;
    this.landing = null;
    this.particles = [];
    this.effects = [];
    this.strikes = [];
    this.shots = [];
    this.strays = [];
    this.gore = [];
    this.stains = [];
    this.corpses = [];
    this.puffs = [];
    this.crystals = [];
    this.gusts = [];
    this.novas = [];
    this.cracks = [];
    this.ripples = [];
    this.frostAge = 0;
    this.wardAge = 0;
    this.wasIce = false;
    this.hop = 0;
    this.lastTarget = null;
    this.toast = null;
    this.shake = 0;
    this.pulseIn = 0;
    this.flash = 0;
    this.hurt = 0;
    this.error = 0;
    this.casting = 0;
    this.power = 0;
    this.face = false;
    this.skillLight = 0;
    this.healing = 0;
    this.heroCol = MINT;
    this.announce = null;
  }

  emit(kind, x, y, col, life, data = {}) {
    this.effects.push({
      kind,
      x,
      y,
      col,
      life,
      age: 0,
      ...data
    });
  }

  say(text, color = GOLD, life = 1.55) {
    this.toast = {
      text,
      color,
      life,
      max: life
    };
  }

  burst(x, y, col, count = 30, energy = 1) {
    if (this.detail === 0) count = Math.ceil(count * .5);
    if (this.opts.subtle) count = Math.ceil(count * .42);
    if (this.opts.low) count = Math.ceil(count * .33);
    for (let k = 0; k < count; k++) {
      const a = Math.random() * TAU,
        s = (85 + Math.random() * 410) * energy,
        life = .32 + Math.random() * .68;
      this.particles.push({
        x,
        y,
        z: 0,
        vx: cos(a) * s,
        vy: sin(a) * s * .8,
        vz: (k % 3 === 0 ? 1 : .35) * (50 + Math.random() * 300),
        life,
        age: 0,
        size: Math.random() * 5 + 1,
        angle: a,
        spin: Math.random() * 17 - 8,
        col: k % 4 === 1 ? '#fff6c7' : col,
        type: k % 4
      });
    }
    const limit = [160,350,630][this.detail ?? 2];
    if (this.particles.length > limit) this.particles.splice(0, this.particles.length - limit);
  }

  stain(x, y, r, col, grow) {
    stain(this, x, y, r, col, grow);
  }

  puff(x, y, vx, vy, r, col) {
    puff(this, x, y, vx, vy, r, col);
  }

  // An invisible shot: the hit and kill effects for u play after delay seconds.
  defer(u, delay, extra = {}) {
    this.shots.push({ u, x0: u.x, y0: u.y, x: u.x, y: u.y, age: -delay, dur: .001, arc: 0, trail: [], events: [], hidden: true, ...extra });
  }

  zap(x1, y1, x2, y2, col = '#66edff') {
    this.strikes.push({
      x1,
      y1,
      x2,
      y2,
      col,
      seed: Math.random() * 1e6,
      age: 0,
      life: .45
    });
    this.emit('hit', x2, y2, col, .41);
    this.burst(x2, y2, col, 14, .85);
  }

  onEvent(type, data) {
    const s = this.sound,
      r = this.run;
    switch (type) {
      case 'spawn':
        if (data.burrow) s.cue('dig');else this.emit('portal', data.x, data.y + 22, data.color, .74);
        break;
      case 'surface':
        erupt(this, data);
        s.cue('erupt');
        break;
      case 'boss':
        if(!beginBossScene(this,data,'enter')) this.announce = {
          msg: data.name,
          life: 2.3,
          color: data.color
        };
        this.shake = 6;
        this.burst(data.x, data.y, data.color, 45);
        s.cue('boss');
        break;
      case 'leap':
        s.cue('leap');
        this.burst(data.x, data.y+60, data.signature.color, 12, .68);
        break;
      case 'slam': {
        this.landing={u:data,age:0};
        const x = data.x, y = data.y + (data.anchored ? 155 : data.size*.37);
        const color = data.signature.color;
        this.shake = Math.max(this.shake,this.opts.subtle ? 3 : 11);
        this.emit('fault',x,y,color,this.opts.low ? .45 : 1.25);
        this.burst(x,y,color,32,1.1);
        if (!this.opts.low && !this.opts.subtle) {
          for (let i=0;i<8;i++) this.puff(x,y,cos(i*TAU/8)*170,sin(i*TAU/8)*74,24,'#968678');
        }
        this.announce = null;
        if (!data.anchored) this.say(data.signature.name+'  ·  Type '+data.word+' to interrupt', color,1.7);
        s.cue('slam',r.level);
        break;
      }
      case 'windup':
        // A fresh attack: nothing thrown yet, and meteors fall on new spots.
        Object.assign(data, { thrown: 0, landed: 0, seed: Math.random() * 6.28 });
        this.shake = Math.max(this.shake, 3);
        this.say(data.signature.name + '  ·  Type  ' + data.word.toUpperCase() + '  to dodge', RED, 1.6);
        s.cue('boss');
        break;
      case 'dodge':
        this.react(data,'dodge');
        // The mage turns the attack aside and the demon reels from the counterspell.
        this.deflect?.(data);
        data.stagger = 1;
        this.toast = null; // The hint named the word just typed.
        this.shake = Math.max(this.shake, 5);
        this.emit('streak', CX, CY - 116, MINT, 1, { num: 'DODGED' });
        this.emit('ring', CX, CY, MINT, .4, { radius: 150 });
        this.burst(data.x, data.y + 40, MINT, 40, 1.2);
        s.cue('hover');
        break;
      case 'awaken':
      case 'finalPhase':
        this.say(type === 'awaken' ? 'Phase II · Gathering fury' : 'Final phase · Break the curse', GOLD);
        this.emit('wave', data.x, data.y, GOLD, .88, {radius: 490, skill: 4});
        s.cue('boss');
        break;
      case 'notice':
        this.say(data, GOLD);
        break;
      case 'enrage':
        data.roar = 1;
        this.shake = 12;
        this.announce = { msg: data.name + ' is enraged', life: 2.3, color: RED, plain: true };
        this.burst(data.x, data.y, RED, 60, 1.4);
        s.cue('thunder');
        s.cue('erupt');
        break;
      case 'smite': {
        const delayed=beginBossScene(this,data.u,'hit',data.lost);
        this.react(data.u,'hit',data.lost);
        this.zap(data.u.x, data.u.y, CX, CY, data.u.signature.color);
        this.shake = 6 + data.lost * 4;
        this.hurt = .3 + data.lost * .15;
        this.emit('score', CX, CY - 80, RED, .9, {
          num: '−' + bars(data.lost) + ' HP'
        });
        if (data.u.anchored) {
          // The fire lands on the mage: a fireball, the tide washing over or the great meteor.
          data.u.swing = 1;
          if (this.detail) this.emit('flare', CX, CY - 20, '#ff6a14', .5, { radius: 480 });
          data.u.last = null;
          this.shake = 14 + data.lost * 4;
          if (data.u.attack !== 'volley') this.emit('ring', CX, CY, '#ff6a14', .6, { radius: 320 });
          this.burst(CX, CY, '#ff6a14', 70, 1.4);
          if(!delayed) s.cue('erupt');
        }
        this.say(data.u.signature.description, data.u.signature.color, 1.65);
        if(!delayed) { s.cue('thunder'); s.cue('hurt'); }
        break;
      }
      case 'miss':
        if (!this.announce && (!this.toast || this.toast.hint)) {
          this.say(data ? 'Next letter  ' + data.word[r.input.length].toUpperCase() + '    ·    Space to switch' : 'Start with a word on screen', RED, 1.3);
          this.toast.hint = true;
        }
        this.error = .22;
        this.shake = Math.max(1.2, this.shake);
        s.cue('miss');
        break;
      case 'key':
        {
          this.error = 0;
          if (this.toast?.hint) this.toast = null;
          if (data.target.x != null) this.face = data.target.x > CX;
          const x = CX + (this.face ? 1 : -1) * 45;
          this.burst(x, CY - 74, MINT, 3, .22);
          s.cue('key', data.at + Math.min(4, Math.floor(r.streak / 5)));
          if (!this.opts.subtle && !this.opts.low && data.target.x != null)
            this.emit('rune', data.target.x, data.target.y, MINT, .23);
          break;
        }
      case 'cast':
        {
          this.power = 0;
          this.casting = .42;
          this.face = data.u.x > CX;
          this.heroCol = MINT;
          const x = CX + (this.face ? 1 : -1) * 71;
          // The bolt flies to the target; its hit and kill effects wait for it to land.
          launch(this, data.u, x, CY - 57).perfect = data.clean;
          this.lastTarget = data.u;
          this.burst(x, CY - 57, MINT, 8, .4);
          this.emit('ring', CX, CY + 21, MINT, .52, {
            radius: 153
          });
          this.shake = Math.max(this.shake, 1.6);
          s.cue('cast');
          break;
        }
      case 'bolt':
        {
          // Chain hops strike one after another; a relic bolt waits for the wand shot to land.
          const lead = this.shots.find(f => f.u === data.a && !f.hidden),
            delay = lead ? lead.dur - lead.age : this.hop++ * .09;
          this.strikes.push({
            x1: data.a.x,
            y1: data.a.y - (data.a.size ? 7 : 0),
            x2: data.b.x,
            y2: data.b.y - 7,
            col: data.color,
            seed: Math.random() * 1e6,
            age: -delay,
            life: .5
          });
          this.defer(data.b, delay + .02, {
            shock: true
          });
          break;
        }
      case 'break':
        {
          if (data.guardian) {
            this.emit('ring', data.x, data.y, MINT, .55, {radius: 205});
            this.burst(data.x, data.y, '#b9fbff', 30, .95);
            s.cue('shatter');
          }
          const shot = this.shots.find(f => f.u === data);
          if (shot) shot.events.push(['break', data]);else this.impact(data);
          break;
        }
      case 'kill':
        {
          // Enemies consumed by the singularity must not reappear as intact bodies.
          if (this.cinema?.id === 4 && this.cinema.age === 0) {
            this.emit('soul',data.u.x,data.u.y,GOLD,.75);
            this.emit('score',data.u.x,data.u.y-30,GOLD,.95,{num:'+'+data.pts});
            break;
          }
          // The last word on a guardian is the wizard's finishing move. Nova's own scene already shows its end.
          if (data.u.guardian) beginBossScene(this, data.u, 'defeat');
          const shot = this.shots.find(f => f.u === data.u),
            body = corpse(data.u, !!shot);
          if (data.u.anchored) body.life = 2.4;
          this.corpses.push(body);
          if (shot) shot.events.push(['kill', data, body]);else this.impact(data.u, data, body);
          break;
        }
      case 'killed':
        {
          const {
            u,
            pts
          } = data;
          const big = u.guardian;
          if (!this.opts.low && !this.opts.subtle && pts)
            this.emit('soul', u.x, u.y, big ? GOLD : u.color, .82);
          if (!pts) break; // Thralls crumbling with their colossus.
          if (u.type !== 'burrower') this.emit('echo', u.x, u.y, u.color, .33, {
            sprite: u.sprite,
            size: u.size
          });
          s.cue('kill', sounding(u) + (big ? 3 : 0));
          this.emit('score', u.x, u.y - 32, big ? GOLD : '#fff9df', .9, {
            num: '+' + pts
          });
          this.burst(u.x, u.y, u.color, big ? 88 : 30, big ? 1.5 : 1);
          if (big) {
            this.emit('wave', u.x, u.y, GOLD, 1.1, {
              radius: 680,
              skill: 4
            });
            this.shake = Math.max(this.shake, 10);
            s.cue('charged');
            this.say(u.name + ' defeated', GOLD);
          }
          break;
        }
      case 'skill':
        {
          const col = FXCOLORS[data];
          this.heroCol = col;
          this.power = .68;
          this.skillLight = .65;
          this.emit('sigil', CX, CY + 20, col, 1.2, {
            radius: 260
          });
          this.say(SKILLS[data].title, col, 1.16);
          if (!beginCast(this,data)) s.cue('skill', data);
          // A streak of light across the arena above the mage, kept clear of the mage itself.
          if (this.detail) this.emit('flare', CX, CY - 120, col, .6, { radius: data === 4 ? 700 : 480 });
          if (data === 0) {
            this.hop = 0;
            this.flash = .2;
            this.shake = Math.max(this.shake, 4);
            this.burst(CX, CY - 45, col, 46, 1.1);
          } else if (data === 1) {
            freeze(this);
            this.flash = .26;
            this.shake = Math.max(this.shake, 3);
            this.emit('wave', CX, CY, col, .9, {
              radius: 930,
              skill: 1
            });
            this.burst(CX, CY, '#e6f8ff', 70, 1.3);
          } else if (data === 2) {
            gale(this);
            this.shake = Math.max(this.shake, 6);
            this.emit('wave', CX, CY, col, .82, {
              radius: 930,
              skill: 2
            });
          } else if (data === 3) {
            this.wardAge = 0;
            this.flash = .18;
            this.shake = Math.max(this.shake, 2.5);
            this.emit('ring', CX, CY + 21, col, .6, {
              radius: 175
            });
            this.burst(CX, CY - 14, col, 54, .9);
          } else {
            nova(this);
            this.flash = .42;
            this.shake = 16;
            this.burst(CX, CY - 20, col, 110, 1.9);
            // Time the arena echoes to the expanding ring. Nova already resolved the kills.
            for (const u of r.units) if (u.live && !u.burrow) {
              const delay = groundDistance(u.x, u.y) / NOVA_SPEED;
              if(this.cinema?.id!==4) this.defer(u, delay);
              this.emit('pillar', u.x, u.y, col, .7 + delay);
            }
          }
          break;
        }
      case 'blocked':
        // Cooling spells show their seconds left on the spell itself.
        if (r.timers[data.i] > 0) this.skillNote = { i: data.i, life: 1.3 };else this.say(data.reason, SKILLS[data.i].color, 1.25);
        s.cue('miss');
        break;
      case 'hurt':
        this.react(data.u,'hit',data.lost);
        // Heavier monsters hit harder: more shake, more red, more blood.
        this.shake = 4 + data.lost * 5;
        this.hurt = .25 + data.lost * .18;
        this.burst(CX, CY, RED, 16 + data.lost * 18);
        this.emit('score', CX, CY - 80, RED, .9, {
          num: '−' + bars(data.lost) + ' HP'
        });
        if (!data.u.guardian) this.corpses.push(dissolver(data.u, data.lost));
        s.cue('hurt');
        break;
      case 'reflect':
        this.burst(data.x, data.y, GOLD, 20);
        this.emit('ring', CX, CY, GOLD, .45, {
          radius: 173
        });
        if (r.barrier > 0) {
          this.react(data,'block');
          const delayed=beginBossScene(this,data,'block');
          ripple(this,data,delayed);
        } else s.cue('hover');
        break;
      case 'streak':
        {
          this.emit('streak', CX, CY - 116, GOLD, 1.25, {
            num: data + ' · ' + (data >= 30 ? 'ASCENDANT' : data >= 20 ? 'LEGENDARY' : data >= 15 ? 'MASTER' : data >= 10 ? 'MYSTIC' : 'ARCANE')
          });
          const recent = this.lastTarget;
          if (recent) {
            const {
              x,
              y
            } = recent;
            this.zap(x - 35, -40, x, y, '#fff1a8');
            this.emit('pillar', x, y, GOLD, .6);
            this.emit('sigil', x, y + 24, GOLD, .7, {
              radius: 157
            });
            this.burst(x, y, GOLD, 37, 1.25);
          }
          s.cue('heal');
          break;
        }
      case 'heal':
        this.healing = .95;
        this.burst(CX, CY, '#71ffb2', 30, .5);
        this.emit('score', CX, CY - 80, '#71ffb2', 1.1, {
          num: '+1 HP'
        });
        s.cue('heal');
        break;
      case 'charged':
        this.say('Ward & Nova ready', GOLD, 2.0);
        s.cue('charged');
        break;
      case 'finish':
        {
          this.flash = .27;
          this.heroCol = data === 'lost' ? RED : GOLD;
          this.shake = 7;
          this.burst(CX, CY, this.heroCol, 116, 1.8);
          this.emit('wave', CX, CY, this.heroCol, 1.42, {
            radius: 1160,
            skill: 4
          });
          this.power = 1.45;
          this.toast = null;
          this.announce = null;
          s.cue(data);
          if (r?.boss && r.fallen && data !== 'lost') s.cue('finisher');
          break;
        }
    }
  }

  // A bolt reached its target: play the hit and kill effects the simulation already decided.
  land(shot) {
    if (shot.perfect) {
      const {x, y} = shot.u;
      this.burst(x, y, GOLD, 13, .66);
      this.emit('hit', x, y, GOLD, .34);
      this.sound.cue('perfect');
    }
    if (shot.shock) {
      shot.u.fxShock = .6;
      this.sound.cue('zap');
    }
    if (!shot.events.length) return this.impact(shot.u);
    for (const [type, data, body] of shot.events) type === 'kill' ? this.impact(data.u, data, body) : this.impact(data);
  }

  // White flash, recoil, screen shake, and blood or sparks thrown away from the mage.
  impact(u, kill = null, body = null) {
    const dir = away(u),
      big = u.guardian;
    this.emit('hit', u.x, u.y - 7, u.color, .3);
    if (this.detail) this.emit('flare', u.x, u.y - 7, u.color, kill ? .45 : .28, { radius: kill ? (big ? 420 : 300) : 200 });
    this.burst(u.x, u.y - 7, u.color, kill ? 0 : 12, .8);
    spill(this, u, dir, kill ? big ? 3 : 1.6 : big ? .9 : .7);
    this.shake = Math.max(this.shake, kill ? big ? 13 : 6.5 : big ? 5 : 4);
    if (!kill) {
      u.fxFlash = .17;
      u.fxp ||= 0;
      u.fxv = (u.fxv || 0) + (big ? 260 : 560);
      u.fxdx = dir[0];
      u.fxdy = dir[1];
      this.sound.cue('break', sounding(u));
      return;
    }
    fall(body, dir);
    this.onEvent('killed', kill);
  }

  react(u,kind,lost=0) {
    const d=Math.hypot(CX-u.x,CY-u.y) || 1;
    this.reaction={kind,dx:(CX-u.x)/d,dy:(CY-u.y)/d,age:0,
      strength:clamp(.52+lost*.27,.52,1.3),life:kind==='hit' ? .49 : .34};
  }

  updateFx(dt) {
    if(this.reaction && (this.reaction.age+=dt)>=this.reaction.life) this.reaction=null;
    if(this.landing && (this.landing.age+=dt)>.58) this.landing=null;
    if (this.screen === 'play') {
      if (this.run.hp <= 3 && (this.pulseIn -= dt) <= 0) {
        this.sound.cue('pulse');
        this.pulseIn = .95;
      }
      for (const u of this.run.units) {
        const threat = u.guardian ? u.channel > .52 : !u.burrow && u.r < .31;
        if (threat && !u.warned) this.sound.cue('warning', clamp((u.x-CX)/220,-1,1));
        u.warned = threat;
      }
    }
    this.clock += dt;
    step(this, dt);
    const boss = this.run?.boss;
    if (boss) for (const [k, rate] of [['roar', .7], ['stagger', 2], ['swing', 1.6]]) if (boss[k]) boss[k] = Math.max(0, boss[k] - dt * rate);
    stepSpells(this, dt);
    for (const k of ['casting', 'power', 'hurt', 'error', 'skillLight', 'flash', 'healing']) this[k] = Math.max(0, this[k] - dt);
    for (const k of ['toast', 'announce', 'skillNote']) if (this[k] && (this[k].life -= dt) < 0) this[k] = null;
    this.shake *= Math.exp(-dt * 9);
    for (let f of this.effects) f.age += dt;
    for (let f of this.strikes) f.age += dt;
    const drag = Math.exp(-dt * 2.1);
    for (let p of this.particles) {
      p.age += dt;
      p.angle += p.spin * dt;
      p.vx *= drag;
      p.vy *= drag;
      p.vz -= dt * 670;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.z < 0 && p.vz < 0) {
        p.z = 0;
        p.vz *= -.33;
        p.vx *= .84;
        p.vy *= .84;
      }
    }
    expire(this.effects);
    if (this.strikes.length) this.strikes = this.strikes.filter(f => f.age < (f.life || .39));
    expire(this.particles);
  }

  seal(x, y, r, ratio, time, col, details = 1) {
    this.group(x, y, 0, 1, ratio);
    this.ring(0, 0, r, col, 1.5);
    this.ring(0, 0, r * .94, col + 'aa', 1.2);
    this.ring(0, 0, r * .71, col + 'aa', 1.5);
    this.group(0, 0, time);
    for (let j = 0; j < 8; j++) {
      this.group(0, 0, j * PI / 4);
      this.diamond(0, -r * .92, r * .045, r * .115, col, 1.4);
      this.diamond(0, -r * .92, r * .017, r * .052, col);
      this.oval(0, 0, r * 1.045, r * 1.045, col, 2, .10, .68);
      this.line([0, -r * .84, r * .27, -r * .38, r * .59, -r * .59], col + '80', 1);
      if (details) {
        for (let m = 1; m < 8; m++) {
          const t = m * PI / 32,
            rad = m % 2 ? .975 : .94;
          this.line([cos(t) * r * .998, sin(t) * r * .998, cos(t) * r * rad, sin(t) * r * rad], col, 1.4);
        }
      }
      this.end();
    }
    this.end();
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3 - time * 1.7;
      this.oval(0, 0, .62 * r, .62 * r, col, 1.8, a, a + 1.5);
      this.star(cos(a) * r * .62, sin(a) * r * .62, 6, col);
    }
    this.end();
  }

  drawEffects(floor) {
    const c = this.c;
    for (let f of this.effects) {
      const {
          x,
          y,
          col,
          age,
          life,
          kind
        } = f,
        t = age / life,
        fade = 1 - t;
      if (floor !== ['portal', 'ring', 'sigil', 'wave', 'fault'].includes(kind)) continue;
      c.save();
      if (kind === 'fault') {
        impactFloor(this,f,t);
      } else if (kind === 'soul' || kind === 'rune') {
        const soul = kind === 'soul';
        for (let i = 0; i < (soul ? 5 : 3); i++) {
          const a = i * 2.4 + t * 4, radius = soul ? 39 * fade : 54 * t;
          const px = x + (soul ? (CX-x)*t*t : 0) + cos(a)*radius;
          const py = y + (soul ? (CY-y)*t*t - 115*sin(t*PI) : 0) + sin(a)*radius*.65;
          this.glow(px, py, 23, col, .7*fade);
          this.star(px, py, (soul ? 8 : 5)*fade, WHITE, a);
        }
      } else if (kind === 'pillar') {
        this.alpha(fade * fade * (this.opts.low ? .35 : 1));
        const w = 12 + 40 * sin(t * PI);
        const beam = this.linear(x - w, 0, x + w, 0, col + '00', col + '77', '#fffde7', col + '88', col + '00');
        this.rect(x - w, -20, w * 2, y + 20, beam);
        this.line([x, -20, x, y], IVORY, 3 * fade);
        for (let j = 0; j < 14; j++) {
          const a = j * 2.4 + age * 3,
            h = y - (j * 37 + t * 432) % (y + 20);
          this.star(x + cos(a) * (w + 9), h, 7 * fade, '#fffada', t);
        }
        this.glow(x, y, 160, col, .85, .28);
      } else if (kind === 'flare') {
        flare(this, x, y, col, fade * fade, f.radius * (1 + t * .5));
      } else if (kind === 'hit') {
        this.alpha(fade);
        this.glow(x, y, 164 * ease(t * 3), col, .9);
        this.glow(x, y, 166, col, 1, .11);
        this.star(x, y, 88 * fade, WHITE, t * 1.1);
        this.star(x, y, 65 * fade, WHITE, -t * 2.4, 1.6);
        this.ring(x, y, 77 * ease(t), col, 4 * fade);
      } else if (kind === 'portal' || kind === 'ring' || kind === 'sigil') {
        this.alpha(fade);
        const r = (f.radius || 75) * ease(t * 1.5);
        this.glow(x, y, r * 1.6, col, .7, .55);
        if (kind === 'ring') this.oval(x, y, r, r * .55, col, 3 * fade);else this.seal(x, y, r, .5, age * 2, col, 0);
      } else if (kind === 'wave') {
        const rr = f.radius * (1 - (1 - t) ** 2);
        this.alpha(fade);
        this.group(x, y, 0, 1, .64);
        const g = c.createRadialGradient(0, 0, Math.max(.01, rr * .53), 0, 0, rr + .11);
        g.addColorStop(0, col + '00');
        g.addColorStop(.88, col + '32');
        g.addColorStop(.97, col + 'aa');
        g.addColorStop(1, col + '00');
        // Inside 53% the gradient is clear, so only the ring is filled: the widest effect on screen, a quarter fewer pixels.
        c.beginPath();
        c.arc(0, 0, rr, 0, TAU);
        c.arc(0, 0, rr * .53, 0, TAU, true);
        c.fillStyle = g;
        c.fill();
        this.ring(0, 0, rr * .971, WHITE, 4 * fade);
        for (let i = 0; i < 14; i++) {
          let a = i * TAU / 14 + t * 1.6;
          const r2 = rr * (.85 + .18 * sin(i * 17 + t));
          this.oval(0, 0, r2, r2, col, 4 * fade, a, a + .45);
          if (f.skill === 1) this.icon('frost', rr * cos(a), rr * sin(a), 45 * fade, WHITE);else if (f.skill === 4) this.star(rr * cos(a), rr * sin(a), 38 * fade, WHITE, a);else if (f.skill === 2) {
            const path = [];
            for (let j = 0; j <= 10; j++) {
              const b = a + j * .052,
                m = r2 * (1 - .13 * j / 10);
              path.push(cos(b) * m, sin(b) * m);
            }
            for (let j = 9; j >= 0; j--) {
              const b = a + j * .052,
                m = r2 * (1 - .13 * j / 10) - 16 * sin(j * PI / 10);
              path.push(cos(b) * m, sin(b) * m);
            }
            this.line(path, '#eaffefad', 0, true);
          } else this.line([cos(a) * rr * .71, sin(a) * rr * .71, cos(a + .12) * rr, sin(a + .12) * rr], col, 3 * fade);
        }
        this.end();
      } else if (kind === 'echo') {
        this.alpha(fade * .52);
        c.globalCompositeOperation = 'lighter';
        this.glow(x, y, f.size * (.5 + t * .6), col, 1);
      } else if (kind === 'score' || kind === 'streak') {
        this.alpha(clamp(fade * 2.4));
        const yy = y - ease(t) * 57;
        c.shadowColor = '#000919';
        c.shadowBlur = this.detail ? 5 : 0;
        this.text(f.num, x, yy, kind === 'score' ? 24 : 26, col, 'JostBold', 'center', 1);
      }
      this.end();
    }
    if (floor) {
      drawStains(this);
      return drawSpellsFloor(this);
    }
    drawAirborne(this);
    for (let f of this.strikes) lightning(this, f);
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const x = p.x,
        y = p.y - p.z,
        k = 1 - p.age / p.life,
        size = p.size * k;
      c.globalAlpha = k;
      if (p.type === 0) {
        this.star(x, y, size * 2.5, p.col, p.angle);
        this.glow(x, y, size * 6, p.col, .64);
      } else if (p.type === 1) {
        this.group(x, y, p.angle);
        this.diamond(0, 0, size * .6, size * 1.65, p.col);
        this.end();
      } else this.line([x, y, x - p.vx * .047, y - (p.vy - p.vz) * .047], p.col, Math.max(.45, size * .7));
    }
    this.end();
    drawSpellsAir(this);
  }

  ambient(t, level = -1) {
    const title = level < 0;
    const colors = title ? ['#ffcb75', '#ffce75', '#91feff'] : level === 0 ? ['#ffd887', '#59f8fc', '#96c6ff'] : level === 1 ? ['#ff7635', '#ffc36a', '#ef542f'] : ['#ffd371', '#d796ff', '#90acff'];
    const count = this.opts.low ? 22 : title ? 92 : [24,48,80][this.detail ?? 2];
    for (let i = 0; i < count; i++) {
      let [x, y, k, phase] = this.dust[i];
      const speed = (level === 1 ? 2 : 1) * (this.opts.low ? .2 : 1);
      const xx = x + sin(t * .55 + phase) * 20,
        yy = 940 - (y + t * speed * (7 + 25 * k)) % 990;
      const intensity = .55 + .45 * sin(phase + t * (1 + 1.5 * k));
      const a = intensity * (title ? xx < 680 ? .37 : .99 : .79);
      if (a < .04) continue;
      const col = colors[i % 3],
        s = .42 + k * k * 2.5;
      this.c.save();
      this.alpha(a);
      if (i % 4 === 0) this.star(xx, yy, s * 2.42, col, t * .23 + phase);else this.oval(xx, yy, s, s * (level === 1 ? 1.7 : 1), col);
      if (s > 1.25) this.glow(xx, yy, s * 6, col, .7);
      this.end();
    }
  }
}
