import { sin, cos, mix, smooth, PI, TAU } from '../../engine/math.js';
import { drawMonster } from './monsters.js';
import { drawWorm } from './burrow.js';
import { drawColossus } from './colossus.js';
import { encase } from './frostbite.js';
import { reaction, spiral } from './reactions.js';
import { crackle, windWake, shieldImpact } from './spells.js';

const ramp=(t,a,b)=>smooth((t-a)/(b-a));

// Capture before damage or any split/death events. Each pose has private
// render caches so the cutaway cannot mutate the live arena or its replay.
export function captureEnemies(run,skill) {
  const ordered=run.nearest();
  const visible=skill===4 ? run.units.filter(u=>u.live) : ordered;
  const sides=[0,0];
  return visible.slice().sort((a,b)=>a.r-b.r).map(u=>{
    let lane=Number(u.x>800);
    if(sides[lane]>sides[1-lane]) lane=1-lane;
    const slot=sides[lane]++;
    return {
      actor:{...u,baked:null,poseCache:null,fx3d:null,jump:null,burrow:false,fxFrozenAt:null},
      side:lane?1:-1,slot,rank:ordered.indexOf(u),walk:u.walk
    };
  }).reverse();
}

function drawActor(p,u,x,y,width,a) {
  const size=width/u.size;
  p.group(x,y,a.roll,size/a.stretch,size*a.stretch);
  if(u.anchored) {
    u.x=0; u.y=-57;
    u.fxFlash=.17*a.flash;
    drawColossus(p,u);
  } else if (u.type==='burrower') {
    drawWorm(p,0,u.size*.38,u.size,[x<800 ? .91 : -.91,.4],u.walk,1,a.flash);
  } else {
    drawMonster(p,u,0,0,u.size,{
      bake:true,shadow:false,tilt:.05*sin(u.walk*6),yaw:a.yaw,flash:a.flash,jolt:a.shock*a.roll
    });
  }
  p.end();
}

// Trace the actual winding path, including the upwards acceleration on
// liftoff. The rim hides each body progressively as it crosses the horizon.
function swallow(p,enemy,core,x,y,k,w) {
  const {side,slot}=enemy;
  const point=f=>spiral(x,y,core,side,slot,f);
  const now=point(k);
  const path=[], count=p.detail?12:6;
  for(let j=0;j<=count;j++) {
    const pt=point(Math.max(0,k-.16*(1-j/count)));
    path.push(pt.x,pt.y);
    if(j%3===1) p.star(pt.x,pt.y,1+4*j/count,'#ffdbad',k*14+j);
  }
  const gradient=p.linear(path[0],path[1],now.x,now.y,'#7949ff00','#b995ff93','#ffe29b');
  p.line(path,gradient,w*.081);
  p.line(path,gradient,2.3);
  p.glow(now.x,now.y,w*1.18,'#9464ff',.74);
  return now;
}

function chain(p,links,v,t) {
  let from=v;
  for(const target of links) {
    if(!target) break;
    const {x,y,w,shock}=target;
    if(shock) p.fade(shock,()=>{
      const path=[from.x,from.y];
      for(let i=1;i<16;i++) {
        const k=i/16, d=29*sin(k*PI);
        path.push(mix(from.x,x,k)+sin(t*62+i*8)*d,mix(from.y,y,k)+cos(t*71+i*8)*d);
      }
      path.push(x,y);
      p.line(path,'#6863ff83',14);
      p.line(path,'#5cbbff',6);
      p.line(path,'#edffff',2.4);
      p.glow(x,y,w,'#83ccff',.62);
      p.group(x,y);
      crackle(p,w*1.35,1);
      p.end();
    });
    from=target;
  }
}

export function incoming(p,s,t,v,view) {
  const id=s.id, links=[];
  const horizon=id===4 && t>.16 && t<.68;
  if(horizon) {
    p.c.save();
    p.c.beginPath();
    p.c.rect(0,0,1600,900);
    p.c.moveTo(v.x+v.r*.178,v.y);
    p.c.arc(v.x,v.y,v.r*.178,0,TAU);
    p.c.clip('evenodd');
  }
  for(const enemy of s.enemies) {
    const {actor:u,side,slot,rank,walk}=enemy;
    const a=reaction(enemy,id,t,p.opts.subtle);
    if(a.pull>=1) continue;
    const stride=a.stride;
    u.walk=walk+stride*s.duration;
    if(a.ice) u.fxFrozenAt=stride*s.duration;
    const near=Math.max(.32,1-slot*.104);
    const depth=near*(.64+.36*ramp(stride,0,.54));
    const radius=[364,580,210,697][slot%4]+Math.floor(slot/4)*33;
    let x=800+side*(radius*(.73+depth*.27)+sin(u.phase+stride*6)*14);
    x+=view.yaw*(depth*184-96);
    const ground=498+depth*184-Math.min(6,slot)*24+view.pitch*(depth-1)*122;
    const base=u.anchored?307:u.guardian?235:Math.min(192,u.size*1.37);
    let w=base*depth*a.scale;
    let y=ground-w*.4-sin(stride*18+u.phase)*w*.045;
    if(a.shadow>0) p.fade(a.shadow,()=>p.oval(x,ground,w*.46,w*.094,'#030411bf'));
    if(a.pull>0) {
      const m=swallow(p,enemy,v,x,y,a.pull,w);
      x=m.x; y=m.y;
      w*=m.size;
      // Unwrapped orbit angle keeps the stretch pointed into the hole.
      a.roll=mix(a.roll,m.angle+side*PI/2,ramp(a.pull,.44,.78));
    }
    x+=a.dx; y+=a.dy;
    if(w<6) continue;
    if(id===0 && rank>=0 && rank<3) links[rank]={x,y:y-w*.21,w,shock:a.shock};
    if(a.wind) windWake(p,x,y,w,side,a.wind,t);
    p.glow(x,y,w*.97,a.ice?'#5ecbff':u.color,.48);
    drawActor(p,u,x,y,w,a);
    if(a.ice) encase(p,x,y-.15*w,w*1.23,a.ice,u.phase);
    if(a.repel) shieldImpact(p,x-side*w*.4,y,w,side,a.repel);
  }
  if(links.length) chain(p,links,v,t);
  if(horizon) {
    p.c.restore();
    p.ring(v.x,v.y,v.r*.178,'#ffedbd',3);
  }
}

// A curved mantle breaks into projected plates. Shared edges separate as
// the material rises into the singularity and is expelled by the blast.
export function worldfall(p,t) {
  const lift=ramp(t,.38,.685), eject=ramp(t,.685,.96);
  const crest=x=>538+(x-800)**2*.000195;
  const arc=[];
  for(let x=-80;x<=1680;x+=40) arc.push(x,crest(x));
  p.line([...arc,1680,920,-80,920],p.linear(0,540,0,900,'#f67b46','#481733','#130b24'),0,true);
  p.line(arc,'#ffbd7d',6);
  p.glow(800,546,969,'#ffad61',.72,.07);
  const boundary=(i,j)=>{
    const x=i*102+sin(i*19+j*5)*33;
    return [x,crest(x)+[0,49,153,434][j]+(j?sin(i*4+j*3)*29:0)];
  };
  for(let j=0;j<3;j++) for(let i=-1;i<17;i++){
    const a=i*4.74+j*2.7, f=(sin(a)+1)*.5;
    const verts=[boundary(i,j),boundary(i+1,j),boundary(i+1,j+1),boundary(i,j+1)];
    const x=(verts[0][0]+verts[2][0])*.5, y=(verts[0][1]+verts[2][1])*.5;
    const rise=lift*(1-j*.29)*(.1+f*.9);
    const scale=1-.33*rise+eject*f;
    p.group(mix(x,800,rise*.4)+(x-800)*eject*1.9,
      y-215*rise+eject*(500*cos(a)-120),rise*sin(a)*.87+eject*a*.16,scale,scale);
    const path=verts.flatMap(([vx,vy])=>[vx-x,vy-y]);
    p.line(path,j===0?'#31243d':j===1?'#1c172c':'#100e21',0,true);
    p.line(path,lift>.4?'#ffcf78':'#965278',1+lift*2,false,true);
    p.line([path[0],path[1],path[2],path[3],2,0],'#bc9bec25',0,true);
    p.end();
  }
  p.glow(800,508,440,'#ffac4c',lift,.33);
}
