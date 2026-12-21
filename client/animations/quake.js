import { CX, CY, TAU, sin, cos, clamp } from '../../engine/math.js';

// Fractures branch in floor space, so no random numbers or per-frame noise
// can move an already opened crack. Also used for the advancing attack.
export function fault(p, x, y, dx, dy, width, col, seed) {
  const path = [x,y];
  for (let i=1; i<=8; i++) {
    const jitter = i === 8 ? 0 : sin(i*7.9+seed)*.085;
    const a = x + dx*i/8 - dy*jitter;
    const b = y + dy*i/8 + dx*jitter*.48;
    path.push(a,b);
    if (i%3 === 0 && p.detail) {
      p.line([a,b,a+dx*.05-dy*jitter,b+dy*.08+dx*jitter,
        a+dx*.13-dy*jitter,b+dy*.13+dx*jitter],col,1.6);
    }
  }
  p.line(path,'#080616',width+5);
  p.line(path,col,width);
  p.line(path,'#fff2cb',width*.26);
}

export function impactFloor(p, fx, t) {
  const {x,y,col} = fx;
  const spread = 1-(1-clamp(t*3))**3;
  p.alpha((1-t)**1.3);
  p.oval(x,y,105*spread,42*spread,'#090516c0');
  const count = p.detail ? 11 : 6;
  for (let i=0; i<count; i++) {
    const a = i*TAU/count+.16, radius = spread*(145+68*sin(i*17));
    fault(p,x,y,cos(a)*radius,sin(a)*radius*.5,4,col,i);
  }
  if (t<.55) {
    const r = 55+540*t;
    p.oval(x,y,r,r*.44,col,6*(1-t));
    p.oval(x,y,r*.91,r*.4,'#fff8dc',1.8);
  }
}

export function bossFloor(p,u) {
  const col = u.signature.color, j = u.jump;
  const feet = u.anchored ? 155 : u.size*.37;
  if (j) {
    const x = j.x, y = j.y+feet, r = 126-48*j.progress;
    p.oval(u.x,u.y+feet,84,26,'#08091891');
    p.oval(x,y,80,35,col+'25');
    p.oval(x,y,80,35,col,3);
    p.oval(x,y,r,r*.44,'#fff1cc',2);
    for (let i=0; i<8; i++) {
      const a = i*TAU/8;
      p.diamond(x+cos(a)*r,y+sin(a)*r*.44,6,9,col);
    }
    return;
  }
  const k = clamp(u.channel), x = u.x, y = u.y+feet;
  const dx = CX-x, dy = CY+24-y;
  const t = p.opts.low ? 0 : p.clock;
  const px = x+dx*k, py = y+dy*k;
  if (k <= 0) return;
  p.line([x,y,CX,CY+24],col+'55',3);
  p.glow(px,py,66,col,.84,.48);
  // Each advancing front reaches the mage precisely when its channel fills.
  switch (p.run.level) {
    case 0: case 6: {
      const bone = p.run.level === 6;
      for (let i=0;i<10 && i/10<k;i++) {
        const a = x+dx*i/10, b = y+dy*i/10;
        const h = Math.min(1,(k-i/10)*16)*(35+17*sin(i*4));
        const lean = bone ? 19*cos(i*3) : 0;
        p.line([a-12,b,a+lean,b-h,a,b+4],col,0,true);
        p.line([a+12,b,a+lean,b-h,a,b+4],bone?'#776d8a':'#327eba',0,true);
        p.line([a-12,b,a+lean,b-h,a,b+4],'#ffffff',1.5);
      }
      break;
    }
    case 1: case 4: case 9: {
      const branches = p.run.level === 1 ? 1 : 3;
      for (let i=0;i<branches;i++) {
        const offset = (i-1)*sin(k*Math.PI)*.27;
        fault(p,x,y,dx*k-dy*offset,dy*k+dx*offset*.5,5+3*k,col,i+2);
      }
      if (p.run.level === 4) for (let i=0;i<5;i++) {
        const f = (k*4+i*.2)%1;
        p.diamond(px+cos(i*4)*f*45,py-200*f*(1-f),6,11,'#ffd172');
      }
      if (p.run.level === 9) {
        p.oval(px,py,55,24,'#090111');
        for (let i=0;i<10;i++) p.diamond(px+cos(i*TAU/10)*51,py+sin(i*TAU/10)*20,5,13,col);
      }
      break;
    }
    case 2:
      p.oval(px,py,32,32,'#100c22');
      p.ring(px,py,33,col,3);
      p.oval(px+9,py-5,28,28,'#070419');
      break;
    case 3: case 7:
      for (let i=0;i<3;i++) {
        const f = clamp(k-i*.08), a = x+dx*f, b = y+dy*f;
        if (p.run.level===3) p.oval(a,b,76,30,col,5-i,0,Math.PI,Math.atan2(dy,dx)-Math.PI/2);
        else p.oval(a,b,64,28,col,4);
      }
      break;
    case 5:
      for (let i=0;i<4;i++) {
        const a=t*3+i*1.57;
        p.oval(px,py,55,26,col,4,a,a+1.15);
        p.star(px+cos(a)*55,py+sin(a)*26,8,'#fffefa');
      }
      break;
    case 8:
      for (let i=-2;i<=2;i++) {
        const a=px+i*27, b=py-95*(1-k)-Math.abs(i)*14;
        p.diamond(a,b,7,39,col);
        p.line([a-13,b-15,a+13,b-15],'#ffefbd',4);
      }
  }
}
