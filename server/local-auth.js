import { randomBytes, randomUUID, createHash, timingSafeEqual, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { json, publicName, readBody } from './league.js';
import { requireThat } from './verify.js';
const derive = promisify(scrypt);
const digest = value => createHash('sha256').update(value).digest('hex');
const ttl = 7 * 24 * 60 * 60;
const requests = new Map();
let deriving = 0;
function limit(address, now) {
  for (const [key, row] of requests) if (row.expires <= now) requests.delete(key);
  const row = requests.get(address) || {
    count: 0,
    expires: now + 60000
  };
  requests.set(address, row);
  requireThat(++row.count <= 12 && deriving < 3, 'Please wait before trying again.', 429);
}
export async function session(request, db) {
  const token = request.headers.get('cookie')?.match(/(?:^|; *)glyph_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) return null;
  const id = digest(token);
  const user = await db.prepare(`SELECT p.id,p.email FROM players p JOIN sessions s ON s.player=p.id
    WHERE s.token_hash=? AND s.expires>?`).bind(id, Date.now()).first();
  return user && {
    ...user,
    session: id
  };
}
export async function localAuth(request, db, actor, ip, secure) {
  requireThat(request.method === 'POST', 'Use a form.', 405);
  const data = await readBody(request);
  const op = new URL(request.url).searchParams.get('op');
  const cookie = (token, seconds) => ({
    'Set-Cookie': `glyph_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure ? '; Secure' : ''}`
  });
  if (op === 'logout') {
    if (actor) await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(actor.session).run();
    return json({
      ok: true
    }, 200, cookie('', 0));
  }
  const now = Date.now();
  limit(ip, now);
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  requireThat(email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email), 'Enter a valid email.');
  requireThat(typeof data.password === 'string' && data.password.length >= 12 && data.password.length <= 128, 'Use a password between 12 and 128 characters.');
  const signup = op === 'signup';
  const name = signup ? publicName(data.name) : null;
  const saved = signup ? null : await db.prepare(`SELECT p.id,p.name,c.derived,c.salt
      FROM players p JOIN credentials c ON c.player=p.id WHERE p.email=?`).bind(email).first();
  const salt = saved?.salt || randomBytes(24).toString('hex');
  let hash;
  deriving++;
  try {
    hash = await derive(data.password, salt, 64, {
      N: 131072,
      r: 8,
      p: 1,
      maxmem: 176 * 1024 * 1024
    });
  } finally {
    deriving--;
  }
  const player = signup ? randomUUID() : saved?.id;
  const queries = [db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now)];
  if (signup) {
    queries.push(db.prepare('INSERT INTO players(id,email,name,name_key,joined) VALUES (?,?,?,?,?)').bind(player, email, name, name.toLowerCase(), now));
    queries.push(db.prepare('INSERT INTO credentials(player,salt,derived) VALUES (?,?,?)').bind(player, salt, hash.toString('hex')));
  } else {
    requireThat(saved && timingSafeEqual(hash, Buffer.from(saved.derived, 'hex')), 'Email or password incorrect.', 401);
  }
  const token = randomBytes(32).toString('hex');
  if (actor) queries.push(db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(actor.session));
  queries.push(db.prepare('INSERT INTO sessions(token_hash,player,expires) VALUES (?,?,?)').bind(digest(token), player, now + ttl * 1000));
  await db.batch(queries);
  return json({
    name: name || saved.name
  }, signup ? 201 : 200, cookie(token, ttl));
}
