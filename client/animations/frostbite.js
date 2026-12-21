import { clamp, sin, cos, TAU, smooth } from '../../engine/math.js';

// Frost veins split at alternating angles. Draw all the twigs in one path.
function branch(c,x,y,a,len,depth) {
  if(len<1) return;
  const dx=cos(a)*len, dy=sin(a)*len;
  c.moveTo(x,y);
  c.lineTo(x+dx,y+dy);
  if(!depth) return;
  for(let i=1;i<=3;i++) {
    const f=i*.25;
    for(const side of [-1,1]) branch(c,x+dx*f,y+dy*f,a+side*.84,len*(.4-.057*i),depth-1);
  }
}

export function fern(p,x,y,r,a,arms=6) {
  const c=p.c;
  c.beginPath();
  for (let i=0;i<arms;i++) branch(c,x,y,a+i*TAU/arms,r,p.detail && r>64?2:1);
  c.strokeStyle='#6fcfff66'; c.lineWidth=r*.048; c.stroke();
  c.strokeStyle='#e5ffff'; c.lineWidth=Math.max(.85,r*.011); c.stroke();
}

// A crystal with a bright ridge, a translucent core and a shaded far facet.
function spear(p,x,y,h,lean,w) {
  const tip=x+h*lean, top=y-h;
  p.line([x-w,y,tip,top,x+w,y,x,y+h*.12],'#298eff97',0,true);
  p.line([x-w,y,tip,top,x+lean*h*.25,y-h*.17],'#acfcffbb',0,true);
  p.line([x+w,y,tip,top,x+lean*h*.25,y-h*.17],'#416cdfae',0,true);
  p.line([x-w,y,tip,top,x+w,y],'#cbffff',1.5);
  p.line([tip,top,x+lean*h*.25,y-h*.17,x-w,y],'#ffffffaa',1.1);
}

export function encase(p,x,y,w,k,seed) {
  if(k<=0) return;
  p.group(x,y);
  p.alpha(clamp(k*4));
  const f=w*.56, base=f*.8;
  p.glow(0,base,f*1.65,'#1daaff',.62,.36);
  p.oval(0,base,f*1.05,f*.26,'#8ee4ff99',2);
  p.c.save();
  p.c.beginPath();
  p.c.rect(-f*1.3,base-2.1*f*k,f*2.6,2.6*f*k);
  p.c.clip();
  const hull=[-f*.85,base,-f,-f*.31,-.49*f,-f*.96,.22*f,-f*1.14,f*.92,-f*.54,f,base*.66,f*.5,f,-f*.35,f];
  p.line(hull,p.linear(-f,-f,f,f,'#efffffd9','#3dc4ff60','#2c64bf43','#bcefffba'),0,true);
  p.line(hull,'#d2ffff',1.8,false,true);
  for(let i=0;i<8;i+=2) {
    p.line([hull[i],hull[i+1],.16*f,.44*f,hull[i+2],hull[i+3]],i%4?'#98fbff40':'#285da638',0,true);
  }
  fern(p,-f*.4,f*.27,f*.56,seed);
  p.c.restore();
  for (let i=0;i<6;i++) {
    const side=i%2?1:-1;
    const grow=smooth((k-i*.069)/.66);
    if(grow<=0) continue;
    const h=f*(1.66-.23*i+.18*cos(seed+i))*grow;
    const lean=side*(.31+.09*sin(seed+i));
    const ox=f*side*(.77-.115*i);
    spear(p,ox,base,h,lean,f*.16);
    if(i<2) p.star(ox+lean*h,base-h,8,'#f6ffff',seed);
  }
  p.end();
}

export function rime(p,t,amount) {
  if (amount<=0) return;
  p.fade(amount,()=>{
    for(let i=0;i<14;i++) {
      const side=i%2;
      const x=side ? 1606 : -6, y=(i>>1)*154;
      const h=85+41*sin(i*4.3);
      p.glow(x,y,198,'#4cbfff',.59);
      fern(p,x,y,h,side ? 2.91 : -.28);
    }
    for(let i=0;i<92;i++) {
      const x=(i*259+70*sin(t*6+i)+90)%1600, y=(i*93+t*(480+i*5))%900;
      if (i%13===0) fern(p,x,y,13,t*2+i);
      else p.star(x,y,2+i%5,'#d9ffff',t*3+i);
    }
  });
}

// Crystals travel out along the floor as the ice reaches the enemy lines.
export function glacier(p,t) {
  const growth=smooth((t-.38)/.36);
  if (!growth) return;
  p.fade(growth,()=>{
    p.glow(800,580,920,'#4fcaff',.8,.14);
    for (let i=0;i<32;i++) {
      const x=i*53-25, h=39+87*(1+sin(i*7.92));
      const k=smooth(growth*1.7-Math.abs(x-800)/1250);
      if(k>0) spear(p,x,579,h*k,.24*sin(i*32),24);
    }
    for (let j=0;j<12;j++) {
      const a=j*TAU/12;
      const end=650*growth, path=[800,735];
      for(let i=1;i<=8;i++){
        const r=end*i/8, turn=a+sin(i*21+j)*.085;
        path.push(800+r*cos(turn),735+r*sin(turn)*.28);
      }
      p.line(path,'#0077d880',7);
      p.line(path,'#bbffffda',1.8);
    }
    p.oval(800,735,650*growth,181*growth,'#80eeff',2);
    p.glow(800,735,420,'#94efff',.6,.23);
  });
}
