// Storage calls use the small D1 interface. The downloadable edition provides
// a compatible SQLite adapter, so match verification and ranking stay identical.
import { PROTOCOL } from '../engine/match.js';
import { STAGES } from '../engine/catalog.js';
import { replay, Rejected, requireThat } from './verify.js';
import { duel } from './duel.js';
import { profile as viewProfile, search, friends, befriend, picture, equipSkin } from './social.js';
export const today = now => new Date(now).toISOString().slice(0, 10);
export const json = (data, status = 200, extra = {}) => Response.json(data, {
  status,
  headers: {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extra
  }
});
export function publicName(value) {
  const name = typeof value === 'string' ? value.trim().normalize('NFKC').replace(/ +/g, ' ') : '';
  requireThat(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]{2,17}$/u.test(name), 'Choose 3–18 letters, numbers, spaces, underscores or hyphens.');
  return name;
}
export async function readBody(request) {
  requireThat(request.headers.get('content-type')?.split(';')[0].trim() === 'application/json' && request.headers.get('x-glyph-client') === '1' && request.headers.get('sec-fetch-site') !== 'cross-site', 'Use the game to make this request.', 403);
  const size = 32000;
  requireThat(Number(request.headers.get('content-length') || 0) <= size, 'Request too large.', 413);
  const reader = request.body?.getReader();
  requireThat(reader, 'Expected JSON.');
  const buffer = new Uint8Array(size);
  let end = 0;
  while (true) {
    const {
      done,
      value
    } = await reader.read();
    if (done) break;
    end += value.byteLength;
    requireThat(end <= size, 'Request too large.', 413);
    buffer.set(value, end - value.byteLength);
  }
  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(buffer.subarray(0, end)));
  } catch {
    throw new Rejected('Invalid JSON.');
  }
  requireThat(data && typeof data === 'object' && !Array.isArray(data), 'Expected an object.');
  return data;
}
export function report(error) {
  if (error instanceof Rejected) return json({
    error: error.message
  }, error.status);
  if (/UNIQUE constraint/i.test(String(error))) return json({
    error: 'That name or account is already registered.'
  }, 409);
  // D1 errors can contain SQL details. Never return them or log player data.
  return json({
    error: 'The league is temporarily unavailable. Try again shortly.'
  }, 503);
}
function challengeSeed(day, level) {
  // Everybody in a UTC daily bracket gets the same initial encounter.
  return Number(day.replaceAll('-', '')) + 1000003 * (level + 1) >>> 0;
}
async function issue(db, player, body, now) {
  requireThat(body.protocol === PROTOCOL, 'Refresh to get the current rules.', 409);
  let day = today(now),
    level = 0,
    carry = null,
    relic = null;
  const prior = body.prior ?? null;
  if (prior !== null) {
    requireThat(typeof prior === 'string' && prior.length === 36 && [0, 1, 2].includes(body.relic), 'Choose a relic first.');
    const prev = await db.prepare('SELECT day, issued, result FROM attempts WHERE id=? AND player=?').bind(prior, player).first();
    requireThat(prev?.result && now - prev.issued < 30 * 60 * 1000, 'Continuation expired. Start a new run.', 409);
    const result = JSON.parse(prev.result);
    requireThat(result.outcome === 'clear' && result.arena.level < STAGES.length, 'That run has ended.', 409);
    level = result.arena.level;
    day = prev.day;
    carry = result.carry;
    relic = body.relic;
    const existing = await db.prepare('SELECT id,issued,challenge FROM attempts WHERE player=? AND prior=?').bind(player, prior).first();
    if (existing) {
      requireThat(now - existing.issued < 6000, 'The next arena was already started.', 409);
      return {
        id: existing.id,
        challenge: JSON.parse(existing.challenge),
        day
      };
    }
  }
  const id = crypto.randomUUID();
  const challenge = {
    level,
    seed: challengeSeed(day, level),
    carry,
    relic,
    protocol: PROTOCOL
  };
  // Only one unfinished ticket per account. Soft limit new runs and prune old tickets.
  const created = await db.batch([db.prepare('DELETE FROM attempts WHERE id IN (SELECT id FROM attempts WHERE issued<? LIMIT 50)').bind(now - 3600000), db.prepare(`INSERT INTO attempts(id,player,day,prior,issued,challenge)
      SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM attempts WHERE player=? AND issued>?)`).bind(id, player, day, prior, now, JSON.stringify(challenge), player, now - 3000), db.prepare('DELETE FROM attempts WHERE player=? AND result IS NULL AND issued<?').bind(player, now - 3000)]);
  requireThat(created[1].meta.changes === 1, 'Wait three seconds before starting another run.', 429);
  return {
    id,
    challenge,
    day
  };
}
function best(db, id, receipt, period, stage, line, now) {
  return db.prepare(`INSERT INTO standings(player,period,stage,score,level,accuracy,wpm,kills,cleared,earned)
    SELECT player,?,?,?,?,?,?,?,?,? FROM attempts WHERE id=? AND receipt=?
    ON CONFLICT(player,period,stage) DO UPDATE SET score=excluded.score, level=excluded.level,
      accuracy=excluded.accuracy,wpm=excluded.wpm,kills=excluded.kills,
      cleared=excluded.cleared,earned=excluded.earned
    WHERE (excluded.score,excluded.accuracy,excluded.wpm) > (standings.score,standings.accuracy,standings.wpm)`).bind(period, stage, line.score, line.level, line.accuracy, line.wpm, line.kills, line.cleared, now, id, receipt);
}
async function submit(db, player, body, now) {
  requireThat(typeof body.id === 'string' && body.id.length === 36, 'Invalid match ticket.');
  const attempt = await db.prepare('SELECT * FROM attempts WHERE id=? AND player=?').bind(body.id, player).first();
  requireThat(attempt, 'This run expired or another run started.', 409);
  if (attempt.result) return JSON.parse(attempt.result);
  const challenge = JSON.parse(attempt.challenge);
  requireThat(challenge.protocol === PROTOCOL, 'Refresh the game before competing again.', 409);
  const result = replay(challenge, body.events, now - attempt.issued);
  const receipt = crypto.randomUUID();
  const statements = [db.prepare('UPDATE attempts SET result=?,receipt=? WHERE id=? AND player=? AND result IS NULL').bind(JSON.stringify(result), receipt, body.id, player)];
  if (result.arena.score > 0 && result.carry.totalLetters > (challenge.carry?.totalLetters || 0)) {
    for (const period of [attempt.day, 'all']) {
      statements.push(best(db, body.id, receipt, period, 0, result.overall, now));
      statements.push(best(db, body.id, receipt, period, challenge.level + 1, result.arena, now));
    }
  } else {
    // Skill shortcuts alone cannot earn a position or unlock a continuation.
    throw new Rejected('Complete at least one enemy word to enter the standings.', 409);
  }
  const committed = await db.batch(statements);
  if (committed[0].meta.changes !== 1) {
    const final = await db.prepare('SELECT result FROM attempts WHERE id=? AND player=?').bind(body.id, player).first();
    requireThat(final?.result, 'Run closed.', 409);
    return JSON.parse(final.result);
  }
  return result;
}
async function board(db, uid, period, stage, offset) {
  const order = 'score DESC, accuracy DESC, wpm DESC, earned ASC, player ASC';
  const query = `WITH ranked AS (
    SELECT player,score,level,wpm,accuracy,kills,cleared,
      row_number() OVER (ORDER BY ${order}) AS position,
      count(*) OVER () AS total
    FROM standings WHERE period=? AND stage=?
  ) SELECT name,score,level,wpm,accuracy,kills,cleared,position,total,
      (player=?) AS mine
    FROM ranked JOIN players ON players.id=ranked.player
    WHERE (position>? AND position<=?) OR player=? ORDER BY position`;
  const {
    results
  } = await db.prepare(query).bind(period, stage, uid || '', offset, offset + 10, uid || '').all();
  return {
    period,
    stage,
    total: results[0]?.total || 0,
    me: results.find(r => r.mine) || null,
    entries: results.filter(r => r.position > offset && r.position <= offset + 10)
  };
}
export async function league(request, db, identity, provider, now = Date.now()) {
  const params = new URL(request.url).searchParams,
    op = params.get('op') || 'me',
    uid = identity?.id;
  const get = request.method === 'GET';
  if (get && op === 'board') {
    const stage = Number(params.get('stage') || 0);
    const offset = Number(params.get('offset') || 0);
    requireThat(Number.isInteger(stage) && stage >= 0 && stage <= STAGES.length && Number.isSafeInteger(offset) && offset >= 0 && offset <= 100000, 'Invalid board.');
    return json(await board(db, uid, params.get('period') === 'today' ? today(now) : 'all', stage, offset));
  }
  if (get && op === 'profile') return json(await viewProfile(db, uid, params.get('name'), params.get('invite'), now));
  if (get && op === 'search') return json(await search(db, params.get('q')));
  const profile = uid ? await db.prepare('SELECT name FROM players WHERE id=?').bind(uid).first() : null;
  if (get && op === 'friends') {
    requireThat(profile, 'Sign in to keep a friends list.', 401);
    return json(await friends(db, uid));
  }
  if (get && op === 'me') {
    const look = profile && await db.prepare('SELECT skin FROM profiles WHERE player=?').bind(uid).first();
    return json({
      provider,
      profile,
      skin: look?.skin ?? 0,
      email: identity?.email || null,
      day: today(now)
    });
  }
  requireThat(request.method === 'POST', 'Unknown action.', 405);
  // Friend duels are unranked and open to guests.
  if (op.startsWith('duel-')) return json(await duel(op, await readBody(request), db, profile, now));
  requireThat(uid && identity.email, 'Sign in to compete.', 401);
  const data = await readBody(request);
  if (op === 'register') {
    const name = publicName(data.name);
    requireThat(!profile, 'Your profile is already registered.', 409);
    await db.prepare('INSERT INTO players(id,email,name,name_key,joined) VALUES (?,?,?,?,?)').bind(uid, identity.email.trim().toLowerCase(), name, name.toLowerCase(), now).run();
    return json({
      name
    }, 201);
  }
  requireThat(profile, 'Choose a leaderboard name first.', 403);
  if (op === 'start') return json(await issue(db, uid, data, now), 201);
  if (op === 'friend') return json(await befriend(db, uid, data, now));
  if (op === 'picture') return json(await picture(db, uid, data));
  if (op === 'skin') return json(await equipSkin(db, uid, data));
  if (op === 'finish') {
    const result = await submit(db, uid, data, now);
    return json({
      overall: result.overall,
      arena: result.arena,
      outcome: result.outcome
    });
  }
  throw new Rejected('Unknown action.', 404);
}
