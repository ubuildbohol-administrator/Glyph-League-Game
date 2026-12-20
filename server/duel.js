// Friend duels: two players race the same seeded arena side by side.
// Each side streams its keystrokes; the other browser replays them on the shared deterministic
// engine, so the opponent's arena is redrawn exactly without sending any game state.
// Duels are unranked, so they need no account and the server does not re-verify the inputs.
import { ACCEPTED, LIMIT } from '../engine/match.js';
import { STAGES } from '../engine/catalog.js';
import { Rejected, requireThat } from './verify.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const COUNTDOWN = 4000;
const code = () => Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
const label = (value, fallback) => {
  const name = typeof value === 'string' ? value.trim().normalize('NFKC').replace(/\s+/g, ' ').slice(0, 18) : '';
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]*$/u.test(name) ? name : fallback;
};

async function room(db, data) {
  requireThat(typeof data.code === 'string' && /^[A-Z2-9]{5}$/.test(data.code), 'Enter the 5-character room code.');
  const row = await db.prepare('SELECT * FROM duels WHERE code=?').bind(data.code).first();
  requireThat(row, 'That room does not exist or has closed.', 404);
  return row;
}

function seatOf(row, secret) {
  if (typeof secret === 'string' && secret === row.a) return 'a';
  if (typeof secret === 'string' && secret === row.b) return 'b';
  throw new Rejected('You are not in this room.', 403);
}

// Keystrokes arrive as [tick, key] pairs and are stored as "tick,key;" text so appends stay atomic.
function encode(events, after) {
  requireThat(Array.isArray(events) && events.length <= 400, 'Too many inputs.');
  let last = after,
    text = '';
  for (const item of events) {
    requireThat(Array.isArray(item) && item.length === 2, 'Invalid input.');
    const [tick, key] = item;
    requireThat(Number.isSafeInteger(tick) && tick >= last && tick < LIMIT && typeof key === 'string' && ACCEPTED.test(key), 'Invalid input.');
    last = tick;
    text += tick + ',' + key + ';';
  }
  return text;
}

function view(row, seat, now, seen) {
  const foe = seat === 'a' ? 'b' : 'a',
    events = row[foe + '_events'] || '';
  return {
    code: row.code,
    seat,
    round: row.round,
    stage: row.stage,
    seed: row.seed,
    start: row.start_at,
    now,
    me: { name: row[seat + '_name'], ready: !!row[seat + '_ready'] },
    foe: {
      name: row[foe + '_name'],
      joined: !!row[foe],
      ready: !!row[foe + '_ready'],
      present: now - (row[foe + '_seen'] || 0) < 12000,
      tick: row[foe + '_tick'],
      done: !!row[foe + '_done'],
      score: row[foe + '_score'],
      // Only the part of the opponent's input this browser has not seen yet.
      events: events.slice(seen),
      length: events.length
    }
  };
}

export async function duel(op, data, db, profile, now) {
  if (op === 'duel-open') {
    const stage = data.stage;
    requireThat(Number.isInteger(stage) && stage >= 0 && stage < STAGES.length, 'Pick a stage.');
    await db.prepare('DELETE FROM duels WHERE updated<?').bind(now - 7200000).run();
    const secret = crypto.randomUUID();
    for (let attempt = 0; attempt < 5; attempt++) {
      const id = code();
      const made = await db.prepare(`INSERT INTO duels(code,stage,seed,round,a,a_name,a_seen,a_events,b_events,updated)
        SELECT ?,?,?,0,?,?,?,'','',? WHERE NOT EXISTS(SELECT 1 FROM duels WHERE code=?)`)
        .bind(id, stage, Math.floor(Math.random() * 4294967296), secret, label(profile?.name || data.name, 'Host'), now, now, id).run();
      if (made.meta.changes === 1) return { secret, ...view(await room(db, { code: id }), 'a', now, 0) };
    }
    throw new Rejected('Could not open a room. Try again.', 503);
  }
  const row = await room(db, data);
  if (op === 'duel-join') {
    if (data.secret) return { secret: data.secret, ...view(row, seatOf(row, data.secret), now, 0) };
    requireThat(!row.b, 'That room already has two players.', 409);
    const secret = crypto.randomUUID();
    const took = await db.prepare('UPDATE duels SET b=?,b_name=?,b_seen=?,updated=? WHERE code=? AND b IS NULL')
      .bind(secret, label(profile?.name || data.name, 'Challenger'), now, now, row.code).run();
    requireThat(took.meta.changes === 1, 'That room already has two players.', 409);
    return { secret, ...view(await room(db, data), 'b', now, 0) };
  }
  requireThat(op === 'duel-sync', 'Unknown action.', 404);
  const seat = seatOf(row, data.secret);
  const statements = [];
  // Inputs only count for the round they were typed in.
  if (data.round === row.round && row.start_at && Array.isArray(data.events)) {
    const tick = data.tick;
    requireThat(Number.isSafeInteger(tick) && tick >= 0 && tick <= LIMIT, 'Invalid clock.');
    const text = encode(data.events, row[seat + '_tick'] || 0);
    requireThat((row[seat + '_events'] || '').length + text.length < 60000, 'Too many inputs.');
    const score = Number.isSafeInteger(data.score) && data.score >= 0 ? data.score : 0;
    statements.push(db.prepare(`UPDATE duels SET ${seat}_events=${seat}_events||?, ${seat}_tick=?, ${seat}_done=?, ${seat}_score=? WHERE code=? AND round=?`)
      .bind(text, Math.max(tick, row[seat + '_tick'] || 0), data.done ? 1 : 0, score, row.code, row.round));
  }
  if (typeof data.ready === 'boolean') statements.push(db.prepare(`UPDATE duels SET ${seat}_ready=? WHERE code=?`).bind(data.ready ? 1 : 0, row.code));
  // The host may switch stages between rounds.
  if (seat === 'a' && Number.isInteger(data.stage) && data.stage >= 0 && data.stage < STAGES.length) statements.push(db.prepare('UPDATE duels SET stage=? WHERE code=?').bind(data.stage, row.code));
  statements.push(db.prepare(`UPDATE duels SET ${seat}_seen=?, updated=? WHERE code=?`).bind(now, now, row.code));
  // When both are ready, exactly one request starts the next round: fresh seed, shared start time.
  statements.push(db.prepare(`UPDATE duels SET round=round+1, seed=?, start_at=?, a_ready=0, b_ready=0,
      a_events='', b_events='', a_tick=0, b_tick=0, a_done=0, b_done=0, a_score=0, b_score=0
    WHERE code=? AND a_ready=1 AND b_ready=1 AND b IS NOT NULL`).bind(Math.floor(Math.random() * 4294967296), now + COUNTDOWN, row.code));
  await db.batch(statements);
  const fresh = await room(db, data);
  const seen = fresh.round === data.round && Number.isSafeInteger(data.seen) && data.seen >= 0 ? data.seen : 0;
  return view(fresh, seat, now, seen);
}
