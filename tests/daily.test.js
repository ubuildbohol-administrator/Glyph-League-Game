import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, blend } from '../client/main.js';
import { WAVES } from '../engine/catalog.js';
import { dailyNumber, markStreak, shareText, untilReset } from '../client/records.js';
import { nearMiss } from '../client/screens.js';
import { medals } from '../client/medals.js';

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

test('drawing blends foes between simulation steps and restores the true state',()=>{
  const walker={x:100,y:200,r:.5,age:1,walk:1,channel:.2,prev:[90,190,.6,.9,.9,.1]};
  const jumper={x:900,y:200,r:.5,age:1,walk:1,channel:0,prev:[100,200,.5,.9,.9,.98]};
  const run={units:[walker,jumper],elapsed:10,prevElapsed:9.9};
  const restore=blend(run,.5);
  assert.deepEqual([walker.x,walker.y,walker.r],[95,195,.55]);
  assert.ok(Math.abs(walker.channel-.15)<1e-9);
  assert.equal(jumper.x,900,'a teleport snaps instead of sliding across the arena');
  assert.equal(jumper.channel,0,'a charge that just fired does not sweep backwards');
  assert.ok(Math.abs(run.elapsed-9.95)<1e-9);
  restore();
  assert.deepEqual([walker.x,walker.y,walker.r,walker.channel,run.elapsed],[100,200,.5,.2,10]);
});

test('medals follow the run, and the best one leads the card',()=>{
  const g=game();
  const r=g.run;
  Object.assign(r,{correct:600,keys:610,seconds:60,kills:41,bestChain:23,words:52,attacks:41,level:2,fallen:false,state:'lost'});
  const {stats,earned,headline}=medals(r);
  assert.equal(stats.wpm,120);
  assert.equal(stats.bosses,2,'two cleared arenas means two guardians felled');
  assert.equal(stats.spells,11);
  assert.equal(headline.title,'Lightning Scribe');
  assert.equal(headline.tier,3);
  const tiers=Object.fromEntries(earned.map(m=>[m.name,m.tier]));
  assert.deepEqual(tiers,{Quicksilver:3,'True Aim':2,Chainweaver:2,'Horde Breaker':2,Spellweaver:2,'Guardian Slayer':1,Delver:1});
  assert.ok(!('Untouched' in tiers),'a lost run is never untouched');
  Object.assign(r,{correct:0,keys:0,kills:0,bestChain:0,words:0,attacks:0,level:0});
  assert.equal(medals(r).headline.title,'Brave Apprentice');
});
