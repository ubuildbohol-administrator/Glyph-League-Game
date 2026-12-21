import { sin, cos, clamp, smooth, ease, TAU } from '../engine/math.js';
import { STAGES, relicsFor } from '../engine/catalog.js';
import { DIM, GOLD, MINT, IVORY, WHITE } from './paint.js';
import { Interface, numeral } from './interface.js';
import { scoreLine } from '../engine/match.js';
import { lossCard } from './card.js';

// What the player nearly managed, to pull them into one more try.
export function nearMiss(r) {
  const boss = r.units.find(u => u.guardian && u.live);
  if (boss && boss.hp <= 4) return 'So close! ' + boss.name + ' had only ' + boss.hp + (boss.hp === 1 ? ' hit' : ' hits') + ' left.';
  const t = r.timer();
  if (!t.up && r.reason !== 'guardian' && t.seconds <= 30) return 'Only ' + Math.ceil(t.seconds) + ' seconds from clearing the arena.';
  return '';
}
export class Screens extends Interface {
  drawTitle() {
    const c = this.c,
      t = this.time,
      xx = 389;
    const offset = this.opts.low ? 0 : sin(t * .22) * 3.6;
    this.group(800 + offset, 450 + offset * .4, 0, 1.012);
    c.translate(-800, -450);
    c.drawImage(this.images.title, 0, 0, 1600, 900);
    this.glow(1367, 446, 104, MINT, .51 + .19 * sin(t * 2.9));
    this.glow(1326, 228, 122, '#ffb635', .32 + .19 * sin(t * 3.3));
    this.star(1326, 228, 19 + sin(t * 3.3) * 6, '#fffdd4', .09, 1.24);
    this.star(1367, 446, 17 + 6 * sin(t * 3.1), WHITE, .32 * t);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.39 + t * (i % 2 ? .41 : -.67),
        r = 38 + i * 2.2;
      let x = 1367 + cos(a) * r,
        y = 446 + sin(a) * r * .43 - (x - 1367) * .41;
      this.star(x, y, 3.8 + 1.7 * sin(t * 2 + i), IVORY, t * .5);
      this.glow(x, y, 10, MINT, .67);
    }
    this.end();
    this.rect(0, 0, 960, 900, this.linear(0, 470, 938, 470, '#04091a57', '#0311224d', '#03112240', '#03112200'));
    this.vfade(727, 173, '#040c1900', '#020919aa');
    this.ambient(t, -1);
    for (let k = 0; k < 7; k++) {
      const a = t * .14 + k * TAU / 7;
      this.star(1325 + cos(a) * 259, 158 + sin(a) * 216, 4 + sin(t + k) * 3, IVORY, a);
    }
  }

  drawIntro() {
    const i = this.run.level,
      lv = STAGES[i],
      p = this.since / this.introTime;
    const k = this.opts.low ? 1 : smooth(p / .36),
      zoom = this.opts.low ? 1 : 1.22 - .22 * ease(p);
    this.drawStage(zoom);
    if (!this.opts.low) {
      const rad = Math.max(1, 1000 * ease(p * 1.66));
      this.c.save();
      this.c.beginPath();
      this.c.rect(0, 0, 1600, 900);
      this.c.arc(800, 450, rad, 0, TAU, true);
      this.c.fillStyle = '#030a16';
      this.c.fill('evenodd');
      this.end();
      this.fade(1 - p, () => {
        this.seal(800, 450, rad, 1, -p * 1.3, lv.tint);
        for (let j = 0; j < 40; j++) {
          let a = j * TAU / 40 + sin(j * 17) * .038;
          const x = 800 + cos(a) * rad,
            y = 450 + sin(a) * rad;
          this.line([x, y, 800 + cos(a) * rad * (1.2 + .19 * sin(j * 7)), 450 + sin(a) * rad * (1.2 + .19 * sin(j * 7))], lv.tint + '88', j % 5 === 0 ? 3 : 1.5);
          this.star(x, y, 9 + sin(j * 17) * 5, WHITE, a);
        }
      });
    }
    this.fade(Math.min(k, clamp((1 - p) * 5)), () => {
      this.rect(0, 0, 1600, 900, '#02071b95');
      this.vfade(178, 506, '#030c1900', '#071223f8', '#030c1900');
      this.caps('Level ' + lv.numeral, 800, 283, 22, lv.tint, 7);
      this.rule(800, 327, 352, GOLD);
      this.text(lv.name, 800, 411, 97, IVORY, 'Crown');
      this.text(lv.line, 800, 512, 28, WHITE);
      this.caps(this.run.timer().up ? 'Timed boss duel' : this.run.duration + ' seconds', 800, 586, 18, GOLD, 4);
      this.caps(this.ranked ? 'Ranked · Timer starts after the gate opens' : this.duel || this.race ? 'Enter to skip' : 'Enter to skip  ·  Pace adapts to your typing', 800, 844, 14, DIM, 3);
    });
  }

  drawPause() {
    this.drawStage();
    this.rect(0, 0, 1600, 900, '#010817b0');
    this.panelFrame(497, 103, 606, 691);
    this.caps('Level ' + STAGES[this.run.level].numeral + '   ·   ' + STAGES[this.run.level].name, 800, 174, 17, GOLD, 3);
    this.text('Paused', 800, 237, 72, IVORY, 'Crown');
    if (this.demoted) this.text('This run continues as practice.', 800, 288, 20, GOLD);
    this.rule(800, 313, 390);
    this.action('resume', 'Resume', 800, 395, 355, 'play', true, 'Esc');
    this.link('book', 'Spellbook', 800, 501, 'book', 24);
    this.link('options', 'Settings', 800, 572, 'settings', 24);
    this.link('retry', 'Retry level', 800, 643, 'retry', 24);
    this.link('home', 'Title screen', 800, 714, 'left', 22);
  }

  // Death summary: the medal card itself, with retry and share over its bottom bar.
  drawDefeat(r) {
    if (this.defeatCard?.run !== r || this.defeatCard.score !== r.score) this.defeatCard = { run: r, score: r.score, canvas: lossCard(this, '', { screen: true, note: nearMiss(r) }) };
    this.drawStage();
    this.fade(this.opts.low ? 1 : ease(this.since * 3), () => {
      this.c.drawImage(this.defeatCard.canvas, 0, 0, 1600, 900);
      this.link('home', 'Home', 92, 42, 'left', 18);
      this.link('board', 'Leaderboard', 262, 42, 'trophy', 18);
      if (this.ranked) this.text(this.submissionMessage, 1300, 752, 18, GOLD, 'JostBold');
      this.action('share-result', 'Share', 1160, 840, 200, 'share', false, 'S');
      this.action(this.ranked ? 'ranked' : 'retry', this.ranked ? this.upload === 'error' ? 'Retry save' : this.upload === 'waiting' ? 'Saving' : 'New run' : 'Retry', 1420, 840, 260, 'retry', true, 'R');
    });
  }

  drawResults() {
    if (this.run.state === 'lost') return this.drawDefeat(this.run);
    const r = this.run,
      stage = STAGES[r.level],
      lost = r.state === 'lost',
      win = r.state === 'won',
      clear = r.state === 'clear',
      stats = r.stats(clear);
    this.drawStage();
    this.rect(0, 0, 1600, 900, '#030819c0');
    this.fade(this.opts.low ? 1 : ease(this.since * 3), () => {
      this.panelFrame(226, 49, 1148, 802);
      this.caps(clear ? 'Level ' + stage.numeral + '   ·   ' + stage.name : lost ? 'Level ' + stage.numeral + '   ·   ' + stage.name : 'Final arena cleared', 800, 117, 17, GOLD, 3.6);
      this.text(clear ? 'Arena Cleared' : lost ? r.reason === 'guardian' ? 'Guardian Survived' : 'Your Watch Ends' : 'Eclipse Shattered', 800, 195, 77, lost ? '#ffc1ab' : IVORY, 'Crown');
      this.rule(800, 254, 629);
      if (this.race) {
        const best = this.ghost?.score;
        this.text(!r.keys ? 'Type to set a time' : !best || r.score > best ? 'New personal best' : 'Ghost · ' + best + ' pts', 800, 240, 17, GOLD);
      }
      this.link('board', 'Leaderboard', 1199, 113, 'trophy', 19);
      this.link('share-result', 'Share', 1199, 158, 'share', 19);
      this.link('home', 'Home', 338, 113, 'left', 19);
      const lines = [['Score', numeral(stats.score)], ['Defeated', stats.kills], r.bossTime && !lost ? ['Boss time', Math.floor(r.bossTime / 60) + ':' + String(Math.floor(r.bossTime % 60)).padStart(2, '0')] : ['Words', stats.words], ['WPM', scoreLine(r, clear).wpm], ['Accuracy', stats.accuracy == null ? '—' : stats.accuracy + '%']];
      for (let i = 0; i < lines.length; i++) {
        const x = 800 + (i - 2) * 195;
        this.text(lines[i][1], x, 318, 37, WHITE, 'JostBold');
        this.caps(lines[i][0], x, 363, 15, DIM, 2);
        if (i !== 4) this.line([x + 97, 303, x + 97, 367], '#87795e70');
      }
      if (clear) {
        this.text(r.expedition && r.boss ? 'Choose a permanent upgrade for this run' : r.level < 2 ? 'Choose a relic for the rest of your run' : 'Choose a boon for the next arena', 800, 427, 26, GOLD, 'JostBold');
        for (let [i, item] of (r.offers?.() ?? relicsFor(r.level)).entries()) {
          const x = 800 + (i - 1) * 342,
            y = 560;
          const hot = this.area('relic' + i, x - 159, y - 92, 318, 184);
          const picked = this.selected === i;
          this.box(x - 159, y - 92, 318, 184, this.linear(0, y - 92, 0, y + 92, picked ? item.color + '2e' : '#122638', '#091427'), hot || picked ? item.color : '#5d6d7b', 12, picked ? 2.5 : 1.1);
          if (picked) this.glow(x, y - 52, 74, item.color, .24);
          this.icon(item.icon, x, y - 54, 38, item.color);
          if (picked) this.icon('tick', x + 124, y - 63, 22, item.color);
          this.text(item.title, x, y - 10, 26, item.color, 'JostBold');
          let row = '',
            lines = [];
          for (const part of item.desc.split(' ')) {
            if (this.width(row + ' ' + part, 19.5) > 278) {
              lines.push(row);
              row = part;
            } else row += (row ? ' ' : '') + part;
          }
          lines.push(row);
          lines.forEach((line, j) => this.text(line, x, y + 27 + 25 * j, 19.5, IVORY));
        }
        this.text(this.ranked ? this.submissionMessage : this.race ? 'Race complete · Continue in Expedition or return home' : '+2 health between arenas   ·   Next up, ' + STAGES[r.level + 1].name, 800, 691, 20, DIM);
        this.action('next', this.upload === 'error' ? 'Retry save' : this.upload === 'waiting' ? 'Saving' : 'Continue', 800, 774, 358, 'play', true, 'Enter');
      } else {
        const miss = lost && nearMiss(r);
        if (miss) this.text(miss, 800, 414, 25, '#ffc1ab', 'JostBold');
        this.glow(800, 504, 160, lost ? '#ff7665' : GOLD, .25);
        this.sprite(lost ? 11 : 10, 800, 507, 147);
        this.text(this.ranked ? 'Best streak   ' + r.bestChain + '     ·     ' + this.submissionMessage : (r.endless ? 'Endless · Round ' + r.round : this.race?.period || 'Practice') + '   ·   Best streak   ' + r.bestChain, 800, 637, 22, GOLD);
        this.action(this.ranked ? 'ranked' : lost ? 'retry' : 'start', this.ranked ? this.upload === 'error' ? 'Retry save' : this.upload === 'waiting' ? 'Saving' : 'New run' : lost ? 'Retry level' : 'Play again', 800, 717, 365, 'retry', true, 'R');
        this.link('board', 'Leaderboard', 800, 800, 'trophy', 20);
      }
    });
  }
}
