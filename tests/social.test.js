import { test } from 'node:test';
import assert from 'node:assert/strict';
import { league, report } from '../server/league.js';
import { expiry } from '../server/social.js';
import { openDatabase } from '../server/sqlite.js';
import { one, two, start } from './fixture.js';

function setup(t) {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const api = async (op, actor = null, body, status = 200) => {
    const request = new Request('https://example.test/api/league?op=' + op, body === undefined ? {} : {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-glyph-client': '1' },
      body: JSON.stringify(body)
    });
    const res = await league(request, db, actor, { kind: 'test' }, start).catch(report);
    const value = await res.json();
    assert.equal(res.status, status, value.error || op);
    return value;
  };
  return { db, api };
}

const best = (db, player, stage, level, wpm, score = 100) => db.prepare(
  "INSERT INTO standings(player,period,stage,score,level,accuracy,wpm,kills,cleared,earned) VALUES (?,'all',?,?,?,90,?,5,1,0)"
).bind(player, stage, score, level, wpm).run();

test('profiles show peak WPM with its level; players can be searched and befriended', async t => {
  const { db, api } = setup(t);
  await api('register', one, { name: 'Ember_Mage' }, 201);
  await api('register', two, { name: 'Frost Queen' }, 201);
  best(db, one.id, 1, 1, 61);
  best(db, one.id, 4, 4, 88);
  best(db, one.id, 6, 6, 72);
  best(db, one.id, 0, 6, 0, 9000);

  const me = await api('profile&name=ember_mage', one);
  assert.deepEqual(me.peak, { wpm: 88, level: 4 });
  assert.equal(me.furthest, 6);
  assert.equal(me.best, 9000);
  assert.equal(me.mine, true);
  assert.equal((await api('profile&name=Frost%20Queen')).peak, null, 'no ranked runs yet');
  await api('profile&name=nobody', null, undefined, 404);

  // _ is literal in search, not a wildcard.
  assert.deepEqual((await api('search&q=ember_')).players.map(p => [p.name, p.wpm, p.level]), [['Ember_Mage', 88, 4]]);
  assert.equal((await api('search&q=emberxm')).players.length, 0);
  await api('search&q=e', null, undefined, 400);

  await api('friends', null, undefined, 401);
  await api('friend', two, { name: 'Frost Queen' }, 400);
  assert.deepEqual(await api('friend', two, { name: 'EMBER_MAGE' }), { friend: true });
  await api('friend', two, { name: 'Ember_Mage' });
  assert.deepEqual((await api('friends', two)).players.map(p => p.name), ['Ember_Mage']);
  assert.equal((await api('profile&name=Ember_Mage', two)).friend, true);
  assert.equal((await api('friends', one)).players.length, 0, 'adding is one-way');
  await api('friend', two, { name: 'Ember_Mage', add: false });
  assert.equal((await api('friends', two)).players.length, 0);
});

test('profile cards persist, hide the CVC from visitors and require an explicit friend action', async t => {
  const { db, api } = setup(t);
  await api('register', one, { name: 'Ember_Mage' }, 201);
  await api('register', two, { name: 'Frost Queen' }, 201);
  const { card } = await api('profile&name=Ember_Mage', one);
  assert.match(card.code, /^\d{12}$/);
  assert.match(card.cvc, /^\d{4}$/);
  assert.equal(card.expires, Date.UTC(2036, 4, 2, 10));
  assert.deepEqual((await api('profile&name=Ember_Mage', one)).card, card);
  const other = await api('profile&name=Frost%20Queen', two);
  assert.notEqual(other.card.code, card.code);
  assert.notEqual(other.card.cvc, card.cvc);
  const invite = 'profile&invite=' + card.code;
  assert.equal((await api(invite)).card.cvc, null);
  const visitor = await api(invite, two);
  assert.equal(visitor.name, 'Ember_Mage');
  assert.equal(visitor.card.cvc, null);
  assert.equal(visitor.friend, false);
  await api('friend', two, { name: visitor.name, add: true });
  assert.equal((await api(invite, two)).friend, true);
  await api('profile&invite=123', two, undefined, 400);
  db.prepare('UPDATE players SET joined=? WHERE id=?').bind(Date.UTC(2016, 4, 2, 10), one.id).run();
  await api(invite, two, undefined, 410);
  assert.equal(expiry(Date.UTC(2024, 1, 29)), Date.UTC(2034, 1, 28));
});

test('equipping a skin updates only your own card and keeps pictures and invite intact', async t => {
  const { api } = setup(t);
  await api('register', one, { name: 'Ember_Mage' }, 201);
  await api('register', two, { name: 'Frost Queen' }, 201);
  const player = await api('profile&name=Ember_Mage', one);
  assert.equal(player.skin, 0);
  const image = 'data:image/jpeg;base64,' + 'A'.repeat(400);
  await api('picture', one, { kind: 'avatar', image });
  await api('skin', null, { skin: 1 }, 401);
  for (const skin of [-1, 5, '1', null, 2.5]) await api('skin', one, { skin }, 400);
  for (const skin of [1, 2, 3, 4, 0]) {
    await api('skin', one, { skin, player: two.id });
    const visitor = await api('profile&invite=' + player.card.code, two);
    assert.equal(visitor.skin, skin);
    assert.equal(visitor.avatar, image);
    assert.equal((await api('me', one)).skin, skin);
    assert.equal((await api('profile&name=Frost%20Queen', two)).skin, 0);
  }
});

test('only small raster pictures are stored, and only for your own profile', async t => {
  const { api } = setup(t);
  await api('register', one, { name: 'Ember_Mage' }, 201);
  const jpeg = 'data:image/jpeg;base64,' + 'A'.repeat(400);
  await api('picture', null, { kind: 'avatar', image: jpeg }, 401);
  await api('picture', one, { kind: 'avatar', image: 'data:image/svg+xml;base64,PHN2Zz4=' }, 400);
  await api('picture', one, { kind: 'avatar', image: 'data:image/jpeg;base64,"><script>' }, 400);
  await api('picture', one, { kind: 'avatar', image: 'data:image/jpeg;base64,' + 'A'.repeat(20000) }, 400);
  await api('picture', one, { kind: 'name', image: jpeg }, 400);
  await api('picture', one, { kind: 'avatar', image: jpeg });
  await api('picture', one, { kind: 'banner', image: jpeg });
  let me = await api('profile&name=Ember_Mage');
  assert.equal(me.avatar, jpeg);
  assert.equal(me.banner, jpeg);
  await api('picture', one, { kind: 'avatar', image: null });
  me = await api('profile&name=Ember_Mage');
  assert.equal(me.avatar, null);
  assert.equal(me.banner, jpeg, 'removing one picture keeps the other');
});
