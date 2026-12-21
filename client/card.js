// The shareable loss card: the arena as it looked when the mage fell, the defeated wizard,
// the foe that landed the last blow, and the run's typing numbers.
import { STAGES } from '../engine/catalog.js';
import { Painter, GOLD, IVORY, DIM } from './paint.js';
import { nearMiss } from './screens.js';
import { dailyNumber } from './records.js';

// A small copy of the last arena frame, taken when the run is lost (before the outro fades it).
export function snapshot(canvas) {
  if (!canvas?.width || typeof document === 'undefined') return null;
  const shot = document.createElement('canvas');
  shot.width = 960;
  shot.height = 540;
  shot.getContext('2d').drawImage(canvas, 0, 0, shot.width, shot.height);
  return shot;
}

export function lossCard(game, name = '') {
  const r = game.run, s = r.stats(), stage = STAGES[r.level];
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 900;
  const p = new Painter(canvas.getContext('2d'), game.images, { low: false });
  const c = p.c;

  const back = game.lastFrame || game.images[stage.key];
  if (back) {
    c.filter = 'saturate(1.15)';
    c.drawImage(back, 0, 0, 1600, 900);
    c.filter = 'none';
  } else p.rect(0, 0, 1600, 900, '#071220');
  // Dark behind the numbers, clear on the right where the foe stands.
  p.rect(0, 0, 1600, 900, p.linear(0, 0, 1600, 0, '#040a16f0', '#050d1cc8', '#050d1c30', '#050d1c00'));
  p.rect(0, 640, 1600, 260, p.linear(0, 640, 0, 900, '#050d1c00', '#040a16f0'));

  // The fallen mage kneels at the bottom, below the foe, lit by its fire.
  p.glow(1100, 700, 260, '#ff5a3c', .4);
  p.sprite(11, 1100, 690, 330);

  const foe = r.killer || r.units.find(u => u.guardian && u.live)?.name;
  const title = r.reason === 'time' ? 'Out of time' : foe ? 'Slain by ' + foe : 'The watch ends';
  p.caps('Glyph   ·   Level ' + stage.numeral + '   ·   ' + stage.name, 96, 118, 20, GOLD, 4, 'left');
  p.text(title, 92, 222, title.length > 22 ? 70 : 88, IVORY, 'Crown', 'left');
  const miss = nearMiss(r);
  if (miss) p.text(miss, 96, 292, 30, '#ffc1ab', 'JostBold', 'left');

  p.text(String(s.wpm), 92, 520, 230, '#fff2c9', 'Crown', 'left');
  const wide = p.width(String(s.wpm), 230, 'Crown');
  p.caps('Words', 120 + wide, 450, 26, GOLD, 5, 'left');
  p.caps('per minute', 120 + wide, 490, 26, GOLD, 5, 'left');

  const cells = [
    ['Accuracy', s.accuracy == null ? '—' : s.accuracy + '%'],
    ['Score', r.score.toLocaleString('en-US')],
    ['Defeated', String(r.kills)],
    ['Best streak', String(r.bestChain)]
  ];
  cells.forEach(([label, value], i) => {
    const x = 96 + i * 230;
    p.text(value, x, 650, 54, IVORY, 'JostBold', 'left');
    p.caps(label, x, 700, 17, DIM, 3, 'left');
  });

  const daily = game.ranked && game.ticket?.day ? 'Daily #' + dailyNumber(game.ticket.day) + '   ·   ' : '';
  p.caps(daily + (name ? name + '   ·   ' : '') + (globalThis.location?.host || 'Glyph'), 96, 836, 20, GOLD, 4, 'left');
  return canvas;
}

export const cardBlob = canvas => new Promise(done => canvas.toBlob(done, 'image/jpeg', .9));
