const key = 'glyph.journal.v1';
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
