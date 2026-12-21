import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../client/main.js';
import { SKILLS, WAVES } from '../engine/catalog.js';
import { hitPose } from '../client/animations/boss-scene.js';
import { castRig } from '../client/animations/wizard.js';
import { castCamera, strikeTime } from '../client/animations/choreography.js';
import { reaction, spiral } from '../client/animations/reactions.js';
import { drawCast } from '../client/animations/cinematic.js';
import { expire } from '../client/animations/lifetime.js';

test('effect cleanup keeps delayed particles, drawing order and live object references', () => {
  const items = [-.4, .1, .2, .5, .7, .9].map((age, i) => ({age, life: i % 2 ? .1 : .9}));
  const [delayed,,first,,second] = items;
  expire(items);
  assert.deepEqual(items, [delayed, first, second]);
  assert.equal(items[1], first);
  expire(items, .7);
  assert.deepEqual(items, [delayed, first]);
  expire(items, 0);
  assert.deepEqual(items, [delayed]);
});

test('only identical, opaque solo frames can reuse the displayed cinematic', () => {
  let draws = 0;
  const clip = {age: .5, duration: 1, paintedAt: .5, view: {bank: 0, zoom: 1}};
  const g = {
    cinema: clip, canvas: {width: 1600, height: 900},
    castLayer: {c: {canvas: {width: 1120}}},
    c: {drawImage() { draws++; }},
    group() {}, end() {}, fade(alpha, paint) { paint(); }
  };
  drawCast(g);
  clip.age += .005;
  drawCast(g);
  assert.equal(draws, 1);
  g.canvas.width = 1920;
  drawCast(g);
  assert.equal(draws, 2, 'resizing clears the visible canvas');
  clip.exit = .05;
  drawCast(g);
  drawCast(g);
  assert.equal(draws, 4, 'a skip fades into the live scene on every display frame');
  clip.compact = true;
  g.castLayer.c.canvas.width = 416;
  drawCast(g);
  drawCast(g);
  assert.equal(draws, 6, 'competitive overlays must be composited on every frame');
});

function game(opts={}) {
  const canvas = {getContext:()=>({}),setAttribute(){}};
  const g = new Game(canvas,{}, {cinematics:true, mode:0, ...opts});
  g.practice(0,0);
  g.update(3);
  g.run.charge=10;
  return g;
}

test('each gesture keeps the staff rigid and in hand, with both slams meeting the floor',()=>{
  for(const id of SKILLS.keys()) {
    for(let frame=0;frame<=100;frame++) {
      const {staff,sleeve}=castRig(id,frame/100);
      const base=staff([0,-.72,0]), tip=staff([0,.67,0]);
      const grip=sleeve(-1,[.35,.016,.04]);
      const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
      assert.ok(Math.min(base[1],tip[1])>=-1e-8);
      assert.ok(Math.abs(distance(base,tip)-1.39)<1e-8);
      assert.ok(Math.abs(distance(base,grip)+distance(grip,tip)-1.39)<1e-8);
    }
  }
  for(const id of [1,4]) {
    const height=t=>castRig(id,t).staff([0,-.72,0])[1];
    assert.ok(height(strikeTime[id]-.09)>.2);
    assert.ok(Math.abs(height(strikeTime[id]))<1e-8);
  }
});

test('camera banks cover the frame and settle for the return to play',()=>{
  for(const id of SKILLS.keys()) {
    for(let frame=0;frame<=100;frame++) {
      const t=frame/100, {bank,zoom}=castCamera(id,t);
      const coverage=Math.cos(bank)+16/9*Math.abs(Math.sin(bank));
      assert.ok(zoom>=coverage);
      assert.equal(Math.abs(castCamera(id,t,true).bank),0);
    }
    assert.equal(castCamera(id,1).zoom,1);
    assert.equal(castCamera(id,1).x,800);
  }
});

test('all successful casts start a scene from either a hotkey or the complete spell word',()=>{
  for (const [id,skill] of SKILLS.entries()) {
    for (const command of [String(id+1),skill.word]) {
      const g=game(), sounds=[];
      g.sound.cue=type=>sounds.push(type);
      for(const key of command) g.act(key);
      assert.equal(g.cinema.id,id);
      const duration=g.cinema.duration;
      g.update(duration*.77);
      assert.equal(g.tick,0);
      assert.equal(g.run.elapsed,0);
      g.update(duration*.24);
      assert.equal(g.cinema,null);
      assert.ok(Math.abs(g.run.elapsed-duration*.20)<.017);
      assert.equal(sounds.filter(name=>name==='skill').length,1);
    }
  }
});

test('typing through a scene keeps the first key, and pausing freezes the scene',()=>{
  const g=game();
  g.act('2');
  g.update(.5);
  g.pause();
  g.update(.3);
  assert.equal(g.cinema.age,.5);
  g.choose('resume');
  g.act('r');
  assert.equal(g.run.input,'r');
  g.update(.17);
  assert.equal(g.cinema,null);
  assert.ok(g.tick>0);
});

test('failed casts, reduced motion and disabled scenes keep the normal game clock',()=>{
  for(const opts of [{},{low:true},{cinematics:false}]){
    const g=game(opts);
    if(!opts.low && opts.cinematics!==false) g.run.charge=0;
    g.act('5');
    assert.equal(g.cinema,null);
    g.update(.5);
    assert.equal(g.tick,30);
  }
});

test('competitive casts never suspend the match clock or change the recorded event',()=>{
  for (const mode of ['ranked','race','duel']) {
    const g=game();
    g[mode]=mode==='duel'?{step(){},outbox:[]}:true;
    g.act('3');
    assert.ok(g.cinema.compact);
    g.update(.5);
    assert.equal(g.tick,30);
    if(mode==='ranked') assert.deepEqual(g.log,[[0,'3']]);
    if(mode==='duel') assert.deepEqual(g.duel.outbox,[[0,'3']]);
  }
});

test('Nova captures and destroys the whole expedition wave without leaving shards',()=>{
  const g=game();
  g.practice(0,0,'Expedition',3);
  g.update(3);
  const r=g.run;
  r.charge=10;
  r.units[0].role='Shielder';
  const tank=r.spawn('tank',.3,.8);
  tank.x=r.units[0].x;
  tank.y=r.units[0].y;
  r.spawn('splitter');
  r.spawn('burrower');
  r.spawn('titan');
  const ids=r.units.map(u=>u.id).sort();
  g.act('5');
  assert.equal(r.kills,ids.length);
  assert.ok(r.fallen);
  assert.ok(r.units.every(u=>!u.live));
  assert.deepEqual(g.cinema.enemies.map(e=>e.actor.id).sort(),ids);
  assert.ok(g.cinema.enemies.every(e=>e.actor.live));
  assert.equal(g.corpses.length,0);
});

test('Nova resolves every target before a colossus ends the stage, even without a scene',()=>{
  const g=game({cinematics:false});
  g.practice(2,1,'Expedition',0);
  g.update(3);
  g.update(2);
  const r=g.run;
  r.spawn('shard');
  r.charge=10;
  g.act('5');
  assert.equal(r.kills,2);
  assert.equal(r.state,'clear');
  assert.equal(r.boss.hp,0);
  assert.equal(g.cinema,null);
});

test('Frostbite keeps the selected wizard and a separate snapshot of the attacking wave',()=>{
  const g=game();
  g.book.skin=3;
  g.book.staff=2;
  g.act('2');
  assert.equal(g.cinema.look.skin,3);
  assert.equal(g.cinema.look.staff,2);
  assert.equal(g.cinema.enemies.length,g.run.units.length);
  g.cinema.enemies[0].actor.x=-1;
  assert.ok(g.run.units.every(u=>u.x>0));
  g.update(1.9);
  assert.equal(g.run.ice,3);
});

test('Chain shocks only the three actual targets, in the simulation order',()=>{
  const g=game();
  for(let i=0;i<4;i++) g.run.spawn('tank',i,.4+i*.1);
  const targets=g.run.nearest().slice(0,3).map(u=>u.id);
  const cues=[];
  g.sound.cue=type=>cues.push(type);
  g.act('1');
  const {enemies,duration}=g.cinema;
  const shocked=t=>enemies.filter(e=>reaction(e,0,t).shock>0)
    .sort((a,b)=>a.rank-b.rank).map(e=>e.actor.id);
  assert.deepEqual(shocked(.39),targets.slice(0,1));
  assert.deepEqual(shocked(.47),targets.slice(0,2));
  assert.deepEqual(shocked(.62),targets);
  g.update(duration*.62);
  assert.equal(cues.filter(c=>c==='zap').length,3);
});

test('ice arrests the stride, Gale lifts light targets and Ward rebounds without damage',()=>{
  const e={actor:{phase:1,type:'basic'},side:-1,slot:0};
  assert.equal(reaction(e,1,.74).ice,1);
  assert.equal(reaction(e,1,.74).stride,reaction(e,1,.91).stride);
  assert.ok(reaction(e,2,.76).dy<-200);
  assert.ok(reaction(e,2,.8).dx<-300);
  assert.ok(reaction(e,3,.67).repel>.9);
  assert.equal(Math.abs(reaction(e,3,.94).dx),0);
  e.actor.guardian=true;
  assert.equal(reaction(e,2,.76).dy,0);
  const g=game();
  const health=g.run.units.map(u=>u.hp);
  g.act('4');
  assert.deepEqual(g.run.units.map(u=>u.hp),health);
});

test('Nova draws both lanes into the centre before the explosion, including crowded waves',()=>{
  const v={x:801,y:278};
  for(const side of [-1,1]) for(const slot of [0,1,4,7,12]) {
    const e={actor:{},side,slot};
    const path=t=>spiral(800+side*390,600,v,side,slot,reaction(e,4,t).pull);
    assert.equal(path(0).x,800+side*390);
    assert.ok(path(.38).y<550);
    assert.equal(reaction(e,4,.675).pull,1);
    assert.equal(path(.675).x,v.x);
    assert.equal(path(.675).y,v.y);
  }
});

function bossGame(level,opts={},ranked=false) {
  const g=game(opts);
  g.practice(level,1);
  g.ranked=ranked;
  g.update(3);
  g.run.units=[];
  g.run.spawnAt=Infinity;
  g.run.elapsed=WAVES[level].intro;
  g.update(1/60);
  return g;
}

test('all ten entrances and repeat boss hits use isolated scenes with exactly one impact',()=>{
  for(const level of WAVES.keys()) {
    const g=bossGame(level);
    const boss=g.run.units.find(u=>u.guardian);
    assert.equal(g.cinema.outcome,'enter');
    assert.notEqual(g.cinema.boss,boss);
    assert.equal(g.cinema.boss.name,boss.name);
    g.update(g.cinema.duration);
    for(let attack=0;attack<2;attack++) {
      for(let i=0;i<115 && boss.jump;i++) g.update(1/60);
      assert.equal(g.landing.u,boss);
      const hp=g.run.hp;
      g.run.invuln=0;
      boss.channel=.99999;
      g.update(1/60);
      const clip=g.cinema;
      assert.equal(clip.outcome,'hit');
      assert.equal(clip.boss.signature,boss.signature);
      assert.ok(clip.lost>0);
      assert.equal(g.reaction.kind,'hit');
      assert.ok(hitPose(clip,.72).lift>0);
      const cues=[], tick=g.tick;
      g.sound.cue=name=>cues.push(name);
      g.update(clip.duration*.75);
      assert.equal(g.tick,tick);
      assert.deepEqual(cues.filter(c=>c==='hurt'||c==='slam'),['slam','hurt']);
      g.update(clip.duration*.26);
      assert.equal(g.run.hp,hp-clip.lost);
      assert.equal(g.cinema,null);
    }
  }
});

test('Ward blocks a signature, interrupts sidestep and ordinary hits only recoil in live play',()=>{
  const g=bossGame(2);
  g.update(g.cinema.duration);
  g.update(1.4);
  const boss=g.run.boss;
  g.run.barrier=1;
  boss.channel=.99999;
  g.update(1/60);
  assert.equal(g.cinema.outcome,'block');
  assert.equal(g.reaction.kind,'block');
  assert.equal(g.run.hp,10);
  g.update(g.cinema.duration);
  g.update(1);
  g.run.hit(boss);
  assert.equal(g.reaction.kind,'dodge');
  assert.equal(g.cinema,null);
  const ordinary=game();
  const u=ordinary.run.units[0];
  u.r=.15;
  ordinary.update(1/60);
  assert.equal(ordinary.reaction.kind,'hit');
  assert.equal(ordinary.cinema,null);
});

test('boss scenes can be skipped, respect motion preferences and never freeze ranked play',()=>{
  for(const opts of [{low:true},{cinematics:false}]) assert.equal(bossGame(2,opts).cinema,null);
  const ranked=bossGame(2,{},true);
  assert.ok(ranked.cinema.compact);
  ranked.update(.5);
  assert.equal(ranked.tick,31);
  const g=bossGame(0);
  const key=g.run.units[0].word[0];
  g.act(key);
  assert.equal(g.run.input,key);
  g.update(.18);
  assert.equal(g.cinema,null);
});

test('felling a boss plays its finale; a stage-ending one goes straight to the results',()=>{
  // Colossus: the kill ends the stage, so the full finale plays and the old arena is never shown again.
  const g=bossGame(2);
  g.update(g.cinema.duration);
  const boss=g.run.boss;
  g.run.hit(boss,999);
  assert.equal(g.run.state,'clear');
  const clip=g.cinema;
  assert.equal(clip.outcome,'defeat');
  assert.ok(clip.ending && !clip.compact);
  g.act(boss.word?.[0] || 'a');
  assert.equal(clip.exit,undefined,'the finishing keys must not skip the finale');
  g.update(clip.duration*.5);
  assert.equal(g.screen,'play');
  g.update(clip.duration*.6);
  assert.equal(g.screen,'result');
  // A walking guardian falls mid-stage: a shorter finale, then the fight goes on.
  const w=bossGame(0);
  w.update(w.cinema.duration);
  w.run.hit(w.run.units.find(u=>u.guardian),999);
  assert.equal(w.cinema.outcome,'defeat');
  assert.ok(!w.cinema.ending);
  w.update(w.cinema.duration+.1);
  assert.equal(w.cinema,null);
  assert.equal(w.screen,'play');
  // Ranked runs are already scored, so they keep the full scene too.
  const r=bossGame(2,{},true);
  r.update(r.cinema.duration);
  r.run.hit(r.run.boss,999);
  assert.ok(!r.cinema.compact);
});
