import test from 'node:test';
import assert from 'node:assert/strict';
import { signatures, MOVES } from '../engine/bosses.js';
import { Run } from '../engine/simulation.js';
import { WAVES } from '../engine/catalog.js';

const dt = 1/60;
function until(run, condition) {
  for (let i=0; i<1200 && !condition(); i++) run.update(dt);
  assert.ok(condition(), 'timed out waiting for boss');
}

function encounter(level) {
  const events = [];
  const run = new Run(1,31337,(name,u) => {
    if (name === 'slam') events.push([u.x,u.y]);
  },level);
  run.units = [];
  run.elapsed = WAVES[level].intro;
  run.update(dt);
  const boss = run.units.find(u => u.guardian);
  run.units = [boss];
  run.spawnAt = Infinity;
  run.hp = 100;
  return {run,boss,events};
}

test('all ten bosses cross lanes, freeze mid-flight and land once per cast', () => {
  assert.equal(new Set(signatures.map(s => s.name)).size,10);
  for (let i=0; i<WAVES.length; i++) {
    const {run,boss,events} = encounter(i);
    assert.equal(boss.signature,signatures[i]);
    until(run,()=>boss.jump.progress>.25);
    const snapshot = [boss.x,boss.y,boss.lift,boss.rest];
    assert.ok(boss.lift>0);
    run.ice=.5;
    for (let f=0; f<20; f++) run.update(dt);
    assert.deepEqual([boss.x,boss.y,boss.lift,boss.rest],snapshot);
    for (let j=0; j<4; j++) {
      const {x,y,fromX,fromY} = boss.jump;
      assert.ok(Math.hypot(x-fromX,y-fromY)>=490);
      until(run,()=>!boss.jump);
      assert.deepEqual(events[j],[x,y]);
      assert.equal(boss.lift,0);
      assert.ok(run.visible(boss));
      run.barrier = 20;
      until(run,()=>boss.jump);
    }
    assert.equal(run.hp,100);
    assert.equal(events.length,4);
    assert.equal(new Set(events.map(String)).size,4);
  }
});

test('a guardian word stays locked through takeoff, landing and interruption', () => {
  const {run,boss} = encounter(0);
  const word = boss.word;
  run.letter(word[0]);
  until(run,()=>boss.channel>.4);
  assert.equal(run.lock,boss);
  assert.equal(boss.word,word);
  for (const ch of word.slice(1)) run.letter(ch);
  assert.ok(boss.jump);
  assert.equal(boss.channel,0);
  assert.equal(run.timers[1],0);
  assert.equal(run.hp,100);
});

test('each unblocked signature has a distinct gameplay consequence', () => {
  for (let i=0; i<WAVES.length; i++) {
    const {run,boss} = encounter(i);
    until(run,()=>!boss.jump);
    const v = run.spawn('basic',1,1);
    run.charge=6;
    run.timers[2]=6;
    boss.channel=.99999;
    run.update(dt);
    assert.ok(run.hp<100);
    const checks = [
      run.timers[1]===3, run.charge===4, boss.rest<.6, v.r<.9,
      run.units.some(u=>u.type==='fast'), run.timers[2]>7,
      run.units.filter(u=>u.type==='shard').length===2, v.hp===2,
      run.timers[0]===5, boss.chargeTime<boss.baseCharge
    ];
    assert.ok(checks[i],boss.signature.name);
  }
});

test('every arena guardian enters with a leap, then moves its own way', () => {
  const sets = [];
  for (let i=0; i<WAVES.length; i++) {
    const {run,boss} = encounter(i);
    assert.equal(boss.jump.style,'leap');
    const styles = [];
    for (let j=0; j<3; j++) {
      until(run,()=>!boss.jump);
      run.barrier = 20;
      until(run,()=>boss.jump);
      styles.push(boss.jump.style);
      // Ground runs, teleports and sinks never leave the floor.
      if (!MOVES[boss.jump.style].air) {
        until(run,()=>boss.jump?.progress>.3);
        assert.equal(boss.lift,0);
      }
    }
    sets.push(styles.join());
  }
  assert.equal(new Set(sets).size,WAVES.length);
});
