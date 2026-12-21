import { clamp, sin, cos, smooth, PI, TAU, mix } from '../../engine/math.js';
import { STAGES, ATTACKS } from '../../engine/catalog.js';
import { drawColossus } from './colossus.js';
import { drawMonster } from './monsters.js';
import { wizard } from './wizard.js';
import { debris, signature } from './signatures.js';
import { impactFloor } from './quake.js';
import { castPose } from './choreography.js';

const ramp=(t,a,b)=>smooth((t-a)/(b-a));
const pulse=(t,a,b,c)=>ramp(t,a,b)-ramp(t,b,c);
const ivory='#fff5dd';
const landing=.405, contact=.64;

// Only outcomes reported by the simulation can start a strike. Never
// predict damage during a channel that the player could still interrupt.
export function beginBossScene(g,u,outcome,lost=0) {
  // The share card poses the last guardian faced, even when cutscenes are off.
  if(u.guardian) g.lastBoss=u;
  if(!u.guardian || g.opts.low || g.opts.cinematics===false || g.passive) return false;
  const defeat=outcome==='defeat', ending=defeat && g.run.state!=='active';
  // The run is already scored when the boss falls, so only a duel keeps the finale small.
  const compact=!!(g.duel || (!defeat && (g.ranked || g.race)));
  const entrance=outcome==='enter';
  g.finale=ending && !compact;
  const {skin,staff,familiar}=g.book;
  g.cinema={
    id:-1,age:0,level:g.run.level,compact,outcome,lost,look:{skin,staff,familiar},
    duration:compact ? 1.12 : entrance ? 2.36 : defeat ? (ending ? FINALE : FINALE*.7) : 1.76,
    ending,
    boss:{...u,jump:null,poseCache:null,baked:null,fx3d:null,fxFrozenAt:null,fxp:0,fxFlash:0},
    fatal:outcome==='hit' && g.run.hp<=0
  };
  return !compact;
}

export function bossSound(g,s,before,t) {
  if(s.outcome==='defeat') {
    const a=before*s.duration/FINALE, b=t*s.duration/FINALE;
    if(a<.03 && b>=.03) g.sound.cue('gather',4);
    if(a<BLOW && b>=BLOW) {
      g.sound.cue('thunder');
      g.sound.cue('skill',4);
    }
    if(a<.48 && b>=.48) g.sound.cue('impact');
    return;
  }
  if(s.outcome!=='enter' && before<.095 && t>=.095) g.sound.cue('leap');
  if(before<landing && t>=landing) g.sound.cue('slam',s.level);
  if(before<contact && t>=contact && s.outcome!=='enter') {
    if(s.outcome==='block') g.sound.cue('reflect');
    else {
      g.sound.cue('thunder');
      g.sound.cue('hurt');
    }
  }
}

export function sky(p,stage,t,col) {
  p.rect(0,0,1600,900,'#030412');
  const w=1740+95*t;
  p.fade(.47,()=>p.c.drawImage(p.images[stage.key],800-w/2,-59,w,w*9/16));
  p.rect(0,0,1600,900,p.linear(0,0,0,900,'#02011075','#080617bf','#05051960','#01020a'));
  p.glow(800,518,1090,col,.46,.16);
  for(let i=0;i<(p.detail?90:38);i++) {
    const d=1+sin(i*79), y=900-((i*137+t*(148+74*d))%900);
    const x=(i*221)%1600+sin(i+t*3)*38;
    p.line([x,y,x+3*d,y+8*d],i%3?col+'99':ivory,1+d);
  }
}

function portal(p,x,y,r,t,col) {
  p.glow(x,y,r*1.86,col,.72);
  p.oval(x,y,r,r,'#040216d6');
  for(let n=0;n<3;n++) {
    const d=r*(1-n*.064);
    p.ring(x,y,d,col+'85',2);
    for(let i=0;i<9;i++) {
      const a=i*TAU/9+t*(n===1?-1:1)+.14*n;
      p.oval(x,y,d,d,n===1?ivory:col,3,a,a+.44);
      if(n===0) {
        p.group(x+cos(a)*r,y+sin(a)*r,a);
        p.diamond(0,0,22,8,col);
        p.end();
      }
    }
  }
  for(let i=0;i<27;i++) {
    const a=i*TAU/27+t;
    p.line([x+cos(a)*r*.69,y+sin(a)*r*.69,x+cos(a)*r*.84,y+sin(a)*r*.84],col+'8c',2);
  }
}

export function guardian(p,s,t,x,feet,size,raise,slam,twist) {
  const u=s.boss, col=u.signature.color;
  size*=u.anchored?1.055:.82;
  p.glow(x,feet-size*.56,size*.93,col,.66);
  const stagger=s.outcome==='block'?pulse(t,.64,.74,.98):0;
  const lean=.19*slam-.22*stagger;
  p.group(x,feet,lean*.42,1+.1*slam,1-.14*slam);
  if(u.anchored) {
    u.x=0;
    u.y=-size*.46-64;
    u.size=size;
    u.fxTurn=twist;
    u.fxRaise=raise*.67;
    u.roar=raise*.77;
    u.channel=raise*.68;
    u.swing=slam;
    u.stagger=stagger;
    drawColossus(p,u);
  } else {
    u.x=800; u.y=450;
    u.walk=s.age;
    drawMonster(p,u,0,-size*.37,size,{
      raise,yaw:twist,bend:lean,shadow:false,flash:stagger*.4
    });
  }
  p.end();
}

function entrance(p,s,t,col) {
  const rise=ramp(t,.04,.37), drop=ramp(t,.28,landing);
  const hit=pulse(t,.38,.437,.62), roar=pulse(t,.44,.65,.96);
  const size=255+190*rise+54*roar;
  const feet=622-82*rise+82*drop;
  portal(p,800,359,92+226*rise,t,col);
  p.oval(800,617,290,52,'#030211b8');
  if(t>landing) p.fade(1,()=>impactFloor(p,{x:800,y:609,col},(t-landing)*1.44));
  p.fade(ramp(t,.09,.22),()=>guardian(p,s,t,800,feet,size,.63*(rise-drop)+.82*roar,hit,
    -.86*(1-rise)+.17*sin(t*7)));
  debris(p,800,615,(t-landing)*2.44,col,1.06);
  if(t>landing) p.glow(800,608,774,col,1-ramp(t,landing,.62),.049);
}

export function hitPose(s,t) {
  const block=s.outcome==='block', strength=clamp(.6+s.lost*.22);
  const hit=pulse(t,contact,.722,.91), brace=ramp(t,.28,.57)-ramp(t,.74,.98);
  const recoil=block ? hit*.17 : hit*strength;
  const fall=s.fatal ? ramp(t,.748,.93) : pulse(t,.745,.825,.982);
  const lift=s.level===5 && !block ? .4*pulse(t,.46,.66,.82) : 0;
  return {
    turn:-.47+.24*recoil, bend:.18*brace-.48*recoil+.58*fall, nod:-.2*recoil+.19*fall,
    lean:.12*brace-.56*recoil, lift:lift+.28*recoil-.11*fall, step:brace,
    arm:-.4+.63*brace-.8*recoil, reach:.3+.4*brace, free:-.7+1.06*brace+.52*recoil,
    palm:.34+.41*brace, roll:.26-.46*brace+1.14*recoil, pitch:.17+.24*recoil
  };
}

function attack(p,s,t,col) {
  const u=s.boss;
  const wind=ramp(t,.02,.239), strike=ramp(t,.285,landing);
  const leap=sin(PI*ramp(t,.094,landing));
  const slam=pulse(t,.34,.424,.63), hit=pulse(t,contact,.68,.81);
  const reach=ramp(t,landing,contact);
  const block=s.outcome==='block';
  const rush=pulse(t,.18,landing,.66);
  const y=622, x=359+104*strike+[0,166,-60,85,26,-52,38,134,0,105][s.level]*rush;
  const height=[110,86,59,85,96,60,108,89,63,86][s.level];
  const turn=[.2,.87,.36,-.41,.62,-.38,-.47,1.04,.43,-.79][s.level];
  const size=383-63*leap+32*wind;
  const breath=pulse(t,.24,.5,.71);
  const sweep=pulse(t,.32,.43,.58);
  const gesture=[
    wind-strike, wind-strike-.41*sweep, breath, wind-strike+.56*sweep,
    wind-strike+.48*pulse(t,.44,.55,.66), breath*.84,
    wind-strike+.4*breath, wind-strike-.51*sweep, wind*(1-reach), breath*1.1
  ][s.level];
  const target=block?1035:1162;
  const knock=block?15:s.fatal?119:96;
  const wx=1162+knock*(ramp(t,contact,.766)-(s.fatal?0:ramp(t,.804,1)));
  p.oval(x,y,188-70*leap,35,'#01010ebf');
  p.fade(.7*wind,()=>portal(p,x,398,173+69*leap,t,col));
  if(t>=landing) p.fade(1,()=>impactFloor(p,{x,y,col},(t-landing)*1.6));
  const swing=(s.level===1 || s.level===7) ? .74*sweep : 0;
  guardian(p,s,t,x,y-height*leap,size,gesture,slam,.39+turn*(strike-wind)+swing);
  // Carry the actual colossus attack into its arena-specific finishing move.
  if(u.anchored && t>.27 && t<.72) {
    const flight=ramp(t,.27,contact);
    p.fade(1-ramp(t,contact,.72),()=>{
      for(let j=0;j<5;j++) {
        const f=clamp(flight*1.3-j*.074);
        let a=mix(x,target,f), b=mix(354,530,f)-(89+25*j)*sin(PI*f);
        if(u.attack==='meteor') {
          a=target-235+j*88+117*(1-f);
          b=-50+f*673;
        }
        if(u.attack==='tide') {
          p.oval(a,548,92,156,col,6,PI*1.49,PI*2.5,-.26);
        } else {
          const dx=u.attack==='meteor'?29:-58;
          const dy=u.attack==='meteor'?-138:-42;
          p.line([a+dx,b+dy,a,b],col+'66',20);
          p.line([a+dx*.72,b+dy*.72,a,b],col,5);
          p.glow(a,b,63,col,.97);
          p.star(a,b,19,ivory,j+t*8);
        }
      }
    });
  }
  debris(p,x,y,(t-landing)*2.9,col);
  if(t>landing) p.fade(1-ramp(t,.73,.96),()=>signature(p,s,t,x,y,target,637,reach));
  const pose=hitPose(s,t);
  wizard(p,t,block?'#7ffbe3':col,s,{
    x:wx,y:643,w:220+33*ramp(t,.37,.63),pitch:-.04,yaw:-.13,focal:4.4,pose,
    flash:!block && !p.opts.subtle ? .66*hit : 0
  });
  if(block) {
    const k=ramp(t,.29,.55)-ramp(t,.82,.97);
    p.glow(wx,544,266,'#64f7f0',.49*k);
    p.oval(wx,548,171*k,199*k,'#58ffcc26');
    p.oval(wx,548,171*k,199*k,'#96ffee',4);
    p.icon('ward',wx-133,551,86*k,ivory,2);
  }
  if(t>=contact) {
    const burst=ramp(t,contact,.877), c=block?'#8effeb':'#ff9763';
    p.fade(1-burst,()=>{
      p.glow(target,554,263,c,.87);
      p.glow(target,554,620,c,.92,.066);
      p.ring(target,554,18+198*burst,c,5);
      for(let j=0;j<23;j++) {
        const a=2.4*j, r=(193+92*sin(j*7))*burst;
        const dx=cos(a)*r,dy=sin(a)*r;
        p.line([target+dx*.56,554+dy*.56,target+dx,554+dy],ivory,2);
      }
    });
    debris(p,target,642,(t-contact)*3,col,.64);
  }
}

// The killing blow, timed in fractions of the full five seconds. A guardian that falls
// mid-stage gets the first 70%; the last boss of a stage also gets the road to the next arena.
const FINALE=5, BLOW=.28;
function finale(p,s,f) {
  const u=s.boss, col=u.signature.color, stage=STAGES[s.level];
  const motion=p.opts.steady || p.opts.subtle ? 0 : 1;
  const charge=ramp(f,.03,BLOW), strike=pulse(f,.27,.3,.42);
  const k=ramp(f,.3,.5), gone=ramp(f,.4,.54), burst=ramp(f,.48,.66);
  const bx=1085, feet=655, chest=feet-250;
  const zoom=1+motion*(.075*charge*(1-ramp(f,.3,.6))+.1*strike);
  p.group(800+motion*34*strike*sin(f*170),450,motion*.028*strike*sin(f*90),zoom);
  p.c.translate(-800,-450);
  sky(p,stage,f,col);
  p.oval(bx,feet,250,46,'#01010ebf');
  // Each guardian is undone by its own signature power, turned back on it.
  if(f>BLOW) p.fade(1-ramp(f,.56,.66),()=>signature(p,s,mix(.45,.75,k),bx+340,feet-24,bx,feet,k));
  if(gone<1) p.fade(1-gone,()=>guardian(p,s,f,bx,feet+70*gone,430-90*gone,
    .85*charge*(1-k)+.6*strike,strike,-.3+.3*sin(f*44)*k));
  p.glow(bx,chest,340,ivory,.9*strike);
  const [gx,gy]=wizard(p,f,col,s,{x:430,y:705,w:300,pitch:-.05,yaw:.55,focal:4.6,
    pose:castPose(4,clamp(f/BLOW*.648)),flash:0});
  // Light streams into the staff, then leaves it as one lance.
  if(f<BLOW) {
    for(let i=0;i<(p.detail?18:9);i++) {
      const a=i*2.39+f*6, r=270*(1-((f*3+i*.13)%1));
      p.line([gx+cos(a)*r,gy+sin(a)*r,gx+cos(a)*(r+34),gy+sin(a)*(r+34)],col,2.5);
    }
    p.glow(gx,gy,90+230*charge,col,.5+.4*charge);
  }
  if(strike>0) p.fade(strike,()=>{
    p.line([gx,gy,bx,chest],col+'55',110);
    p.line([gx,gy,bx,chest],col,34);
    p.line([gx,gy,bx,chest],ivory,10);
    p.glow(bx,chest,430,col,.95);
    p.glow(bx,chest,760,col,.9,.05);
    p.ring(bx,chest,40+430*ramp(f,BLOW,.42),col,6);
  });
  debris(p,bx,feet,(f-.48)*2.2,col,1.3);
  if(burst>0 && burst<1) p.fade(1-burst,()=>{
    p.glow(bx,feet-200,900*burst,col,.9);
    p.ring(bx,feet-120,60+700*burst,ivory,4);
  });
  p.end();
  if(!p.opts.subtle) p.fade(.55*pulse(f,.27,.285,.36)+.35*pulse(f,.47,.5,.6),()=>p.rect(0,0,1600,900,'#fff6e2'));
  p.vignette(.71);
  const next=s.ending ? STAGES[s.level+1] : null, swap=s.ending ? ramp(f,.72,.84) : 0;
  const bars=46*(ramp(f,0,.1)-ramp(f,.72,.8)*(s.ending?1:0));
  p.rect(0,0,1600,bars,'#020309');
  p.rect(0,900-bars,1600,bars,'#020309');
  title(p,ramp(f,.5,.58)*(1-ramp(f,.72,.78)*(s.ending?1:0)),col,
    (stage.numeral+'  /  '+u.name).toUpperCase(),'VANQUISHED');
  if(!s.ending) return;
  // Dissolve into the next arena, name it, then go dark for the results.
  if(swap) p.fade(swap,()=>{
    sky(p,next || stage,f,next?.tint || col);
    p.vignette(.6);
  });
  title(p,ramp(f,.8,.88)*(1-ramp(f,.93,.98)),next?.tint || col,
    next ? 'NEXT ARENA  /  LEVEL '+next.numeral : 'THE FINAL ARENA IS CLEARED',
    (next ? next.name : 'Eclipse Shattered').toUpperCase());
  p.fade(ramp(f,.93,1),()=>p.rect(0,0,1600,900,'#030819'));
}

function title(p,reveal,col,label,name,size=73) {
  if(reveal<=0) return;
  p.fade(reveal,()=>{
    p.rect(0,641,1600,210,p.linear(0,641,0,851,'#03041100','#040413da','#020309'));
    const y=778+17*(1-reveal);
    p.text(label,800,y-63,23,col,'JostBold','center',4);
    p.text(name,800,y,size,ivory,'Crown','center',3);
    const dx=40+303*reveal;
    for(const side of [-1,1]) {
      p.line([800+side*18,y+52,800+dx*side,y+52],col,1.7);
      p.diamond(800+dx*side,y+52,5,5,col);
    }
    p.diamond(800,y+52,8,8,ivory);
  });
}

export function bossScene(p,s,t) {
  if(s.outcome==='defeat') return finale(p,s,t*s.duration/FINALE);
  const intro=s.outcome==='enter', col=s.boss.signature.color, stage=STAGES[s.level];
  const motion=p.opts.steady || p.opts.subtle || s.compact ? 0 : 1;
  const arc=ramp(t,.19,.72);
  const hit=pulse(t,landing,.426,.56)+(intro?0:pulse(t,contact,.669,.78));
  const bank=motion*(intro ? .044*(1-arc):.061*(1-2*arc))*(1-ramp(t,.716,.95));
  const zoom=1+1.9*Math.abs(bank)+motion*(intro ? .106*pulse(t,.44,.694,.927):.124*pulse(t,.33,.68,.97));
  const pan=(zoom-1-1.9*Math.abs(bank))*(intro?0:253);
  p.group(800-pan,450,bank,zoom);
  p.c.translate(-800,-450);
  sky(p,stage,t,col);
  if(intro) entrance(p,s,t,col);
  else attack(p,s,t,col);
  p.end();
  if(!p.opts.subtle) p.fade(.19*hit,()=>p.rect(0,0,1600,900,col));
  p.vignette(.71);
  const bars=46*(ramp(t,0,.19)-ramp(t,.76,1));
  p.rect(0,0,1600,bars,'#020309');
  p.rect(0,900-bars,1600,bars,'#020309');
  const reveal=ramp(t,intro ? .28:.04,intro ? .48:.18);
  const title=intro?s.boss.name:s.boss.signature.name;
  const variant=ATTACKS.find(a=>a.kind===s.boss.attack)?.name;
  const label=intro?stage.numeral+'  /  '+stage.name:s.boss.name+(variant?'    /    '+variant:'');
  p.fade(reveal*(1-ramp(t,.79,.945)),()=>{
    p.rect(0,641,1600,210,p.linear(0,641,0,851,'#03041100','#040413da','#020309'));
    const y=778+17*(1-reveal), size=intro?73:62;
    p.text(label.toUpperCase(),800,y-63,23,col,'JostBold','center',4);
    p.text(title.toUpperCase(),800,y,size,ivory,'Crown','center',3);
    const dx=40+303*reveal;
    for(const side of [-1,1]) {
      p.line([800+side*18,y+52,800+dx*side,y+52],col,1.7);
      p.diamond(800+dx*side,y+52,5,5,col);
    }
    p.diamond(800,y+52,8,8,ivory);
  });
}
