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
  const duration = Math.min(.68, delay * .76);
  u.jump = {x, y, fromX:u.x, fromY:u.y, duration, progress:0};
  u.rest = delay;
  u.channel = 0;
  u.kick = 0;
}

export function stepJump(run, u, dt) {
  const j = u.jump;
  if (!j) return;
  u.rest = Math.max(0, u.rest-dt);
  const k = clamp(1-u.rest/j.duration);
  if (k > 0 && !j.progress) run.notify('leap', u);
  j.progress = k;
  u.x = mix(j.fromX, j.x, k);
  u.y = mix(j.fromY, j.y, k);
  u.lift = clamp(u.y - (u.anchored ? 218 : 198), 0, 195) * 4*k*(1-k);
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
