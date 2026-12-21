import { clamp, smooth, mix, sin, cos, PI, TAU, rng } from '../../engine/math.js';
import { add, rotX, rotY, rotZ, lathe, render, rgb } from './mesh.js';
import { bossScene, bossSound } from './boss-scene.js';
import { chainTime } from './reactions.js';
import { castCamera, strikeTime } from './choreography.js';
import { wizard } from './wizard.js';
import { fern, rime, glacier } from './frostbite.js';
import { captureEnemies, incoming, worldfall } from './cast-targets.js';
import { Painter } from '../paint.js';

const palette = [
  ['#78eaff','#627bff'], ['#dcfaff','#5795ff'], ['#83ffd4','#17a5bf'],
  ['#ffda76','#ee8230'], ['#ffcd83','#626aff']
];
const random = rng(5588);
const dust = Array.from({length:1500}, () => ({
  a: random()*TAU, r: random(), h: random()-.5, k: random(), z: random()
}));
const ramp = (t,a,b) => smooth((t-a)/(b-a));
const light = '#fff7e3';
const shard = lathe([[0,1],[.29,.14],[0,-.38]],5,'#94caff',1,(_,j)=>j===2);
const rock = lathe([[.12,.62],[.63,.18],[.49,-.31],[.21,-.52]],5,'#281f31');

// Tilt a 3D orbit around the core, then project with a moving focal distance.
function orbit(view,angle,radius,height=0,point=[]) {
  const x=radius*cos(angle), z=radius*sin(angle);
  const y=z*view.pitch+height, k=view.focal/(view.focal-z);
  point[0]=view.x+k*(x*view.c-y*view.s);
  point[1]=view.y+k*(y*view.c+x*view.s);
  point[2]=k;
  return point;
}

function disc(p,v,t,color,edge,count) {
  const c=p.c;
  const start=[], end=[];
  c.save();
  c.globalCompositeOperation='lighter';
  for (let j=0;j<3;j++) {
    c.beginPath();
    for(let i=j;i<count;i+=3) {
      const d=dust[i], r=v.r*(.14+.87*d.r);
      const a=d.a+t*(4+2*d.z)/(d.r+.4);
      const h=d.h*(8+v.r*.102)*(1+d.r);
      orbit(v,a,r,h,start);
      orbit(v,a+.009+d.k*.041,r,h,end);
      c.moveTo(start[0],start[1]); c.lineTo(end[0],end[1]);
      if (i%49===0) p.glow(start[0],start[1],15*start[2],j===1?color:edge,.88);
    }
    c.lineWidth=[1.1,1.7,2][j];
    c.strokeStyle=[light+'d5',color+'aa',edge+'ba'][j];
    c.stroke();
  }
  c.restore();
}

function halo(p,v,r,col,width,offset=0) {
  const points=[];
  for(let j=0;j<=64;j++) {
    const [x,y]=orbit(v,j*TAU/64,r,offset);
    points.push(x,y);
  }
  p.line(points,col,width);
}

function spell(p,id,v,t,col,edge,charge,burst) {
  const {x,y,r}=v, radius=r*.178;
  const intensity=p.detail && !p.opts.subtle ? 1 : .52;
  p.glow(x,y,r*1.27,edge,.63,.55);
  for(let i=0;i<20;i++){
    const [a,b]=orbit(v,i*TAU/20+t*4,r*(.33+.6*dust[i].r));
    p.glow(a,b,r*.29,i%3?edge:col,.38,.56);
  }
  disc(p,v,t,col,edge,Math.floor((id===4?1500:570)*intensity));
  p.glow(x,y,r*.6,col,.94);
  if(id===0) {
    // Segmented lightning seeks three orbiting nodes.
    for (let n=0;n<3;n++) {
      const [a,b]=orbit(v,n*TAU/3+t*4,r*.76,cos(n*2+t*5)*175*charge);
      const path=[x,y];
      for(let j=1;j<15;j++) {
        const k=j/15, d=sin(PI*k)*36;
        path.push(mix(x,a,k)+d*sin(j*14+t*97),mix(y,b,k)+d*cos(j*7+t*91));
      }
      path.push(a,b);
      p.line(path,edge+'a1',18); p.line(path,col,7); p.line(path,light,2.5);
      p.glow(a,b,96,col,.97); p.star(a,b,27,light,t*9);
    }
  } else if(id===1) {
    const parts=[];
    for (let i=0;i<12;i++) {
      const angle=i*PI/6+t*1.3;
      parts.push([shard,q=>rotY(rotZ(add(q,[0,.92,0]),angle),sin(t*7)*.55)]);
    }
    render(p,parts,{x,y,w:r*.212,F:4,pitch:.17,hot:rgb(col),glow:1});
    p.glow(x,y,r*.24,light,.94);
    fern(p,x,y,r*.29,t*1.3);
    halo(p,v,r*.49,'#a4edffbb',2.4);
  } else if(id===2) {
    for (let i=0;i<8;i++) {
      const f=(i/8+t*2)%1;
      const ring={...v,x:x+sin(f*6+t*14)*58*charge};
      halo(p,ring,r*(.19+f*.58),i%2?col:light,2+3*f,(.51-f)*r*.81);
    }
  } else if(id===3) {
    // A spherical cage of rotating, intersecting meridians.
    const R=r*.43;
    p.oval(x,y,R,R,'#fda8322b');
    for(let i=0;i<6;i++) {
      p.oval(x,y,Math.abs(cos(i*PI/6+t*3))*R,R,col+'ab',3,0,TAU,t*.56);
    }
    p.ring(x,y,R,light,4);
    p.icon('ward',x,y,R*1.2,light,1.5);
  } else {
    p.glow(x,y,radius*2.8,light,1);
    p.ring(x,y,radius+3,col,10);
    p.oval(x,y,radius,radius,'#03020b');
    p.ring(x,y,radius,light,3.2);
    for(let i=0;i<14;i++){
      const a=i*.107;
      p.oval(x,y,radius*(1.04+a*.27),radius*(1.04+a*.08),i%2?'#fff3d570':'#ff9e615c',2.7,PI+.1,TAU-.1,Math.atan2(v.s,v.c));
    }
    for(const k of [1.2,1.65,2.15]) halo(p,v,radius*k,light+'b0',2);
    p.glow(x,y,radius*3.3,'#ff9758',.59,.048);
  }
  if (id===4 && burst<.35) {
    const parts=[];
    for(let i=0;i<9;i++){
      const d=dust[i], a=d.a+t*4;
      const centre=[cos(a)*(8+d.r*4),d.h*7,sin(a)*3];
      const size=ramp(Math.hypot(centre[0],centre[1]),5.1,6.7);
      if(size) parts.push([rock,q=>add(centre,rotZ(rotX(q,t*7+i),a).map(n=>n*size))]);
    }
    render(p,parts,{x,y,w:r*.036,F:8,pitch:.14,rim:rgb(col)});
  }
}

function detonate(p,t,col,edge) {
  const r=1150*Math.pow(t,.72), fade=1-t;
  p.glow(800,340,160+r,edge,.61);
  for(let i=0;i<(p.detail?55:25);i++){
    const d=dust[i], a=d.a+t*.43, k=r*(.26+.62*d.r);
    p.glow(800+cos(a)*k,355+sin(a)*k*.62,34+d.z*184,
      d.r<.52?col:edge,fade*(.29+d.k*.77)*ramp(t,0,.19));
  }
  p.glow(800,360,180+r*.34,col,fade);
  p.glow(800,345,1050,light,fade,.024);
  p.oval(800,580,r,r*.2,col,7*fade);
  const debris=[];
  for(let i=0;i<13;i++) {
    const d=dust[i], angle=i*2.4+d.h;
    const centre=[cos(angle)*r*(.28+d.r*.65), sin(angle)*r*(.19+d.z*.46)-280*t*t,d.h*430];
    debris.push([rock,q=>add(centre,rotZ(rotX(q,t*14),angle+t*11).map(k=>k*(9+d.k*27)))]);
  }
  render(p,debris,{x:800,y:336,w:1,F:1100,pitch:0,rim:rgb(col)});
  for(let i=0;i<(p.detail?150:65);i++){
    const d=dust[i], a=d.a, k=(.45+d.r)*r;
    const x=cos(a)*k, y=sin(a)*k*.7;
    p.line([800+x*.76,350+y*.76,800+x,350+y],i%2?light:col,.6+d.k);
  }
}

function scene(p,s,t,view) {
  const id=s.id;
  const [col,edge]=palette[id], c=p.c;
  const pull=ramp(t,.04,.49), collapse=ramp(t,id===4 ? .642 : .58,.69);
  const burst=ramp(t,.68,1), charge=ramp(t,.04,.51)*(1-.92*collapse);
  const tilt=-.47+.38*pull+.09*sin(t*10)-.29*view.yaw;
  const v={x:879-79*pull-71*view.yaw,y:336-55*pull+51*view.pitch,r:30+595*charge,
    pitch:.26+.13*sin(t*7)+.27*view.pitch,c:cos(tilt),s:sin(tilt),focal:1550+440*pull};
  p.rect(0,0,1600,900,p.linear(0,0,0,900,'#02030b','#09091b','#251733','#030514'));
  p.glow(800,578,1040,col,.44,.044);
  for(let i=0;i<340;i++){
    const d=dust[i], z=.22+d.z+t*.32;
    const x=800+((d.r-.5)*1390-182*view.yaw)/z, y=303+(510*d.h+93*view.pitch)/z;
    if(y<573) p.rect(x,y,1.4/z,1.4/z,i%4?'#cfe1ff9a':light);
  }
  if(t<.69) {
    p.glow(v.x,v.y,235,col,.8);
    p.star(v.x,v.y,75*(1-pull)+8,light,t*4);
    if(t>.035) p.fade(ramp(t,.035,.22),()=>spell(p,id,v,t,col,edge,charge,burst));
  }
  if(t>.68 && id!==4 && id!==1) p.fade(1-ramp(t,.88,1),()=>detonate(p,burst,col,edge));
  // Mirror the sky on a rippled plane, preserving perspective at the horizon.
  c.save();
  c.translate(0,1160); c.scale(1,-1);
  c.globalAlpha=.34;
  const sheet=c.canvas;
  c.drawImage(sheet,0,sheet.height*260/900,sheet.width,sheet.height*320/900,0,260,1600,320);
  c.restore();
  p.rect(0,580,1600,320,p.linear(0,580,0,900,'#04051525','#030414bd'));
  for(let i=0;i<68;i++){
    const d=dust[i], f=d.r**2;
    p.rect(800+1120*d.h+sin(t*8+i)*12,581+f*318,9+f*88,1+i%2,col+'45');
  }
  if(id===4) p.fade(ramp(t,.01,.19),()=>worldfall(p,t));
  if(id===1) {
    glacier(p,t);
    if (t>.68) {
      const spread=ramp(t,.68,.94);
      p.fade(1-spread,()=>{
        p.glow(800,340,420+spread*420,'#9feaff',.95);
        fern(p,800,340,225+650*spread,.8);
      });
    }
  }
  incoming(p,s,t,v,view);
  if(id===4 && t>.68) p.fade(1-ramp(t,.88,1),()=>detonate(p,burst,col,edge));
  if(id===1) rime(p,t,ramp(t,.23,.64));
  wizard(p,t,col,s,view,v);
  if (!p.opts.subtle) p.fade(.33*(1-ramp(t,.69,.76))*ramp(t,.67,.69),()=>p.rect(0,0,1600,900,light));
  p.vignette(.61);
}

export function beginCast(g,id) {
  if (g.opts.cinematics===false || g.opts.low || g.passive) return false;
  const compact=!!(g.ranked || g.duel || g.race);
  const duration=compact ? 1.06 : [1.8,2.45,1.9,1.92,3.35][id];
  g.cinema={id,compact,duration,age:0,look:{skin:g.book.skin,staff:g.book.staff,familiar:g.book.familiar},level:g.run.level,enemies:captureEnemies(g.run,id)};
  if (!compact) g.sound.cue('gather',id);
  return !compact;
}

export function advanceCast(g,dt) {
  const s=g.cinema;
  if (!s) return dt;
  if (s.exit != null) {
    s.exit+=dt;
    if (s.exit>=.16) g.cinema=null;
    return dt;
  }
  const before=s.age;
  s.age+=dt;
  if(s.age>=s.duration) g.cinema=null;
  if(s.compact) return dt;
  if(s.boss) bossSound(g,s,before/s.duration,s.age/s.duration);
  if(s.id===0) {
    for(let i=0;i<Math.min(3,s.enemies.length);i++) {
      const contact=s.duration*chainTime(i);
      if(before<contact && s.age>=contact) g.sound.cue('zap');
    }
  }
  // Keep the ice shell intact across the dissolve back to the live wave.
  if(s.id===1 && before<s.duration*.81 && s.age>=s.duration*.81) g.frostAge=.34;
  if(!s.boss && !s.released && s.age>=s.duration*strikeTime[s.id]) {
    s.released=true;
    g.sound.cue('skill',s.id);
  }
  // Hold local combat while the arena is hidden. The last fifth overlaps
  // live arena effects, with no time deducted for frames behind the cut.
  return Math.min(dt, Math.max(0,s.age-Math.max(before,s.duration*.81)));
}

export function drawCast(g) {
  const s=g.cinema;
  if (!s) return;
  // A stage-ending finale fades to dark itself and hands straight over to the results.
  const t=clamp(s.age/s.duration), alpha=ramp(t,0,.115)*(s.ending ? 1 : 1-ramp(t,.81,1));
  const size=s.compact ? 416 : Math.max(640,Math.min(1120,g.canvas?.width || 1120));
  if (!g.castLayer || g.castLayer.c.canvas.width!==size) {
    const sheet=document.createElement('canvas');
    sheet.width=size; sheet.height=size*9/16;
    g.castLayer=new Painter(sheet.getContext('2d',{alpha:false}),g.images,g.opts);
    g.castLayer.c.setTransform(size/1600,0,0,size/1600,0,0);
    s.paintedAt=null;
  }
  const p=g.castLayer;
  p.detail=s.compact ? 0 : g.detail;
  p.clock=s.age;
  // Keep rendering bounded on high-refresh displays and leave time for
  // the arena behind competitive overlays. Alpha follows every display frame.
  const interval = s.compact ? 1/24 : 1/60;
  const repaint = s.paintedAt == null || s.age-s.paintedAt >= interval-.001;
  // On a high-refresh display, the previous opaque cutaway may still cover
  // the screen. Do not composite it twice. Fades and live overlays always draw.
  const opaque = !s.compact && s.exit == null && t >= .115 && t <= .81;
  if (!repaint && opaque && s.presentedWidth === g.canvas.width && s.presentedHeight === g.canvas.height) return;
  s.presentedWidth = opaque ? g.canvas.width : null;
  s.presentedHeight = opaque ? g.canvas.height : null;
  if (repaint) {
    p.run={level:s.level};
    if(s.boss) {
      s.view={bank:0,zoom:1};
      bossScene(p,s,t);
    } else {
      s.view=castCamera(s.id,t,s.compact || g.opts.subtle);
      scene(p,s,t,s.view);
    }
    s.paintedAt=s.age;
  }
  g.fade(alpha*(1-ramp(s.exit || 0,0,.16)),()=> {
    if(s.compact) {
      g.c.drawImage(p.c.canvas,40,159,336,189);
    } else {
      // Zoom includes the overscan needed to keep all four corners covered.
      g.group(800,450,s.view.bank,s.view.zoom);
      g.c.drawImage(p.c.canvas,-800,-450,1600,900);
      g.end();
    }
  });
}
