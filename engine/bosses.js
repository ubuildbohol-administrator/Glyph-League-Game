import { CX, CY, clamp, mix } from './math.js';

// Ordered by arena. Only an unblocked, completed cast applies the penalty.
export const signatures = [
  ['Crystal Fault', '#78edff', 'Crystal spires delay Frost by 3s.'],
  ['Cinder Split', '#ff914e', 'A burning fissure consumes 2 charge.'],
  ['Solar Eclipse', '#ffcc63', 'The eclipse shortens the next recovery.'],
  ['Undertow', '#56bcff', 'A tidal surge pulls the horde closer.'],
  ['Forge Burst', '#ff6340', 'Lava hatches a Firewing.'],
  ['Gravity Well', '#c18aff', 'The vortex adds 2s to spells on cooldown.'],
  ['Bone Spire', '#e0edff', 'Two wisps rise from the fault.'],
  ['Iron Tremor', '#ff5247', 'The quake reinforces a minion with extra armor.'],
  ['Judgment', '#ffa4ea', 'Falling blades seal Chain for 5s.'],
  ['World Eater', '#ff365f', 'Each rupture speeds up the next cast, up to 24%.']
].map(([name, color, description]) => ({name, color, description}));

// Opposing lanes, with different distances from the centre. Keep large wings
// inside the viewport and leave space for the mage and the spell bar.
const pads = [
  [1280,315], [390,579], [675,228], [1200,586],
  [301,333], [1030,620], [1060,239], [505,440],
  [1303,485], [490,261], [625,620], [1140,393]
];

// Colossi are taller and wider and sit lower relative to their origin.
const giantPads = [
  [1260,303], [390,488], [920,188], [1230,506],
  [343,296], [1095,502], [525,227], [1280,386],
  [316,403], [1110,230], [482,514], [1165,356]
];

// How each move travels. air: share of a full leap's height. path: eased share of the way at time k.
// dur: longest it may take. Ground moves bend around the mage instead of running through it.
const smooth = k => k*k*(3-2*k);
export const MOVES = {
  leap:   {air:1,   dur:.68, path:k => k},              // ballistic: steady across, gravity arcs it
  glide:  {air:.32, dur:.95, path:smooth},              // wings: eases off, floats low, settles
  charge: {air:0,   dur:.9,  path:smooth},              // heavy: builds speed, then brakes hard
  dash:   {air:0,   dur:.42, path:k => 1-(1-k)**3},     // burst off the mark, skids to a stop
  blink:  {air:0,   dur:.72, snap:1, path:k => k<.5 ? 0 : 1},   // dissolves, reforms elsewhere
  sink:   {air:0,   dur:.86, snap:1, path:k => k<.5 ? 0 : 1}    // sinks into the floor, erupts elsewhere
};
// Each arena's guardian has its own repertoire, cycled after the entrance leap.
const REPERTOIRE = [
  ['charge','leap'], ['dash','leap','dash'], ['blink','glide'],
  ['sink','charge','leap'], ['dash','blink','leap'], ['blink','blink','glide'],
  ['sink','charge'], ['dash','leap','blink'], ['glide','blink','dash'],
  ['sink','blink','leap','dash']
];

export function prepareJump(run, u, delay) {
  // A walking guardian can be hit during a jump. Keep its current trajectory.
  if (u.jump) return;
  const sites = u.anchored ? giantPads : pads;
  let index = (u.pad ?? (run.level * 5 + 11)) + 1;
  for (let i=0; i<sites.length; i++,index++) {
    const [x,y] = sites[index % sites.length];
    if (Math.hypot(x-u.x,y-u.y) >= 490) break;
  }
  u.pad = index % sites.length;
  const [x,y] = sites[u.pad];
  const list = REPERTOIRE[run.level % REPERTOIRE.length],
    style = u.moves == null ? 'leap' : list[u.moves % list.length];
  u.moves = (u.moves ?? -1) + 1;
  const duration = Math.min(MOVES[style].dur, delay * .76);
  // Push the middle of a ground path out from the mage so nothing runs through the centre.
  const mx = (u.x+x)/2-CX, my = (u.y+y)/2-CY, d = Math.hypot(mx,my) || 1, push = MOVES[style].air ? 0 : Math.max(0,330-d);
  u.jump = {x, y, fromX:u.x, fromY:u.y, duration, progress:0, style, bx:mx/d*push, by:my/d*push*.6, travel:0, vx:0, vy:0, ax:0};
  u.rest = delay;
  u.channel = 0;
  u.kick = 0;
}

export function stepJump(run, u, dt) {
  const j = u.jump;
  if (!j) return;
  const move = MOVES[j.style || 'leap'];
  u.rest = Math.max(0, u.rest-dt);
  const k = clamp(1-u.rest/j.duration);
  if (k > 0 && !j.progress) run.notify('leap', u);
  j.progress = k;
  const s = move.path(k), bend = 4*s*(1-s), px = u.x, py = u.y;
  u.x = mix(j.fromX, j.x, s) + j.bx*bend;
  u.y = mix(j.fromY, j.y, s) + j.by*bend;
  u.lift = clamp(u.y - (u.anchored ? 218 : 198), 0, 195) * 4*k*(1-k) * move.air;
  // Real velocity and acceleration, so the body can lean into a burst and back against the brake.
  if (dt > 0 && k > 0 && !move.snap) {
    const vx = (u.x-px)/dt, vy = (u.y-py)/dt;
    j.ax = mix(j.ax, (vx-j.vx)/dt, .35);
    j.vx = vx; j.vy = vy;
    j.travel += Math.hypot(u.x-px, u.y-py);
  }
  const dx = (u.x-CX)/614, dy = (u.y-CY)/280;
  u.a = Math.atan2(dy,dx);
  u.r = Math.hypot(dx,dy);
  if (u.rest > 1e-7) return;
  Object.assign(u,{jump:null, lift:0, rest:0, x:j.x, y:j.y});
  if (u.anchored) run.windup(u);
  run.notify('slam',u);
}

export function resolveSignature(run, u) {
  switch (run.level) {
    case 0: run.timers[1] += 3; break;
    case 1: run.charge = Math.max(0,run.charge-2); break;
    case 2: u.quick = true; break;
    case 3:
      for (const v of run.units) if (v.live && !v.guardian) v.r = Math.max(.23,v.r-.14);
      break;
    case 4: run.spawn('fast',u.a+.5,.9); break;
    case 5: run.timers = run.timers.map(t => t > 0 ? t+2 : 0); break;
    case 6:
      for (const offset of [-.45,.45]) run.spawn('shard',u.a+offset,.81);
      break;
    case 7: {
      const target = run.nearest().find(v => !v.guardian && v.max < 3);
      if (target) { target.hp++; target.max++; }
      break;
    }
    case 8: run.timers[0] = Math.max(run.timers[0],5); break;
    case 9:
      u.hunger = Math.min(3,(u.hunger || 0)+1);
      u.chargeTime = u.baseCharge*(1-.08*u.hunger);
      break;
  }
}
