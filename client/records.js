import { STAGES } from '../engine/catalog.js';

const key = 'glyph.journal.v1';
// Daily challenges are numbered from launch day, so #1 is the first daily seed.
const LAUNCH = Date.UTC(2026, 11, 1);
export const dailyNumber = day => Math.floor((Date.parse(day) - LAUNCH) / 86400000) + 1;
export const untilReset = (now = Date.now()) => 86400000 - now % 86400000;

// Consecutive UTC days with a ranked run.
export function markStreak(book, day) {
  const last = book.streak?.day;
  if (last === day) return;
  const before = new Date(Date.parse(day) - 86400000).toISOString().slice(0, 10);
  book.streak = {day, count: last === before ? book.streak.count + 1 : 1};
}

// A spoiler-free result to paste anywhere: how far you got, one square per arena.
export function shareText(game, origin = globalThis.location?.origin || '') {
  const r = game.run, s = r.stats(), streak = game.book.streak;
  const cells = STAGES.map((_, i) => i < r.level || (i === r.level && r.state !== 'lost') ? '🟩' : i === r.level ? '🟥' : '⬛').join('');
  const head = game.ranked && game.ticket?.day
    ? 'Glyph Daily #' + dailyNumber(game.ticket.day) + (streak?.day === game.ticket.day && streak.count > 1 ? ' · 🔥' + streak.count : '')
    : 'Glyph · ' + (game.race?.period || 'Practice');
  const line = 'Level ' + STAGES[r.level].numeral + ' · ' + r.score.toLocaleString('en-US') + ' pts · ' + s.wpm + ' WPM' + (s.accuracy == null ? '' : ' · ' + s.accuracy + '%');
  return [head, line, cells, origin].filter(Boolean).join('\n');
}
export const skinHues = [0,210,100,40,245];
export const styles = [
  ['Jade', '#79ffe1', 0], ['Amber', '#ffc35d', 0],
  ['Orchid', '#df99ff', 5], ['Aurora', '#8bccff', 15], ['Solar', '#fff29a', 30]
];

export function journal() {
  const empty = {best:0, chain:0, arenas:[], history:[], races:{}, skin:0, staff:0, familiar:0, spell:0};
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && Array.isArray(saved.history) && Array.isArray(saved.arenas)) {
      Object.assign(empty, saved);
      for (const part of ['skin','staff','familiar','spell']) {
        if (!Number.isInteger(empty[part]) || !styles[empty[part]]) empty[part] = 0;
      }
    }
  } catch {}
  return empty;
}

export function saveJournal(book) {
  try { localStorage.setItem(key, JSON.stringify(book)); } catch {}
}

export function challenge(period, now = Date.now()) {
  const day = Math.floor(now/86400000);
  const weekly = period === 'Weekly';
  const index = weekly ? Math.floor((day+3)/7) : day;
  const seed = Math.imul(index, weekly ? 7919 : 1543) >>> 0;
  return {period, seed, level:weekly ? 2 : index%2, school:index%6, id:period+'-'+index};
}

export function record(game) {
  const r = game.run, book = game.book;
  const score = r.endless ? r.score : r.stats(true).score;
  const mode = game.race?.period || (game.duel ? 'Duel' : game.ranked ? 'Ranked' :
    r.endless ? 'Endless '+r.round : r.expedition ? 'Expedition' : 'Practice');
  if (!r.keys) return;
  if (game.ranked && game.ticket?.day) markStreak(book, game.ticket.day);
  book.best = Math.max(book.best, score);
  book.chain = Math.max(book.chain, r.bestChain);
  if (r.state !== 'lost' && !book.arenas.includes(r.level)) book.arenas.push(r.level);
  book.history.unshift({mode, level:r.level, score, date:new Date().toISOString().slice(0,10), result:r.state});
  book.history.length = Math.min(book.history.length, 20);
  if (game.race) {
    const {period,id} = game.race;
    if (book.races[period]?.id !== id || score > book.races[period].score)
      book.races[period] = {id, score, splits:game.splits};
  }
  saveJournal(book);
}
