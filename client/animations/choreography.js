import { smooth, sin, PI, TAU } from '../../engine/math.js';

// Main strike for the lens, sound and contact effects, in spell order.
export const strikeTime=[.65,.38,.66,.56,.648];

// Times are fractions of the cast. Sample directly so a skipped frame or
// a shorter competitive cut-in never changes a joint's position.
const ramp=(t,a,b)=>smooth((t-a)/(b-a));
const pulse=(t,a,b,c)=>ramp(t,a,b)-ramp(t,b,c);

export function castPose(id,t) {
  const ready=ramp(t,0,.17)-ramp(t,.76,.99);
  // Arm angles start at horizontal, positive is up. Reach turns an arm
  // towards the viewer. The staff has its own wrist rotation and pitch.
  const pose={
    turn:0, lean:0, bend:0, nod:0, lift:0, step:0,
    arm:-.45, reach:.36, free:-.83, palm:.27, roll:.35, pitch:.24
  };
  if(id===0) {
    // Chain: coil, whip across the body and snap back through the targets.
    const coil=pulse(t,.02,.26,.43), lash=pulse(t,.26,.45,.63);
    const snap=ramp(t,.47,.65)-ramp(t,.71,.96);
    pose.turn=-.56*coil+.91*lash-.48*snap;
    pose.lean=.2*coil-.28*lash+.23*snap;
    pose.bend=.24*lash+.19*snap;
    pose.step=.77*lash+snap;
    pose.arm+=1.23*coil+.35*lash+.82*snap;
    pose.reach+=1.45*lash+.15*snap;
    pose.free+=.64*ready-.47*lash+.69*snap;
    pose.roll+=.68*coil-1.83*lash+.96*snap;
    pose.pitch+=.56*lash+.36*snap;
  } else if(id===1) {
    // Frostbite: lift the ferrule, plant it, then fan the ice out by hand.
    const lift=pulse(t,.02,.28,.444);
    const strike=ramp(t,.3,.444)-ramp(t,.72,.97);
    const bow=pulse(t,.32,.46,.73);
    pose.turn=-.42*lift+.32*strike;
    pose.lean=-.15*lift+.18*strike;
    pose.bend=-.13*lift+.51*bow;
    pose.nod=.18*bow-.14*strike;
    pose.lift=-.105*bow;
    pose.step=.87*strike;
    pose.arm+=1.46*lift+.49*strike;
    pose.reach+=.27*strike;
    pose.free+=.97*lift+.6*strike+1.04*pulse(t,.46,.68,.86);
    pose.roll+=.41*lift-.35*strike;
    pose.pitch-=.24*strike;
  } else if(id===2) {
    // Gale: lead with the hips, pivot a full turn, let the staff follow.
    const wind=pulse(t,.02,.21,.4), spin=ramp(t,.2,.69);
    const sweep=sin(PI*spin), follow=pulse(t,.51,.69,.94);
    pose.turn=TAU*spin-.57*wind+.46*follow;
    pose.lean=.26*wind-.19*follow;
    pose.bend=.25*wind-.16*sweep+.17*follow;
    pose.lift=.14*sweep-.07*wind;
    pose.step=follow;
    pose.arm+=.28*wind+.75*sweep+.55*follow;
    pose.reach+=1.03*wind-.45*sweep;
    pose.free+=.89*ready+.27*sweep;
    pose.roll+=1.14*ready+.48*wind-.61*follow;
    pose.pitch-=.62*sweep;
  } else if(id===3) {
    // Ward: guard diagonally across the chest, step forward and push out.
    const guard=ramp(t,.02,.27)-ramp(t,.39,.56);
    const push=ramp(t,.39,.56)-ramp(t,.77,.98);
    pose.turn=.49*guard-.31*push;
    pose.lean=.17*guard-.13*push;
    pose.bend=.26*guard+.18*push;
    pose.lift=-.085*guard-.04*push;
    pose.step=push;
    pose.arm+=.42*guard+.14*push;
    pose.reach+=1.11*guard-.17*push;
    pose.free+=.59*guard+1.07*push;
    pose.palm+=1.56*guard+.56*push;
    pose.roll-=1.52*guard+.35*push;
    pose.pitch+=.22*guard-.24*push;
  } else {
    // Nova: crouch, levitate under the singularity, then crash down.
    const crouch=pulse(t,.02,.17,.36);
    const rise=ramp(t,.16,.49)-ramp(t,.574,.68);
    const slam=ramp(t,.59,.68)-ramp(t,.77,.98);
    const land=pulse(t,.594,.684,.83);
    pose.turn=.47*crouch-.36*rise+.38*slam;
    pose.lean=.17*rise-.13*land;
    pose.bend=.47*crouch-.28*rise+.55*land;
    pose.lift=-.094*crouch+.46*rise-.123*land;
    pose.nod=-.11*rise+.16*land;
    pose.step=slam;
    pose.arm+=1.54*rise+.56*slam;
    pose.reach+=.84*crouch+.43*slam;
    pose.free+=1.99*rise+.31*slam;
    pose.palm+=.57*crouch+.68*land;
    pose.roll+=1.15*crouch-.44*rise-.35*slam;
    pose.pitch-=.23*rise+.24*slam;
  }
  return pose;
}

// Arc around the foreground on the windup. Pull out on the release so
// the monsters fit back into frame before the arena starts blending in.
export function castCamera(id,t,subtle=false) {
  const focus=pulse(t,0,.18,.44), wide=ramp(t,.16,.61), exit=ramp(t,.69,1);
  const impact=strikeTime[id];
  const hit=pulse(t,impact-.025,impact+.018,impact+.125);
  const arc=ramp(t,0,impact), settle=1-ramp(t,impact,.97);
  const travel=[.65,-.46,.85,-.59,.77][id]*(1-1.54*arc)*settle;
  const aim=[-.22,.25,-.1,.08,-.31][id]*pulse(t,.12,impact,.94);
  const move=subtle ? .28 : 1;
  const bank=subtle?0:travel*[.1,.05,.145,.06,.092][id];
  const recoil=subtle?0:hit*(id===4?1.5:1);
  const push=pulse(t,impact-.19,impact-.03,impact+.12);
  const plunge=id===4 ? pulse(t,.37,.59,.704) : 0;
  return {
    yaw:travel*move, pitch:(aim-.13*focus)*move, bank,
    x:800+move*(travel*215-78*push),
    y:749+116*(1-wide)+move*(36*focus+16*recoil-33*aim)-41*exit,
    w:408-186*wide+move*(82*focus+34*push-21*recoil)-62*exit,
    focal:4.9-1.57*focus*move+wide,
    zoom:1+Math.abs(bank)*1.85+move*(.067*focus+.036*push+.109*plunge)
  };
}
