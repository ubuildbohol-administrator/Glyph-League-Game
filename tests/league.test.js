import { test } from 'node:test';
import assert from 'node:assert/strict';
import { league, report } from '../server/league.js';
import { openDatabase } from '../server/sqlite.js';
import { replay } from '../server/verify.js';
import { PROTOCOL, LIMIT, input, makeRun, scoreLine } from '../engine/match.js';
import { LEXICON } from '../engine/words.js';
import { SKILLS, TYPES } from '../engine/catalog.js';
import { Run } from '../engine/simulation.js';
import { one, two, play, start } from './fixture.js';
function setup(t) {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  return async (op, actor = null, body, now = start, status = 200) => {
    const request = new Request('https://example.test/api/league?op=' + op, body === undefined ? {} : {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-glyph-client': '1'
      },
      body: JSON.stringify(body)
    });
    const res = await league(request, db, actor, {
      kind: 'test'
    }, now).catch(report);
    const value = await res.json();
    assert.equal(res.status, status, value.error || op);
    return value;
  };
}
const begin = {
  protocol: PROTOCOL
};
test('Ward, chain, gale, frost and nova have unique initials outside the enemy dictionary', () => {
  assert.ok(LEXICON.length > 1200);
  const spellKeys = SKILLS.map(s => s.word[0]);
  assert.ok(LEXICON.every(w => !spellKeys.includes(w[0])));
  const run = makeRun({
    seed: 42,
    level: 0
  });
  for (let t = 0; t < 3600 && run.state === 'active'; t++) {
    run.update(1 / 60);
    const keys = run.units.map(u => u.word[0]);
    assert.equal(keys.length, new Set(keys).size);
    if (t === 1000) {
      const u = run.units.find(u => u.guardian);
      assert.ok(u.channel > 0);
      for (const c of u.word) input(run, c);
      assert.equal(u.hp, 3);
      assert.equal(u.channel, 0);
    }
  }
});
test('Registration, case insensitive names, sign-in requirement and identity isolation', async t => {
  const api = setup(t);
  await api('start', null, begin, start, 401);
  await api('start', one, begin, start, 403);
  await api('register', one, {
    name: '<test>'
  }, start, 400);
  await api('register', one, {
    name: 'Mañana'
  }, start, 201);
  await api('register', two, {
    name: 'MAÑANA'
  }, start, 409);
  const second = await api('me', two);
  assert.equal(second.profile, null);
  assert.equal(second.email, two.email);
  await api('register', two, {
    name: 'Sunrise'
  }, start, 201);
  const ticket = await api('start', one, begin, start, 201);
  await api('finish', two, {
    id: ticket.id,
    events: []
  }, start, 409);
  await api('start', one, begin, start + 200, 429);
});
test('Three arenas, relic carry, daily reset and receipt retries', async t => {
  const api = setup(t);
  await api('register', one, {
    name: 'Nightfall'
  }, start, 201);
  let now = start,
    prev = null,
    points = 0;
  for (let stage = 1; stage <= 3; stage++) {
    const ticket = await api('start', one, prev ? {
      ...begin,
      prior: prev,
      relic: 0
    } : begin, now, 201);
    const {
      run,
      events,
      duration
    } = play(ticket.challenge);
    assert.equal(run.state, stage === 3 ? 'won' : 'clear');
    assert.equal(run.relics.length, stage - 1);
    const body = {
      id: ticket.id,
      events,
      score: 1e9
    };
    await api('finish', one, body, now + 1000, 409);
    now += duration;
    const outcome = await api('finish', one, body, now);
    assert.equal(outcome.outcome, run.state);
    assert.deepEqual(outcome.overall, scoreLine(run, false));
    assert.deepEqual(await api('finish', one, body, now + 250), outcome);
    const daily = await api('board&period=today&stage=' + stage, one, undefined, now);
    assert.equal(daily.me.score, outcome.arena.score);
    assert.equal(daily.total, 1);
    points += outcome.arena.score;
    assert.equal(outcome.overall.score, points);
    prev = ticket.id;
  }
  await api('start', one, {
    ...begin,
    prior: prev,
    relic: 0
  }, now, 409);
  const daily = await api('board&period=today', null, undefined, now + 86400000);
  assert.equal(daily.total, 0);
  const best = await api('board&period=all', null, undefined, now + 86400000);
  assert.equal(best.entries[0].score, points);
  assert.equal(best.me, null);
  assert.doesNotMatch(JSON.stringify(best), /email|example.test|test-id|ticket|session|password|receipt/i);
});
test('Two players share a challenge. Highest score stays first and weaker retries cannot replace it', async t => {
  const api = setup(t);
  const results = [];
  for (let [actor, name, speed] of [[one, 'Shadow', 14], [two, 'Glimmer', 6]]) {
    await api('register', actor, {
      name
    }, start, 201);
    const {
      id,
      challenge
    } = await api('start', actor, begin, start, 201);
    const {
      events,
      duration
    } = play(challenge, speed);
    const res = await api('finish', actor, {
      events,
      id
    }, start + duration);
    results.push([challenge, res.overall.score]);
  }
  assert.deepEqual(results[0][0], results[1][0]);
  assert.ok(results[1][1] > results[0][1]);
  const slow = await api('start', two, begin, start + 70000, 201);
  const {
    events,
    duration
  } = play(slow.challenge, 14);
  await api('finish', two, {
    events,
    id: slow.id
  }, start + 70000 + duration);
  const board = await api('board', one);
  assert.equal(board.total, 2);
  assert.equal(board.me.position, 2);
  assert.equal(board.entries[0].score, results[1][1]);
  assert.equal(board.entries[0].name, 'Glimmer');
});
test('Invalid clocks, score-only posts, unknown keys and excess input are rejected', async t => {
  const api = setup(t);
  await api('register', one, {
    name: 'Glacier'
  }, start, 201);
  const {
    id,
    challenge
  } = await api('start', one, begin, start, 201);
  await api('finish', one, {
    id,
    score: 999999
  }, start + 62000, 400);
  for (const events of [[[0, '?']], [[3600, 'a']], [[4, 'a'], [1, 'b']], Array.from({
    length: 25
  }, (_, i) => [i, 'a'])]) {
    assert.throws(() => replay(challenge, events, 62000), /action time|control|speed limit/i);
  }
  const match = play(challenge);
  assert.throws(() => replay(challenge, match.events, 110000), /expired/);
  const idle = play(challenge, 10000);
  await api('finish', one, {
    id,
    events: []
  }, start + idle.duration, 409);
  assert.equal((await api('board')).total, 0);
});
test('Superhuman sustained typing and instant reactions are rejected, ordinary play is not', () => {
  const challenge = { level: 0, seed: 20260502, carry: null, relic: null, protocol: PROTOCOL };
  // 20 keys per second for 7.5 seconds passes the burst limit but not the ten-second limit.
  const steady = Array.from({ length: 151 }, (_, i) => [i * 3, 'a']);
  assert.throws(() => replay(challenge, steady, 62000), /speed limit/);
  // A bot that locks onto each new word one tick after it appears.
  let fresh = [];
  const run = makeRun(challenge, (e, u) => (e === 'spawn' || e === 'break' || e === 'surface') && fresh.push(u));
  fresh = [];
  const events = [];
  for (let tick = 0; tick < LIMIT && run.state === 'active'; tick++) {
    const unit = run.lock || (tick % 6 === 0 ? null : fresh.find(u => u.live));
    if (unit && (!run.lock || tick % 6 === 0)) {
      const letter = unit.word[run.input.length];
      events.push([tick, letter]);
      input(run, letter);
    }
    fresh = [];
    run.update(1 / 60);
  }
  assert.throws(() => replay(challenge, events, 62000), /faster than a human/);
  const human = play(challenge);
  assert.ok(replay(challenge, human.events, human.duration).arena.score > 0);
});
test('Sunbreaker kills Golems in one word and takes the Eclipse King from 9 words to 7', () => {
  const words = (relics, type) => {
    const run = new Run(1, 7, () => {}, 2);
    run.relics = relics;
    const foe = run.spawn(type, 0, .9);
    let n = 0;
    while (foe.live) run.hit(foe, run.sunbreak(foe)), n++;
    return n;
  };
  assert.deepEqual([words([], 'boss'), words(['Sunbreaker'], 'boss')], [9, 7]);
  assert.deepEqual([words([], 'tank'), words(['Sunbreaker'], 'tank')], [2, 1]);
  assert.equal(words(['Sunbreaker'], 'basic'), 1);
});
test('A Deepmaw cannot be targeted underground and surfaces halfway in with a fresh word clock', () => {
  const seen = [];
  const run = new Run(1, 11, (e, u) => e === 'surface' && seen.push(u));
  run.spawnAt = Infinity;
  const maw = run.spawn('burrower', 0, 1);
  assert.equal(run.nearest().includes(maw), false);
  run.letter(maw.word[0]);
  assert.equal(run.lock, null);
  let ticks = 0;
  while (maw.burrow && ticks++ < 600) run.update(1 / 60);
  assert.deepEqual(seen, [maw]);
  assert.ok(maw.r <= .5 && maw.r > .45 && maw.age === 0, 'surfaces short of the mage');
  // Tunnelling covers half the arena in well under the time a Shade needs.
  assert.ok(ticks / 60 < TYPES.basic.time * .5 * .6);
  run.clear();
  run.letter(maw.word[0]);
  assert.equal(run.lock, maw);
});
