import { PI, TAU, sin, cos, clamp, mix, smooth } from '../../engine/math.js';
import { lathe, tube, join, rgb, rotX, rotY, rotZ, add, render, flame } from './mesh.js';
import { fault } from './quake.js';

const ramp=(t,a,b)=>smooth((t-a)/(b-a));
const white='#fff4dd';
const crystal=lathe([[0,1],[.17,.22],[.13,0]],5,'#46a6de',1,(_,i)=>i%3===0);
const fang=lathe([[0,1],[.08,.74],[.143,.21],[.125,0]],6,'#fff5df');
const sword=lathe([[0,1.21],[.055,1.16],[.03,.98],[.119,.9],[.083,.81],[.061,.23],[0,0]],4,'#ffc3ee',1,k=>k===3);
join(sword,tube([[-.23,.96,0],[0,.89,0],[.23,.96,0]],[.011,.041,.011],5,'#ffd575'));
const iron=lathe([[.22,.52],[.29,.47],[.29,.26],[.19,.21],[.19,0]],8,'#677491',1,k=>k===2);
const meteor=lathe([[0,.6],[.5,.32],[.56,-.28],[0,-.6]],6,'#813437',1,(k,j)=>(k+j)%4===0);

function fragments(p,parts,col) {
  if(parts.length) render(p,parts,{x:0,y:0,w:1,F:3000,pitch:0,hot:rgb(col),rim:rgb(col),glow:.92});
}

// The screen plane is z=0. Positive local y grows towards the sky.
function place(parts,m,x,y,h,lean,turn) {
  if(h<1) return;
  parts.push([m,q=>{
    const v=rotZ(rotY(q,turn),lean);
    return [x+h*v[0],-y+h*v[1],h*v[2]];
  }]);
}

export function debris(p,x,y,k,col,scale=1) {
  if(k<=0 || k>=1) return;
  const parts=[];
  p.fade(1-ramp(k,.64,1),()=>{
    for(let i=0;i<(p.detail?23:10);i++) {
      const a=i*2.4, d=(181+104*sin(i*14))*scale;
      const dx=cos(a)*d*k*1.8, dy=(sin(a)*d*.51*k-4*k*(1-k)*d*.88);
      const size=(7+17*(1+sin(7.13*i)))*scale;
      const center=[x+dx,-y-dy,cos(a*3)*65*k];
      parts.push([meteor,q=>add(center,rotX(rotY(q,k*11+i),k*8).map(n=>n*size))]);
      p.line([x+dx,y+dy,x+dx*.94,y+dy+size],col,1.8);
    }
    fragments(p,parts,col);
  });
}

function eclipse(p,x,y,r,t,col) {
  p.glow(x,y,r*2.6,col,.84);
  for(let i=0;i<38;i++) {
    const a=i*TAU/38-t*.77, f=1.28+.23*sin(i*43+t*12);
    p.line([x+r*cos(a),y+r*sin(a),x+r*f*cos(a),y+r*f*sin(a)],col,2);
  }
  p.oval(x,y,r,r,col);
  p.oval(x+r*(.19-.21*t),y-r*.063,r*.975,r*.975,'#06051a');
  p.ring(x,y,r,white,2.6);
  p.glow(x,y+r*.95,r*2.3,col,.87,.06);
}

function whirl(p,x,y,r,t,col) {
  for(let i=0;i<6;i++) {
    const path=[];
    for(let j=0;j<46;j++) {
      const f=j/45, a=i*PI/3-16*t+4*f;
      path.push(x+cos(a)*f*r,y+sin(a)*f*r*.64);
    }
    p.line(path,col+'69',12);
    p.line(path,white,1.7);
  }
  p.glow(x,y,r*.93,col,.89);
  p.oval(x,y,r*.31,r*.31,'#090221');
  p.ring(x,y,r*.31,white,3);
}

function breaker(p,x,y,k,t,col) {
  if(!k) return;
  p.group(x,y,0,k);
  for(let i=0;i<3;i++) {
    const c=p.c;
    p.group(-77*i,0,-.035*i,1-i*.16);
    c.beginPath();
    c.moveTo(-620,0);
    c.bezierCurveTo(-290,-35,-233,-437,67,-256);
    c.bezierCurveTo(127,-222,119,-168,80,-144);
    c.bezierCurveTo(19,-233,-82,-30,152,0);
    c.closePath();
    c.fillStyle=p.linear(0,-281,0,0,'#e5feff',col,'#1445b9','#1232776e');
    c.fill();
    c.strokeStyle='#b9fdff'; c.lineWidth=4; c.stroke();
    for(let j=0;j<6;j++) {
      const d=12*j;
      c.beginPath();
      c.moveTo(-465+d*3,-20);
      c.bezierCurveTo(-220+d,-65,-177+d,-343+d*1.5,23-d,-237+d);
      c.strokeStyle='#b2f7ff9e'; c.lineWidth=2.5; c.stroke();
    }
    for(let j=0;j<19;j++) {
      const a=.11+j*.149, r=142+16*sin(t*18+j);
      p.oval(-37+r*cos(a+PI),-148+r*sin(a+PI),10+4*cos(j),9,'#cdfaffcb');
      p.star(58+92*sin(j*21+t*6),-255+72*cos(j*9+t*8),4,white);
    }
    p.end();
  }
  p.end();
}

function maw(p,x,y,r,k,col) {
  p.glow(x,y,r*1.61,col,.96,.63);
  p.oval(x,y,r,r*.62,'#08010d');
  for(let i=0;i<3;i++) p.oval(x,y,r*(1-i*.12),r*(.62-i*.08),col+'99',3);
  const teeth=[];
  for(const side of [-1,1]) for(let i=-6;i<=6;i++) {
    const edge=Math.sqrt(1-(i/7)**2);
    const h=r*edge*(.24+.33*k+.07*cos(i*5));
    place(teeth,fang,x+i*r/7,y+side*r*.57*edge,h,(side===1?0:PI)-side*i*.046,i);
  }
  fragments(p,teeth,col);
}

// Each front travels from the boss's landing point to the wizard. All
// ten reach the contact plane on the same frame as the damage response.
export function signature(p,s,t,x,y,target,ground,k) {
  const col=s.boss.signature.color, l=s.level;
  const parts=[], dx=target-x, dy=ground-y;
  const end=x+dx*k, floor=y+dy*k;
  const hit=ramp(t,.59,.69);
  p.glow(end,floor,220,col,.78,.24);
  if(l===0 || l===6) {
    const bone=l===6;
    fault(p,x,y,dx*k,dy*k,5,col,5);
    for(let i=0;i<10;i++) {
      const f=i/10, grow=ramp(k,f,f+.1);
      const h=grow*(bone?197:145)*(1+.38*cos(i*14.13));
      place(parts,bone?fang:crystal,x+dx*f,y+dy*f,h,-.25+.19*sin(i*63),i+t);
      if(!bone) place(parts,crystal,x+dx*f+25,y+dy*f,h*.64,.17,i+1);
    }
    if(bone) for(const side of [-1,1]) {
      const a=end-67+side*88, b=floor-60-168*k+side*32*sin(t*21);
      p.glow(a,b,90,col,.85);
      p.sprite(4,a,b,86,false,side*.31);
    }
  } else if(l===1) {
    fault(p,x,y,dx*k,dy*k,15,col,2);
    for(let i=0;i<16;i++) {
      const f=i/16;
      if(k>f) flame(p,x+dx*f,y+dy*f,70+43*sin(i*13+t*5),t*5+i);
    }
    for(let i=0;i<5;i++) p.oval(end-91,floor-129,146+i*8,97+i*6,i?col:white,7-i,-1.47,1.61,-.75);
  } else if(l===2) {
    const a=mix(x+105,target,k), b=211+52*k;
    eclipse(p,a,b,105,t,col);
    const beam=ramp(k,.63,1);
    if(beam) {
      const w=65*beam;
      p.line([a-11,b+103,a+11,b+103,a+w,ground,a-w,ground],col+'af',0,true);
      p.line([a,b+108,a,ground],white,w*.32);
      p.glow(a,ground,285,col,.94,.23);
    }
  } else if(l===3) {
    breaker(p,end,floor,ramp(k,0,.26),t,col);
  } else if(l===4) {
    for(let i=0;i<6;i++) {
      const f=clamp(k*1.4-i*.08), a=x+dx*f, b=y+dy*f-(210+i*29)*sin(f*PI);
      p.line([a,b,a-63,b+cos(f*PI)*71],col+'85',19);
      p.glow(a,b,89,col,.88);
      place(parts,meteor,a,b,65,i+t*11,t*17);
    }
    if(hit) {
      flame(p,target,ground,115*hit,t*6);
      p.glow(target-142,ground-193*hit,154,col,.88);
      p.sprite(2,target-142,ground-193*hit,149*hit,false,-.47);
    }
  } else if(l===5) {
    whirl(p,end,floor-171,228,t,col);
    for(let i=0;i<14;i++) {
      const a=i*2.4+t*12, r=81+113*(1-hit)+33*sin(i*4);
      place(parts,meteor,end+cos(a)*r,floor-171+sin(a)*r*.67,18+i,a,a*2);
    }
  } else if(l===7) {
    for(let i=0;i<7;i++) {
      const f=i/7, rise=ramp(k,f,f+.14);
      place(parts,iron,x+dx*f,y+dy*f,(248+69*cos(i*2.8))*rise,0,i*.8);
      if(rise) {
        const px=x+dx*f, py=y+dy*f;
        p.oval(px,py,107*rise,39*rise,col,3);
        p.glow(px,py-126*rise,95,col,.7);
        for(const side of [-1,1]) place(parts,iron,px+side*37,py-116*rise,61*rise,side*.2,i);
      }
    }
    fault(p,x,y,dx*k,dy*k,7,col,7);
  } else if(l===8) {
    for(let i=0;i<7;i++) {
      const f=ramp(k,i*.068,.49+i*.083), a=x+dx*(.26+.12*i), b=mix(-290,ground-241,f);
      p.glow(a,b+95,152,col,.76,.5);
      place(parts,sword,a,b+247,237,-.13,.45*sin(i));
      p.line([a,b+30,a,b-210],col+'66',5);
    }
  } else {
    fault(p,x,y,dx*k,dy*k,20,col,4);
    maw(p,end,floor-97,211*mix(.38,1,k),hit,col);
  }
  fragments(p,parts,col);
}
