import { sin, cos, PI, TAU, mix, smooth } from '../../engine/math.js';
import { styles, skinHues } from '../records.js';
import { castPose, strikeTime } from './choreography.js';
import { add, about, rotX, rotY, rotZ, lathe, tube, join, render, rgb } from './mesh.js';

const gold = '#eeb456';
const silk = '#c3c1ed';
const hand = lathe([[0,.07],[.07,.035],[.062,-.044],[0,-.06]],6,'#352536');
const boot = lathe([[.054,.243],[.063,.165],[.077,.14],[.061,.07],[.081,.023],[.075,0]],8,'#3f2930',1.65);
const arm = tube([[0,0,0],[.15,-.06,0],[.28,0,.035],[.32,.01,.04]],
  [.073,.057,.082,.08],7,silk);
join(arm,tube([[.29,0,.037],[.32,.01,.04]],[.086,.081],7,gold,true));
const wand = tube([[0,-.72,0],[0,.47,0]],[.014,.021],7,gold);
for (const side of [-1,1]) {
  join(wand,tube([[0,.36,0],[side*.103,.484,0],[side*.071,.57,0]],
    [.029,.021,.004],5,gold));
}
const gem = lathe([[0,.67],[.069,.5],[0,.42]],6,'#69faff',1,()=>true);
const scarf = lathe([[.17,.73],[.19,.695],[.154,.627]],10,'#ba2035');

// A ring specifies height, radius, forward depth, horizontal offset, and
// the matching left/right texels and scanline on the game's wizard atlas.
// The cloth wraps around the back while only the front arc has portrait UVs.
function garment(rings, base) {
  const m={v:[],f:[]}, uv=[], tint=[];
  const segments=12;
  for (let i=0;i<rings.length;i++) {
    const [y,r,d,offset,left,right,row]=rings[i];
    for (let j=0;j<segments;j++) {
      const a=j*TAU/segments-PI/2, s=sin(a);
      m.v.push([offset+r*s,y,d*cos(a)]);
      uv.push([left+(s+1)*.5*(right-left),row]);
      if(!i) continue;
      const k=i*segments+j, n=i*segments+(j+1)%segments;
      const c=rgb(base);
      m.f.push({i:[k-segments,n-segments,n,k],c});
      tint.push(j<segments/2 ? c : null);
    }
  }
  return {m,uv:{uv,tint}};
}

const hood=garment([
  [1.15,.018,.018,.075,256,279,21],
  [1.082,.102,.096,.039,215,296,57],
  [.982,.172,.155,.006,178,310,100],
  [.894,.236,.195,0,143,323,143],
  [.832,.221,.179,0,153,319,169],
  [.763,.179,.147,0,174,304,189],
  [.727,.144,.119,0,196,286,198]
],silk);
const robe=garment([
  [.72,.152,.09,0,193,287,224],
  [.59,.16,.114,0,197,300,253],
  [.51,.146,.113,0,198,300,281],
  [.32,.206,.129,0,179,318,327],
  [.225,.245,.16,0,162,332,347]
],silk);
const peak=tube([[.05,1.107,0],[.109,1.14,0],[.194,1.079,-.024],[.264,1.064,-.043]],
  [.058,.043,.033,.003],7,silk);
const mantle=lathe([[.19,.71],[.274,.525],[.405,.24],[.424,.21]],12,'#1b3f8c',.65,k=>k===2);

function costume(p,skin) {
  if (!skin) return p.images.cast;
  if (p.textureIndex!==skin) {
    const page=document.createElement('canvas');
    page.width=440; page.height=440;
    const c=page.getContext('2d');
    c.filter='hue-rotate('+skinHues[skin]+'deg)';
    c.drawImage(p.images.cast,0,0);
    p.textureIndex=skin;
    p.costume=page;
  }
  return p.costume;
}

// Build a pose in world space before applying the camera. The boots can
// plant while the spine bends, and the wand turns around the gripping hand.
export function castRig(id,t,a=castPose(id,t)) {
  const hip=[0,.32,0];
  const offset=[a.step*.037,a.lift,a.step*.082];
  const body=q=>add(offset,rotY(about(q,hip,v=>rotZ(rotX(v,a.bend),a.lean)),a.turn));
  const head=q=>body(about(q,[0,.72,0],v=>rotX(rotY(v,-.19*sin(a.turn)),a.nod)));
  const sleeve=(side,q)=>{
    const left=side<0;
    const v=rotZ(q,left?a.arm:a.free);
    const reach=rotY(v,left?-a.reach:-a.palm);
    return body([side*(.144+reach[0]),.635+reach[1],reach[2]]);
  };
  const grip=sleeve(-1,[.35,.016,.04]);
  const axis=q=>rotY(rotZ(rotX(q,a.pitch),a.roll),a.turn);
  // Slide the shaft through the grip as the caster crouches. The butt
  // stays on the ground during either slam, even as the shoulder sinks.
  const up=axis([0,1,0])[1];
  const slide=up>0 ? Math.max(0,.72-grip[1]/up) : 0;
  const staff=q=>add(grip,axis([q[0],q[1]+slide,q[2]]));
  const foot=(side,q)=>rotY(add(q,[
    side*(.122+.042*a.step), Math.max(0,a.lift), .02+(side>0?.21:-.046)*a.step
  ]),a.turn);
  return {a,body,head,sleeve,staff,foot};
}

// Sample the same gesture at earlier instants through the current lens.
// Camera motion alone must never paint a trail on a stationary staff.
function staffTrail(p,id,t,at,spell,w) {
  const steps=p.detail?9:5;
  const path=[];
  for(let i=0;i<=steps;i++) {
    const {staff}=castRig(id,Math.max(0,t-i/steps*(id===4?.068:.102)));
    path.push(at(staff([0,.545,0])));
  }
  for(let i=0;i<steps;i++) {
    const [x,y]=path[i], [u,v]=path[i+1];
    const k=(1-i/steps)*Math.min(1,Math.hypot(x-u,y-v)*steps/(w*.32));
    if(k<.04) continue;
    p.fade(k,()=>{
      p.line([x,y,u,v],spell+'69',w*.08*k);
      p.line([x,y,u,v],'#f7ffffdb',w*.017*k);
    });
  }
}

export function wizard(p,t,spell,s,view,core) {
  const {look,id}=s;
  const {x,y,w,pitch,focal:F}=view;
  const {a,body,head,sleeve,staff,foot}=castRig(id,t,view.pose);
  const camera=q=>rotY(q,view.yaw);
  const gust=Math.min(1,Math.abs(a.turn)*.42+Math.abs(a.lift)+a.step*.5);
  const staffCol=look.staff ? styles[look.staff][1] : '#4deeff';
  const ribbon = tube(Array.from({length:7},(_,i)=>[
    .124+i*.076,.674+.064*sin(i*1.13-t*16)*i/6+gust*.15*i/6,-.096-.04*i
  ]),[.038,.059,.051,.048,.038,.03,.006],5,'#cf203b');
  const parts=[
    [ribbon,body],
    [mantle, q=>body([q[0]*(1.03+gust*.22),q[1]+sin(q[0]*11+t*14)*.036,q[2]-.2+sin(q[0]*16+t*18)*.04-gust*(.71-q[1])*.41])],
    [robe.m,body,robe.uv],[hood.m,head,hood.uv],[peak,head],[scarf,body],
    [wand,staff],[gem,staff]
  ];
  for (const side of [-1,1]) {
    const fist=sleeve(side,[.35,.016,.04]);
    parts.push([boot,q=>foot(side,q)],[arm,q=>sleeve(side,q)],[hand,q=>add(fist,q)]);
  }
  for(const part of parts) {
    const pose=part[1];
    part[1]=q=>camera(pose(q));
  }
  p.oval(x,y,w*.42,w*.06,'#02030bc7');
  p.glow(x,y-w*(.58+a.lift),w*.86,spell,.45);
  // The textured hood and coat stay painted even on the small cut-in.
  const detail=p.detail;
  p.detail=1;
  const project=render(p,parts,{x,y,w,F,pitch,rim:rgb(spell),hot:rgb(staffCol),
    glow:.72,flash:view.flash,skin:costume(p,look.skin),texel:0});
  p.detail=detail;
  const at=q=>project(camera(q));
  const [sx,sy]=at(staff([0,.53,0]));
  if(!s.boss && !p.opts.subtle) staffTrail(p,id,t,at,spell,w);
  if(id===0 && t>.22 && t<.69) {
    // Carry the lightning from the moving gem into the branching strike.
    const charge=smooth((t-.22)/.14)*smooth((.69-t)/.09);
    const arc=[sx,sy];
    for(let j=1;j<14;j++) {
      const f=j/14, d=24*sin(f*PI)*charge;
      arc.push(mix(sx,core.x,f)+d*sin(j*17+t*90),mix(sy,core.y,f)+d*cos(j*13+t*100));
    }
    arc.push(core.x,core.y);
    p.fade(charge,()=>{
      p.line(arc,'#627bff89',10);
      p.line(arc,spell,4);
      p.line(arc,'#efffff',1.6);
    });
  } else if(id===3 && t>.39 && t<.85) {
    const [u,v]=at(sleeve(1,[.35,.016,.04]));
    const push=smooth((t-.39)/.18);
    const r=w*(.06+.2*push);
    p.fade(push*smooth((.85-t)/.22),()=>{
      p.glow(u,v,r*1.7,spell,.81);
      p.ring(u,v,r,spell,2);
      p.icon('ward',u,v,r*1.44,'#fff6ce',1.4);
    });
  }
  p.glow(sx,sy,w*.27,staffCol,.9);
  if (look.staff) p.ring(sx,sy,w*.084,staffCol,2);
  p.star(sx,sy,w*.058,'#f2ffff',t*7);
  if (cos(a.turn+view.yaw)>0) for (const side of [-1,1]) {
    const [ex,ey]=at(head([side*.069,.843,.174]));
    p.glow(ex,ey,w*.058,'#7adeff',.75);
  }
  if (look.familiar) {
    const b=y-w*(.92+a.lift+.1*sin(t*14));
    p.glow(x+w*.65,b,w*.27,styles[look.familiar][1],.83);
    p.star(x+w*.65,b,w*.095,'#faffff',t*5);
  }
  if(id===1 || id===4) {
    const k=(t-strikeTime[id])/.145;
    if(k>0 && k<1) {
      const [u,v]=at(staff([0,-.72,0]));
      p.fade(1-k,()=>{
        p.glow(u,v,w*1.14,spell,.94,.16);
        p.oval(u,v,w*1.52*k,w*.24*k,spell,4);
        p.star(u,v,w*.24,'#fffdea',0,2.4);
      });
    }
  }
  return [sx,sy];
}
