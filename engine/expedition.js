import { Run } from './simulation.js';
import { WAVES, relicsFor } from './catalog.js';
import { rng } from './math.js';

export const schools = [
  ['Fire', '#ff9754', 'Burn nearby enemies after every third clean hit.'],
  ['Ice', '#94ecff', 'Freeze the arena for a second every fourth clean hit.'],
  ['Lightning', '#c1adff', 'Arc to a second target every third clean hit.'],
  ['Shadow', '#dc92ff', 'Execute wounded enemies with a clean hit at 35% health.'],
  ['Light', '#ffe090', 'Restore a heart every five perfect words.'],
  ['Arcane', '#62ffc7', 'Clean hits shorten spell cooldowns by two seconds.']
];
const upgrades = [
  {title:'Emberheart', icon:'heart', color:'#ffac82', desc:'Heal 1 after every 8 clean attacks.'},
  {title:'Quickening', icon:'clock', color:'#81eaff', desc:'Reduce spell cooldowns by 15%.'},
  {title:'Spellweaver', icon:'gem', color:'#ddaaff', desc:'Every 6th clean attack deals an extra hit.'}
];

const roles = ['Summoner', 'Assassin', 'Shielder', 'Healer', 'Mimic'];

// These rules are only constructed by the practice menu. Ranked replay uses Run.
export class Expedition extends Run {
  constructor(mode, seed, notify, level, school, endless = false) {
    super(mode, seed, notify, level);
    this.expedition = true;
    this.school = school;
    this.endless = endless;
    this.duration = 60;
    this.round = 1;
    this.upgrades = [0,0,0];
    this.seed = seed;
  }

  start(level) {
    super.start(level);
    this.grace = true;
    this.elite = false;
    this.reward = false;
    this.special = 0;
    this.cleanHits = 0;
    this.windups = 0;
  }

  offers() {
    return WAVES[this.level].colossus ? upgrades : relicsFor(this.level);
  }

  advance(choice) {
    if (!WAVES[this.level].colossus) return super.advance(choice);
    if (this.state !== 'clear' || !upgrades[choice]) return;
    this.upgrades[choice]++;
    this.hp = Math.min(this.maxHP, this.hp+2);
    this.start(this.level+1);
    this.notify('notice', upgrades[choice].title + ' · Rank ' + this.upgrades[choice]);
  }

  cd(i) {
    return super.cd(i) * .85 ** this.upgrades[1];
  }

  retry() {
    if (this.endless) {
      this.pendingRound = false;
      Object.assign(this, new Expedition(this.mode, this.seed, this.notify, 0, this.school, true));
    } else super.retry();
  }

  miss() {
    const saved = this.grace && this.streak >= 5 ? this.streak : 0;
    super.miss();
    if (saved) {
      this.streak = saved;
      this.grace = false;
      this.notify('notice', 'Streak protected');
    }
  }

  spawnWave(type) {
    const early = this.elapsed < 10;
    const u = this.spawn(early ? 'basic' : type);
    if (!early && u && this.poolIndex % 3 === 0) this.assignRole(u, roles[this.special++ % roles.length]);
  }

  assignRole(u, role) {
    u.role = role;
    u.trigger = role === 'Mimic' ? 4 : 2.8;
    if (role === 'Mimic') u.value = 550;
  }

  windup(boss) {
    super.windup(boss);
    if (!boss.awakened) return;
    // Each region strengthens a different signature attack.
    const signature = ['volley', 'tide', 'meteor'][Math.floor(this.level/3)];
    if (++this.windups % 2 === 0 && !this.units.some(v => v.live && !v.guardian)) {
      this.spawn('shard', this.windups % 4 ? .3 : 2.8, .8);
    }
    if (boss.attack === signature) {
      boss.damage += .5;
      boss.chargeTime *= 1.08;
      this.notify('notice', 'Empowered ' + signature + ' · ' + boss.word);
    }
    if (boss.finalPhase && boss.hp === 1) this.notify('notice', 'Finisher · ' + boss.word);
  }

  attack(u, clean) {
    const school = schools[this.school][0];
    if (clean) this.cleanHits++;
    const execute = clean && school === 'Shadow' && u.hp <= .35*u.max;
    const bonus = clean && this.cleanHits % 6 === 0 ? this.upgrades[2] : 0;
    this.hit(u, execute ? u.hp : this.sunbreak(u) + bonus);
    if (clean && this.upgrades[0] && this.cleanHits % 8 === 0 && this.hp < this.maxHP) {
      this.hp = Math.min(this.maxHP,this.hp+this.upgrades[0]);
      this.notify('notice', 'Emberheart · Healing');
    }
    if (!clean || this.state !== 'active') return;
    const frequency = this.has('Stormglass') ? 2 : 3;
    if (school === 'Fire' && this.cleanHits % frequency === 0) {
      for (const v of this.nearest()) if (v !== u && Math.hypot(v.x-u.x,v.y-u.y) < 330) v.burn = .65;
    }
    if (school === 'Lightning' && this.cleanHits % frequency === 0) {
      const b = this.nearest().find(v => v !== u);
      if (b) {
        this.notify('bolt', {a:u, b, color:schools[this.school][1]});
        this.hit(b);
      }
    }
    if (school === 'Ice' && this.cleanHits % 4 === 0) this.ice = Math.max(this.ice, this.has('Hourglass') ? 1.5 : 1);
    if (school === 'Light' && this.streak && this.streak % 5 === 0 && this.hp < this.maxHP) {
      this.hp = Math.min(this.maxHP, this.hp+1);
      this.notify('heal');
    }
    if (school === 'Arcane') this.timers = this.timers.map(t => Math.max(0,t-2));
  }

  hit(u, amount = 1, nova = false) {
    if (nova) return super.hit(u, amount, true);
    if (!u.live) return;
    const guard = this.units.find(v => v.live && v.role === 'Shielder' && !v.spent &&
      v !== u && Math.hypot(v.x-u.x,v.y-u.y) < 310);
    if (guard && !u.guardian) {
      guard.spent = true;
      guard.role = '';
      this.notify('notice', 'Shield broken');
      return;
    }
    super.hit(u, amount);
  }

  update(dt) {
    if (this.pendingRound) {
      this.pendingRound = false;
      this.nextRound();
    }
    if (this.state !== 'active') return;
    if (!WAVES[this.level].colossus) {
      if (!this.elite && this.elapsed >= 25) {
        const elite = this.spawn('tank');
        if (elite) {
          this.elite = true;
          this.assignRole(elite, 'Summoner');
          this.notify('notice', 'Elite summoner');
        }
      }
      if (!this.reward && this.elapsed >= 35) {
        const chest = this.spawn('basic');
        if (chest) {
          this.reward = true;
          this.assignRole(chest, 'Mimic');
          this.notify('notice', 'Bonus · Catch the mimic');
        }
      }
      for (const u of this.units) {
        if (!u.live) continue;
        if (u.burn > 0 && (u.burn -= dt) <= 0) this.hit(u);
        if (!u.live || !u.role || this.ice > 0) continue;
        u.trigger -= dt;
        u.dashing = u.role === 'Assassin' && u.trigger < .62;
        if (u.trigger > 0) continue;
        u.trigger = 3.6;
        if (u.role === 'Summoner' && this.elapsed < 55) this.spawn('shard', u.a+.32, .86);
        if (u.role === 'Healer') {
          const ally = this.units.find(v => v.live && v.hp < v.max);
          if (ally) ally.hp++;
        }
        if (u.role === 'Mimic') {
          u.live = false;
          if (this.lock === u) this.clear();
        }
      }
    }
    super.update(dt);
  }

  finish(state) {
    if (state !== 'lost' && this.boss) {
      for (const v of this.units) if (v.live) v.live = false;
    }
    if (!this.endless || state === 'lost') return super.finish(state);
    this.clear();
    this.pendingRound = true;
  }

  nextRound() {
    this.round++;
    this.hp = Math.min(this.maxHP, this.hp+2);
    this.diff = {...this.diff, pace: this.diff.pace*.95, travel: this.diff.travel*.97};
    this.recent = [];
    const next = (this.level+1) % WAVES.length;
    this.random = rng(this.seed + this.round);
    this.start(next);
    this.notify('notice', 'Endless · Round ' + this.round);
  }
}
