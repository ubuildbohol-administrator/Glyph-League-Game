import test from 'node:test';
import assert from 'node:assert/strict';
import { Expedition, schools } from '../engine/expedition.js';
import { Run } from '../engine/simulation.js';
import { challenge, journal, record } from '../client/records.js';

const tick = 1/60;
function clearArena(run) {
  const attacks = [];
  for (let n=0; n<7200 && run.state==='active' && !run.pendingRound; n++) {
    run.update(tick);
    if (n%12) continue;
    const u = run.nearest().find(v => run.visible(v));
    if (u?.anchored) attacks.push(u.attack);
    if (u) for (const ch of u.word) run.letter(ch);
  }
  return attacks;
}

test('Expedition pacing and all six schools complete without modifying classic rules', () => {
  assert.equal(new Run().duration, 90);
  for (let i=0; i<schools.length; i++) {
    const run = new Expedition(1, 42, undefined, 0, i);
    clearArena(run);
    assert.equal(run.state, 'clear');
    assert.ok(run.reward && run.elite && run.fallen);
    assert.ok(Math.abs(run.elapsed-60) < .02);
    run.advance(0);
    assert.equal(run.school, i);
    assert.equal(run.duration, 60);
    assert.ok(run.has('Stormglass'));
  }
});

test('Boss phases are deterministic and never roll adjacent duplicate attacks', () => {
  const events = [];
  const a = new Expedition(1, 881, e=>events.push(e), 2, 5);
  const attacks = clearArena(a);
  assert.deepEqual(attacks, clearArena(new Expedition(1, 881, undefined, 2, 5)));
  assert.ok(attacks.length >= 8);
  assert.ok(attacks.every((v,i)=>v !== attacks[i-1]));
  assert.ok(events.includes('awaken') && events.includes('finalPhase'));
  assert.equal(a.state, 'clear');
  const cd = a.cd(0);
  assert.equal(a.offers()[1].title,'Quickening');
  a.advance(1);
  a.retry();
  assert.equal(a.level,3);
  assert.equal(a.cd(0),cd*.85);
});

test('Endless loops after the last arena and resets on retry', () => {
  const run = new Expedition(1, 901, undefined, 0, 4, true);
  for (let i=0;i<10;i++) {
    clearArena(run);
    assert.ok(run.pendingRound);
    run.update(tick);
    assert.equal(run.round, i+2);
    assert.equal(run.level, (i+1)%10);
  }
  assert.ok(run.score>0 && run.diff.pace<1);
  run.retry();
  assert.deepEqual([run.round,run.level,run.score,run.diff.pace],[1,0,0,1]);
});

test('Grace protects once and a nearby shielder blocks one hit', () => {
  const run = new Expedition(0, 987, undefined, 0, 3);
  run.streak = 5;
  run.miss();
  assert.equal(run.streak,5);
  run.miss();
  assert.equal(run.streak,0);
  const [guard,target] = run.units;
  run.assignRole(guard,'Shielder');
  guard.x=target.x;
  guard.y=target.y;
  run.hit(target);
  assert.ok(target.live);
  run.hit(target);
  assert.ok(!target.live);
});

test('Challenge boundaries and high score splits stay local and period-specific', () => {
  const sunday = Date.UTC(2026,11,20,23,59,59);
  for (const period of ['Daily','Weekly']) {
    const race = challenge(period,sunday);
    assert.notEqual(race.id,challenge(period,sunday+1000).id);
    assert.equal(race.id,challenge(period,sunday-1000).id);
    const run = new Expedition(1,race.seed,undefined,race.level,race.school);
    clearArena(run);
    const book = journal();
    record({run,book,race,splits:[120]});
    run.score = 10;
    record({run,book,race,splits:[10]});
    assert.deepEqual(book.races[period].splits,[120]);
    assert.deepEqual(book.arenas,[race.level]);
  }
});
