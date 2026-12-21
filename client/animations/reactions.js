import { clamp, sin, cos, PI, TAU, mix, smooth } from '../../engine/math.js';
import { strikeTime } from './choreography.js';

export const chainTime=rank=>.339+rank*.09;
const ramp=(t,a,b)=>smooth((t-a)/(b-a));

// A continuous path from the feet on the ground to the centre of the
// event horizon. Use the same path for the body and its trailing embers.
export function spiral(x,y,core,side,slot,k) {
  const rise=ramp(k,0,.46), inward=ramp(k,.55,1);
  const angle=(side<0 ? PI : 0)+side*.26+slot*.61-TAU*(.86+.12*slot)*k*k;
  const radius=(433+Math.min(slot,4)*22)*(1-inward);
  const depth=sin(angle);
  return {
    x:mix(x,core.x+cos(angle)*radius,rise),
    y:mix(y,core.y+depth*radius*(.39+.61*inward),rise),
    size:(1+.22*depth*rise)*(1-.92*ramp(k,.61,1)),
    angle
  };
}

// Pure presentation state. Each spell samples a private copy of the enemy
// at cast time, even if a hit has already removed it from the simulation.
export function reaction(enemy,id,t,subtle=false) {
  const {actor,side,slot,rank}=enemy;
  const delay=Math.min(slot,5)*.022+(side>0 ? .016 : 0);
  const a={
    stride:t, dx:0, dy:0, roll:0, yaw:0, scale:1, stretch:1, flash:0,
    shadow:1, ice:0, shock:0, wind:0, repel:0, pull:0
  };
  const weight=actor.guardian ? .3 : actor.type==='tank' ? .74 : 1;
  if(id===0 && rank>=0 && rank<3) {
    const start=chainTime(rank), age=t-start;
    if(age<=0) return a;
    a.stride=start;
    const voltage=ramp(age,0,.026)*(1-ramp(t,.73,.87));
    const spasm=sin(age*111+actor.phase)*voltage*(subtle ? .14 : 1);
    const recoil=ramp(age,0,.06)*(1-ramp(age,.08,.21));
    a.shock=voltage;
    a.dx=side*42*weight*recoil+spasm*8;
    a.dy=-weight*(recoil*45+voltage*19);
    a.roll=side*.3*recoil+spasm*.107;
    a.stretch=1+.095*spasm;
    a.flash=subtle?0:voltage*(.14+.36*Math.max(0,cos(age*42)));
    a.shadow=1-.53*recoil;
  } else if(id===1) {
    const start=strikeTime[1]+.025+delay;
    a.ice=ramp(t,start,start+.23);
    const shiver=sin(PI*a.ice)*(subtle?0:1);
    a.stride=Math.min(t,start+.032);
    a.dx=shiver*4*sin(t*144);
    a.roll=side*.17*ramp(t,start,start+.061)+.06*shiver*sin(t*115);
    a.flash=.19*a.ice;
  } else if(id===2) {
    const wind=ramp(t,.36+delay,.625+delay*.5);
    const flight=clamp((t-.605-delay*.45)/.31);
    const gust=sin(PI*wind);
    a.stride=Math.min(t,.418+delay);
    a.wind=wind*(1-ramp(t,.79,.94));
    if(actor.guardian) {
      // Guardians ignore knockback. Let the gust bend them back in place.
      a.roll=side*.21*a.wind;
      a.dx=34*side*a.wind;
      return a;
    }
    const launch=flight*(1.65-.65*flight);
    a.dx=side*(-80*wind+785*launch)+37*gust*side;
    a.dy=-weight*(154*wind+253*4*flight*(1-flight));
    a.roll=side*(.68*wind+launch*4.7)*(subtle ? .23 : 1);
    a.yaw=side*(wind*.94+launch*3.3);
    a.scale=1-.37*launch;
    a.shadow=1-wind;
  } else if(id===3) {
    const age=t-strikeTime[3]-delay*.63;
    const bounce=ramp(age,0,.095)-ramp(age,.124,.32);
    a.repel=bounce;
    a.stride=Math.min(t,strikeTime[3]+delay*.63);
    a.dx=side*weight*105*bounce;
    a.dy=-48*weight*sin(PI*clamp(age/.2));
    a.roll=side*bounce*.43;
    a.stretch=1-.24*sin(PI*clamp(age/.084));
    a.flash=bounce*.26;
  } else if(id===4) {
    const start=.157+delay, end=.606+delay*.51;
    a.pull=clamp((t-start)/(end-start));
    a.stride=Math.min(t,start+.06);
    a.shadow=1-ramp(a.pull,0,.21);
    a.yaw=side*4*a.pull;
    a.roll=side*.76*ramp(a.pull,0,.39)-5.3*a.pull*a.pull;
    a.stretch=1+1.14*ramp(a.pull,.51,.86);
  }
  return a;
}
