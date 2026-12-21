import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../client/main.js';
import { WAVES } from '../engine/catalog.js';
import { dailyNumber, markStreak, shareText, untilReset } from '../client/records.js';
import { nearMiss } from '../client/screens.js';

function game() {
  const canvas = {getContext:()=>({}),setAttribute(){}};
  const g = new Game(canvas,{}, {cinematics:false, mode:1});
  g.practice(0,1);
  g.update(3);
  return g;
}

test('daily numbers, the reset clock and streaks follow UTC days',()=>{
  assert.equal(dailyNumber('2026-12-01'),1);
  assert.equal(dailyNumber('2026-12-21'),21);
  assert.equal(untilReset(Date.UTC(2026,11,21,23,0)),3600000);
  const book={};
  markStreak(book,'2026-12-20');
  markStreak(book,'2026-12-21');
  markStreak(book,'2026-12-21');
  assert.deepEqual(book.streak,{day:'2026-12-21',count:2});
  markStreak(book,'2026-12-23');
  assert.equal(book.streak.count,1);
});

test('the share card shows the daily number, streak and one square per arena',()=>{
  const g=game();
  g.ranked=true;
  g.ticket={day:'2026-12-21'};
  g.book.streak={day:'2026-12-21',count:3};
  g.run.level=3;
  g.run.state='lost';
  const [head,line,cells,site]=shareText(g,'https://glyph.example').split('\n');
  assert.equal(head,'Glyph Daily #21 · 🔥3');
  assert.match(line,/^Level IV · [\d,]+ pts · \d+ WPM/);
  assert.equal(cells,'🟩🟩🟩🟥⬛⬛⬛⬛⬛⬛');
  assert.equal(site,'https://glyph.example');
});

test('a loss names how close the player came',()=>{
  const g=game();
  const r=g.run;
  r.units=[{guardian:true,live:true,hp:1,name:'Ash Knight'}];
  assert.equal(nearMiss(r),'So close! Ash Knight had only 1 hit left.');
  r.units=[];
  r.elapsed=r.duration-12;
  assert.equal(nearMiss(r),'Only 12 seconds from clearing the arena.');
  r.elapsed=0;
  assert.equal(nearMiss(r),'');
});

test('practice slows down for a slow typist; ranked keeps the fixed pace',()=>{
  const slow=game();
  const r=slow.run, base=r.diff;
  Object.assign(r,{words:5,correct:60,seconds:30});   // 24 WPM
  for(let i=0;i<120;i++) slow.adapt(1/10);
  assert.ok(r.diff.travel>base.travel*1.5,'monsters take longer to arrive');
  assert.ok(r.diff.pace>base.pace*1.5,'waves spawn further apart');
  const fast=game();
  Object.assign(fast.run,{words:30,correct:600,seconds:60});   // 120 WPM
  for(let i=0;i<120;i++) fast.adapt(1/10);
  assert.ok(fast.run.diff.travel<fast.run.base.travel);
  const ranked=game();
  ranked.ranked=true;
  const fixed=ranked.run.diff;
  Object.assign(ranked.run,{words:5,correct:60,seconds:30});
  ranked.adapt(1);
  assert.equal(ranked.run.diff,fixed);
});

test('R after a loss goes straight back in, but not in the instant of the loss',()=>{
  const g=game();
  g.run.hp=0;
  g.run.finish('lost');
  g.change('outro');
  g.key({key:'r',preventDefault(){}});
  assert.equal(g.screen,'outro','a key still held from typing is ignored');
  g.since=.5;
  g.key({key:'r',preventDefault(){}});
  assert.equal(g.screen,'intro');
  assert.ok(g.introTime<=1.1);
  assert.equal(g.run.state,'active');
  assert.equal(WAVES[g.run.level],WAVES[0]);
});
