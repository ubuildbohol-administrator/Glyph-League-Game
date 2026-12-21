// The shareable result card: the arena's guardian looming behind the mage, the medals earned
// in the run with the best one as the headline, and the run's typing numbers along the bottom.
import { STAGES } from '../engine/catalog.js';
import { Painter, GOLD, IVORY, DIM } from './paint.js';
import { dailyNumber } from './records.js';
import { medals, TIERS } from './medals.js';
import { sky, guardian } from './animations/boss-scene.js';
import { wizard } from './animations/wizard.js';
import { castPose } from './animations/choreography.js';

const NAVY = '#06142a';

// A medal: a two-square star plate in the tier's metal, a dark core ring and the medal's glyph.
function emblem(p, x, y, r, tier, icon) {
  const metal = TIERS[tier] || TIERS[1], c = p.c;
  p.glow(x, y, r * 2.4, metal, tier === 3 ? .55 : .35);
  for (const turn of [0, Math.PI / 4]) {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.fillStyle = p.linear(-r, -r, r, r, metal, '#5a3d1d', metal);
    c.fillRect(-r * .86, -r * .86, r * 1.72, r * 1.72);
    c.restore();
  }
  c.beginPath();
  c.arc(x, y, r * .78, 0, Math.PI * 2);
  c.fillStyle = p.linear(x, y - r, x, y + r, '#17345a', NAVY);
  c.fill();
  c.lineWidth = r * .1;
  c.strokeStyle = metal;
  c.stroke();
  p.icon(icon, x, y, r * .72, metal, Math.max(1.6, r * .05));
}

// screen: the in-game death summary, which keeps the bottom right free for its buttons.
export function lossCard(game, name = '', { screen = false, note = '' } = {}) {
  const r = game.run, stage = STAGES[r.level];
  const { stats, earned, headline } = medals(r);
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 900;
  const p = new Painter(canvas.getContext('2d'), game.images, { low: false });
  p.detail = 2;
  p.run = r;
  const c = p.c, boss = game.lastBoss;
  const col = boss?.signature?.color || stage.tint || '#7fdcff';

  // Backdrop and the guardian, posed as in its entrance scene.
  sky(p, stage, .55, col);
  if (boss) {
    const s = { boss: { ...boss, jump: null, poseCache: null, baked: null, fx3d: null, fxFrozenAt: null, fxp: 0, fxFlash: 0 }, outcome: 'enter', level: r.level, age: 1.2 };
    p.fade(.92, () => guardian(p, s, .5, 1340, 700, 640, .55, 0, -.25));
  }
  p.rect(0, 0, 1600, 900, p.linear(0, 0, 0, 900, '#02061000', '#02061000', '#020610cc'));

  // The mage, front and centre, staff raised mid-cast.
  p.glow(1040, 640, 330, col, .35);
  p.oval(1040, 748, 190, 30, '#000000b0');
  const { skin, staff, familiar } = game.book;
  const [sx, sy] = wizard(p, .42, col, { look: { skin, staff, familiar }, id: 4 }, {
    x: 1040, y: 904, w: 330, pitch: -.04, yaw: .42, focal: 4.6, pose: castPose(4, .5), flash: 0
  });
  p.glow(sx, sy, 120, col, .8);
  p.glow(sx, sy, 40, IVORY, .9);

  // Left panel with a slanted gold edge and a spotlight on the headline medal.
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(820, 0);
  c.lineTo(700, 780);
  c.lineTo(0, 780);
  c.closePath();
  c.fillStyle = p.linear(0, 0, 820, 0, '#050f22f5', '#0a1d3aee', '#0b2244d0');
  c.fill();
  p.line([820, 0, 700, 780], GOLD + 'aa', 3);
  c.save();
  c.clip();
  c.beginPath();
  c.moveTo(300, 0);
  c.lineTo(520, 0);
  c.lineTo(640, 420);
  c.lineTo(180, 420);
  c.closePath();
  c.fillStyle = p.linear(0, 0, 0, 420, '#9fd8ff55', '#9fd8ff00');
  c.fill();
  c.restore();

  emblem(p, 410, 168, 92, headline.tier, headline.icon);
  p.text(headline.title, 410, 330, headline.title.length > 16 ? 58 : 68, IVORY, 'Crown');
  p.text(headline.line, 410, 378, 25, '#ffd9a0', 'Jost');

  const rest = earned.slice(1, 7);
  if (!rest.length) p.text(earned.length ? 'One medal earned. Type faster for more.' : 'Fell guardians and keep your streak alive to earn medals.', 410, 520, 21, DIM);
  rest.forEach((m, i) => {
    const row = Math.floor(i / 3), inRow = Math.min(3, rest.length - row * 3);
    const x = 410 + (i % 3 - (inRow - 1) / 2) * 220, y = 470 + row * 150;
    emblem(p, x, y, 42, m.tier, m.icon);
    p.caps(m.name, x, y + 72, 15, IVORY, 2);
  });

  // Outcome and branding, top right, on a shade so the guardian never swallows it.
  p.rect(820, 0, 780, 230, p.linear(0, 0, 0, 230, '#020610e0', '#02061000'));
  const outcome = r.state === 'won' ? 'Victory' : r.state === 'lost' ? 'Defeated' : 'Arena cleared';
  p.text('GLYPH', 1530, 84, 46, GOLD, 'Crown', 'right');
  p.caps(outcome + '  ·  Level ' + stage.numeral + '  ·  ' + stage.name, 1530, 128, 17, r.state === 'lost' ? '#ffb39c' : '#a8f5da', 3, 'right');
  if (r.state === 'lost' && r.killer) p.caps('Slain by ' + r.killer, 1530, 160, 15, DIM, 3, 'right');
  if (note) p.text(note, 1530, 200, 22, '#ffc1ab', 'JostBold', 'right');

  // Bottom stats bar.
  p.rect(0, 780, 1600, 120, p.linear(0, 780, 0, 900, '#050c1cf0', '#02060ffa'));
  p.line([0, 780, 1600, 780], GOLD + '88', 2);
  p.text(String(stats.wpm), 70, 840, 92, '#bfe7ff', 'Crown', 'left');
  const wide = p.width(String(stats.wpm), 92, 'Crown');
  p.caps('WPM', 84 + wide, 856, 22, GOLD, 4, 'left');
  p.line([210 + wide, 806, 210 + wide, 876], '#ffffff33', 2);
  const cells = [['tick', stats.accuracy + '%'], ['nova', String(stats.kills)], ['chain', String(stats.chain)], ['gem', r.score.toLocaleString('en-US')]];
  let x = 250 + wide;
  for (const [icon, value] of cells) {
    p.icon(icon, x + 16, 842, 26, GOLD, 2);
    p.text(value, x + 44, 858, 40, IVORY, 'JostBold', 'left');
    x += 92 + p.width(value, 40, 'JostBold');
  }
  const daily = game.ranked && game.ticket?.day ? 'Daily #' + dailyNumber(game.ticket.day) + '  ·  ' : '';
  if (!screen) p.caps(daily + (name ? name + '  ·  ' : '') + (globalThis.location?.host || 'Glyph'), 1530, 850, 17, GOLD, 3, 'right');
  return canvas;
}

export const cardBlob = canvas => new Promise(done => canvas.toBlob(done, 'image/jpeg', .92));
