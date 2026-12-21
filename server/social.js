// Public profiles, player search, friends and profile pictures.
import { requireThat } from './verify.js';

// Pictures are resized in the browser and stored inline as small JPEG or WebP data URLs.
// Raster formats only: an SVG could carry script.
const PICTURE = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const LIMITS = { avatar: 16000, banner: 30000 };
const MAX_FRIENDS = 200;

// Peak = the fastest ranked arena on the all-time board, and the level it was played on.
const CARD = `SELECT p.name, pr.avatar,
    (SELECT wpm FROM standings s WHERE s.player=p.id AND s.period='all' AND s.stage>0 ORDER BY wpm DESC, level DESC LIMIT 1) AS wpm,
    (SELECT level FROM standings s WHERE s.player=p.id AND s.period='all' AND s.stage>0 ORDER BY wpm DESC, level DESC LIMIT 1) AS level
  FROM players p LEFT JOIN profiles pr ON pr.player=p.id`;

const byName = (db, name) => {
  requireThat(typeof name === 'string' && name.length <= 18, 'Unknown player.', 404);
  return db.prepare('SELECT id, name, joined FROM players WHERE name_key=?').bind(name.trim().toLowerCase()).first();
};

// Issue on first profile view so existing players also receive a persistent
// card. Use the original join date even if the first view is years later.
export function expiry(joined) {
  const end = new Date(joined), month = end.getUTCMonth();
  end.setUTCFullYear(end.getUTCFullYear() + 10);
  if (end.getUTCMonth() !== month) end.setUTCDate(0); // Leap-day anniversary.
  return end.getTime();
}

async function issueCard(db, id) {
  const read = () => db.prepare('SELECT serial,code FROM profile_cards WHERE player=?').bind(id).first();
  let card = await read();
  for (let i = 0; !card && i < 6; i++) {
    const parts = crypto.getRandomValues(new Uint16Array(3));
    const code = Array.from(parts, n => String(n % 10000).padStart(4,'0')).join('');
    await db.prepare('INSERT INTO profile_cards(player,code) VALUES (?,?) ON CONFLICT DO NOTHING')
      .bind(id,code).run();
    card = await read();
  }
  requireThat(card, 'Could not issue a profile card. Try again.', 503);
  return card;
}

export async function profile(db, uid, name, invite = null, now = Date.now()) {
  let player;
  if (invite !== null) {
    requireThat(/^\d{12}$/.test(invite), 'Invalid player code.', 400);
    player = await db.prepare('SELECT p.id,p.name,p.joined FROM players p JOIN profile_cards c ON c.player=p.id WHERE c.code=?')
      .bind(invite).first();
    requireThat(player, 'Unknown player code.', 404);
    requireThat(now < expiry(player.joined), 'This profile card has expired.', 410);
  } else player = await byName(db, name);
  requireThat(player, 'No player has that name.', 404);
  const { serial, code } = await issueCard(db,player.id);
  // Cosmetic only. A permutation of the four-digit space repeats every
  // 10,000 serials. Only the permanent 12-digit code identifies a player.
  const cvc = uid === player.id ? String((serial * 7127 + 1927) % 10000).padStart(4,'0') : null;
  const card = await db.prepare(CARD + ' WHERE p.id=?').bind(player.id).first();
  const pictures = await db.prepare('SELECT banner, skin FROM profiles WHERE player=?').bind(player.id).first();
  const reach = await db.prepare("SELECT max(level) AS level, max(score) AS score FROM standings WHERE player=? AND period='all' AND stage=0").bind(player.id).first();
  const friend = uid ? await db.prepare('SELECT 1 AS yes FROM friends WHERE player=? AND friend=?').bind(uid, player.id).first() : null;
  return {
    name: player.name,
    joined: player.joined,
    card: { code, cvc, expires: expiry(player.joined) },
    avatar: card.avatar || null,
    banner: pictures?.banner || null,
    skin: pictures?.skin ?? 0,
    peak: card.wpm == null ? null : { wpm: card.wpm, level: card.level },
    furthest: reach?.level || 0,
    best: reach?.score || 0,
    mine: uid === player.id,
    friend: !!friend
  };
}

export async function search(db, text) {
  const q = typeof text === 'string' ? text.trim().toLowerCase().slice(0, 18) : '';
  requireThat(q.length >= 2, 'Type at least two letters.');
  // Names may contain _ which LIKE treats as a wildcard.
  const pattern = q.replace(/[\\%_]/g, c => '\\' + c) + '%';
  const { results } = await db.prepare(CARD + " WHERE p.name_key LIKE ? ESCAPE '\\' ORDER BY p.name_key LIMIT 10").bind(pattern).all();
  return { players: results };
}

export async function friends(db, uid) {
  const { results } = await db.prepare(CARD + ' JOIN friends f ON f.friend=p.id WHERE f.player=? ORDER BY wpm DESC, p.name_key').bind(uid).all();
  return { players: results };
}

// Adding is one-way, like following: no request to accept.
export async function befriend(db, uid, body, now) {
  const other = await byName(db, body.name);
  requireThat(other, 'No player has that name.', 404);
  requireThat(other.id !== uid, 'That is you.');
  if (body.add === false) {
    await db.prepare('DELETE FROM friends WHERE player=? AND friend=?').bind(uid, other.id).run();
    return { friend: false };
  }
  const count = await db.prepare('SELECT count(*) AS n FROM friends WHERE player=?').bind(uid).first();
  requireThat(count.n < MAX_FRIENDS, 'Your friends list is full.', 409);
  await db.prepare('INSERT INTO friends(player, friend, since) VALUES (?,?,?) ON CONFLICT DO NOTHING').bind(uid, other.id, now).run();
  return { friend: true };
}

// Journal unlocks are local cosmetics. Only the signed-in player's choice is published.
export async function equipSkin(db, uid, { skin }) {
  requireThat(Number.isInteger(skin) && skin >= 0 && skin <= 4, 'Unknown wizard skin.');
  await db.prepare('INSERT INTO profiles(player, skin) VALUES (?,?) ON CONFLICT(player) DO UPDATE SET skin=excluded.skin')
    .bind(uid, skin).run();
  return { skin };
}

export async function picture(db, uid, body) {
  const kind = body.kind;
  requireThat(kind === 'avatar' || kind === 'banner', 'Unknown picture.');
  const image = body.image ?? null;
  requireThat(image === null || typeof image === 'string' && image.length <= LIMITS[kind] && PICTURE.test(image), 'Use a JPEG or WebP picture under ' + Math.round(LIMITS[kind] * .75 / 1000) + ' KB.');
  // kind is one of two fixed column names, never user text.
  await db.prepare(`INSERT INTO profiles(player, ${kind}) VALUES (?,?) ON CONFLICT(player) DO UPDATE SET ${kind}=excluded.${kind}`).bind(uid, image).run();
  return { [kind]: image };
}
