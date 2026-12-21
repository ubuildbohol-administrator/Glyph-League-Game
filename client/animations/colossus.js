// The demon colossus of every third stage, a real 3D mesh: horned, winged and burning from within.
// It leaps between lanes, telegraphs every attack with its whole body, staggers when dodged and shatters when felled.
import { sin, cos, clamp, PI } from '../../engine/math.js';
import { lathe, tube, blade, join, curve, taper, rotX, rotY, rotZ, add, sub, mul, rgb, render, flame, skin } from './mesh.js';
import { ATLAS } from '../paint.js';
import { drawGiant } from './monsters.js';

// Three original demons: the Cinder Tyrant look (III), the Void Archfiend (VI), the Blood Seraph (IX).
const LOOKS = [
  { armor: '#1b1214', skin: '#3a0d10', bone: '#d8c3a0', hot: '#ff5a1a', eye: '#ffd36a', rim: '#ff7a3a', fire: '#ff6a14', core: '#ffe6a0' },
  { armor: '#140c1e', skin: '#24103a', bone: '#cdbbe8', hot: '#b06bff', eye: '#e8d6ff', rim: '#9d7bff', fire: '#9a55ff', core: '#f2e6ff' },
  { armor: '#2a1520', skin: '#4a0f1e', bone: '#f0e2e8', hot: '#ff2d55', eye: '#ff2d55', rim: '#ff6a8a', fire: '#ff2d55', core: '#ffd0dc' }
];
const NECK = [0, .12, .02],
  HINGE = [0, .15, .03],
  SHOULDER = [.33, .02, 0],
  WING = [.16, .08, -.12];
const TOOTH = '#efe6d2';
const cache = new Map(),
  skins = new Map();

// The rest pose the boss's portrait is projected onto; same part order as the pose below.
function rest(M, kind) {
  const head = q => add(mul(sub(q, NECK), 1.45), NECK),
    arm = s => q => add([s * q[0], q[1], q[2]], [s * SHOULDER[0], SHOULDER[1], SHOULDER[2]]),
    wing = s => q => add(rotY([s * q[0], q[1], q[2]], s * -.5), [s * WING[0], WING[1], WING[2]]);
  return [[M.wing, wing(1)], [M.wing, wing(-1)], [M.crown, kind === 2 ? q => q : head], [M.body, q => q], [M.head, head], [M.jaw, head], [M.arm, arm(1)], [M.arm, arm(-1)]];
}

function build(kind, low) {
  const L = LOOKS[kind],
    seg = low ? 6 : 10;
  // Molten veins run through the plate: 'crack' faces that always smoulder and blaze when enraged.
  const body = lathe([[.05, .1], [.19, .08], [.29, .03], [.31, -.05], [.26, -.15], [.2, -.26], [.14, -.36], [.07, -.44], [0, -.48]], seg, L.armor, .6, (k, j) => (j * 3 + k * 5) % 7 === 0);
  for (const s of [-1, 1]) {
    join(body, lathe([[0, .14], [.07, .13], [.11, .09], [.13, .03], [.12, -.03]], seg, L.armor, 1, (k, j) => (k + j) % 5 === 0), [s * .33, 0, 0]);
    for (let k = 0; k < 3; k++) {
      const base = [s * (.27 + k * .05), .12 - k * .02, -.02 + k * .03];
      join(body, tube(curve(3, q => add(base, [s * (.05 + .09 * q), .18 * q, -.03 * q])), taper(3, .028, 0), 4, L.bone));
    }
  }
  const head = lathe([[0, .37], [.06, .365], [.1, .34], [.13, .3], [.145, .25], [.14, .2], [.125, .16], [.1, .13]], seg, L.armor, .92);
  head.v = head.v.map(q => add(q, [0, 0, .03]));
  join(head, tube(curve(6, q => [(q - .5) * .26, .245 + .02 * sin(q * PI), .13 - .03 * Math.abs(q - .5)]), taper(6, .018, .018), 4, L.bone));
  for (let j = -3; j <= 3; j++) join(head, tube([[j * .024, .14, .115 - Math.abs(j) * .008], [j * .022, .09, .12 - Math.abs(j) * .008]], [.01, 0], 3, TOOTH));
  const jaw = lathe([[.1, .135], [.095, .1], [.075, .07], [.035, .052], [0, .048]], seg, L.armor, .96);
  jaw.v = jaw.v.map(q => add(q, [0, 0, .03]));
  for (let j = -3; j <= 3; j++) join(jaw, tube([[j * .022, .075, .11 - Math.abs(j) * .008], [j * .022, .125, .112 - Math.abs(j) * .008]], [.01, 0], 3, TOOTH));
  const crown = { v: [], f: [] },
    n = low ? 6 : 12;
  if (kind === 0) {
    // Ram horns curling out, down and forward.
    for (const s of [-1, 1]) join(crown, tube(curve(n, q => [s * (.1 + .2 * q - .05 * sin(q * 5)), .31 + .14 * sin(q * 2.6) - .18 * q * q, -.02 - .12 * sin(q * PI) + .16 * q * q]), taper(n, .05, .004), 6, L.bone));
  } else if (kind === 1) {
    // Two great horns raked back over a fan of burning spikes.
    for (const s of [-1, 1]) join(crown, tube(curve(n, q => [s * (.08 + .1 * q), .32 + .3 * q, -.04 - .16 * q * q]), taper(n, .045, 0), 6, L.bone));
    for (let k = 0; k < 7; k++) {
      const b = (k - 3) * .32;
      join(crown, tube(curve(3, q => [sin(b) * (.09 + .26 * q), .27 + cos(b) * (.05 + .24 * q), -.08]), taper(3, .02, 0), 4, L.hot, 'hot'));
    }
  } else {
    // Swept horns, six blade wings and a broken halo.
    for (const s of [-1, 1]) join(crown, tube(curve(n, q => [s * (.09 + .22 * q), .32 + .12 * q - .05 * q * q, -.03 - .1 * q]), taper(n, .04, 0), 6, L.bone));
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) join(crown, blade([s * .18, .02 + k * .05, -.08], [s * (.62 - k * .1), .38 - k * .22, -.16], .045, k ? L.skin : L.bone, k === 0 && 'crack'));
    join(crown, tube(curve(n + 4, q => [Math.cos(.6 + q * 5) * .21, .5 + sin(.6 + q * 5) * .06, -.04]), taper(n + 4, .012, .012), 4, L.hot, 'hot'));
  }
  // Bat wings with bone fingers and torn membranes (the seraph's blades replace them).
  const wing = { v: [], f: [] };
  if (kind < 2) {
    const tips = [[.78, .46, -.14], [.86, .12, -.16], [.66, -.2, -.12]],
      elbow = [.32, .24, -.06];
    join(wing, tube([[0, 0, 0], elbow], [.03, .025], 4, L.bone));
    for (const tip of tips) {
      join(wing, tube([elbow, tip], [.022, .004], 4, L.bone));
      join(wing, blade([0, 0, 0], tip, .16, L.skin, 'crack', [0, 0, 1]));
    }
  }
  const arm = tube([[0, 0, 0], [.17, -.15, .06], [.24, -.33, .22]], [.075, .06, .045], 6, L.armor);
  for (let k = -1; k <= 1; k++) join(arm, tube(curve(3, q => [.24 + k * .035 + .02 * q * k, -.33 - .1 * q + .03 * q * q, .22 + .12 * q - .06 * q * q]), taper(3, .022, 0), 4, L.bone));
  return { L, body, head, jaw, crown, wing, arm };
}

// Draws the colossus at u, or its shattering when death > 0. Returns where its eyes, mouth and claws are.
// Reuse just the local pose between mesh updates. The jump, landing shadow
// and projectile origins remain in world space and move on every frame.
export function drawColossus(p, u, death = 0) {
  // The baked Hyper3D model, once its sheet has loaded; the mesh demon stands in until then.
  const baked = drawGiant(p, u, death || (u.live ? 0 : 1e-3));
  if (baked) return baked;
  if (death || !u.live) return pose(p, u, death);
  const main = p.c, detail = p.detail ?? 2;
  const cache = u.poseCache ??= {canvas:document.createElement('canvas')};
  const scale = Math.min(1.15, main.canvas.width / 1600);
  const stamp = [detail, scale, p.opts.low, u.attack, u.enraged, !!u.fxFlash].join('/');
  // Defer one pose when the scenery updates, unless the attack changed.
  const age = p.clock - cache.time;
  if (cache.stamp !== stamp || age > .09 || (!p.refreshedFloor && age >= [1/16,1/20,1/28][detail] - .001)) {
    const sheet = cache.canvas;
    if (sheet.width !== Math.ceil(800*scale)) {
      sheet.width = Math.ceil(800*scale);
      sheet.height = Math.ceil(660*scale);
    }
    const ctx = sheet.getContext('2d');
    ctx.resetTransform();
    ctx.clearRect(0,0,sheet.width,sheet.height);
    ctx.setTransform(scale,0,0,scale,(400-u.x)*scale,(300-u.y)*scale);
    p.c = ctx;
    try {
      cache.ports = pose(p,u,0);
      Object.assign(cache,{x:u.x,y:u.y,time:p.clock,stamp});
    } finally { p.c = main; }
  }
  main.drawImage(cache.canvas,u.x-400,u.y-300,cache.canvas.width/scale,cache.canvas.height/scale);
  const move = ([x,y]) => [x+u.x-cache.x,y+u.y-cache.y];
  const {eyes,mouth,hands} = cache.ports;
  return {mouth:move(mouth),eyes:eyes.map(move),hands:hands.map(move)};
}

function pose(p, u, death) {
  const kind = Math.min(2, Math.floor(p.run.level / 3)),
    low = !!p.opts.low || !p.detail,
    key = kind + (low ? 'l' : '');
  if (!cache.has(key)) cache.set(key, build(kind, low));
  const M = cache.get(key),
    L = M.L,
    t = u.fxFrozenAt ?? p.clock,
    w = u.size * .8,
    rage = u.enraged ? 1 : 0,
    roar = clamp(u.roar || 0),
    ch = death ? 0 : clamp(u.channel || 0),
    att = death ? null : u.attack,
    stag = clamp(u.stagger || 0),
    swing = clamp(u.swing || 0),
    flash = clamp((u.fxFlash || 0) / .17);
  // Meteor Rain raises both arms to the sky, Inferno Tide draws a claw back to sweep, Hellfire Volley opens the jaw.
  const slam = att === 'meteor' ? ch : 0,
    claw = att === 'tide' ? ch : 0,
    breath = att === 'volley' ? ch : 0;
  // It trembles as a blow builds and shakes with fury once enraged.
  const quake = (Math.max(0, ch - .6) * 8 + rage * 1.5) * sin(t * 53);
  const ox = u.x + (u.fxp || 0) * (u.fxdx || 0) + quake,
    oy = u.y + 64 + (u.fxp || 0) * (u.fxdy || 0) * .6 + sin(t * 1.3) * 5 + slam * 30;
  // Pose: sway, lean over the arena, the head tracking; every attack has its own wind-up.
  const yaw = (u.fxTurn || 0) + .2 * sin(t * .37) - claw * .35 + rage * .04 * sin(t * 9),
    lean = .16 + slam * .3 - breath * .12 - stag * .25 + swing * .25,
    breathe = 1 + .015 * sin(t * (rage ? 3.2 : 1.6)),
    hy = .22 * sin(t * .53 + 1) * (1 - ch),
    hp = .1 - roar * .16 - breath * .45 + swing * .3 - stag * .3,
    jawA = .06 + .08 * Math.max(0, sin(t * .9)) ** 4 + roar * .55 + breath * .7 + swing * .4;
  const bodyT = q => add(rotX(rotY(mul(q, breathe), yaw), lean), [0, -.04, 0]);
  const headT = q => bodyT(add(rotX(rotY(mul(sub(q, NECK), 1.45), hy), hp), NECK));
  const jawT = q => headT(add(rotX(sub(q, HINGE), jawA), HINGE));
  const crownT = kind === 2 ? q => bodyT([q[0] * (1 + .06 * sin(t * 2)), q[1] + .02 * sin(t * 2 + Math.abs(q[0]) * 6), q[2]]) : headT;
  // Arms: both rise overhead for a slam, the right draws back to rake, and they crash down on the strike.
  const raise = s => (u.fxRaise || (u.jump && !p.opts.low ? sin(Math.PI*u.jump.progress) : 0)) + slam * 1.3 + (s > 0 ? claw * 1.1 : 0) + roar * .6;
  const armT = s => q => bodyT(add(rotX(rotZ([s * q[0], q[1], q[2]], s * (.12 * sin(t * .8 + s) + raise(s) - swing * .5)), -raise(s) * .7 + swing * .6 + .1 * sin(t * .6)), [s * SHOULDER[0], SHOULDER[1], SHOULDER[2]]));
  const flap = sin(t * (rage ? 2.6 : 1.4)) * .35 + slam * .5;
  const wingT = s => q => bodyT(add(rotY(rotZ([s * q[0], q[1], q[2]], s * flap), s * -.5), [s * WING[0], WING[1], WING[2]]));
  const parts = [[M.wing, wingT(1)], [M.wing, wingT(-1)], [M.crown, crownT], [M.body, bodyT], [M.head, headT], [M.jaw, jawT], [M.arm, armT(1)], [M.arm, armT(-1)]];
  const c = p.c,
    hot = rage ? '#ff3b2a' : L.hot;
  c.save();
  c.globalAlpha *= 1 - clamp((death - .55) / .45);
  if (!death) {
    // Scorched ground and a lava glow pooled beneath it.
    p.glow(ox, oy + w * .5, w * .9, L.fire, .3 + .1 * sin(t * 3) + rage * .2, .15);
    p.glow(ox, oy - w * .1, w * 1.05, '#05010c', .85, .1);
    p.glow(ox, oy - w * .15, w * .95, rage ? '#ff1a2e' : L.rim, .22 + .08 * sin(t * 2) + ch * .3, .2);
  }
  // The boss's 2D portrait is painted over the whole demon as its skin.
  const art = p.images?.cast;
  if (art && !skins.has(key)) skins.set(key, skin(art, ATLAS[7], rest(M, kind)));
  const uv = art && skins.get(key);
  const at = render(p, parts.map(([m, T], i) => [m, T, uv && uv[i]]), { skin: art, texel: 54, x: ox, y: oy, w, pitch: 0, F: 2.6, rim: rgb(rage ? '#ff3048' : L.rim).map(v => v * .5), hot: rgb(hot), glow: .12 + .88 * rage + ch * .35, flash: flash * .85, fog: -.02, shatter: death, core: [0, 0, 0] });
  const eyes = [-1, 1].map(s => at(headT([s * .052, .225, .135]))),
    mouth = at(jawT([0, .1, .11])),
    hands = [1, -1].map(s => at(armT(s)([.26, -.42, .3])));
  if (death < .5) {
    const pulse = .55 + .45 * sin(t * 6),
      fire = rage ? '#ff3b2a' : L.fire;
    // Flames crown its head and pour off its shoulders; they roar higher as it rages and winds up.
    const blaze = 1 + rage * .5 + ch * .6;
    for (const q of [[0, .36, -.02], [-.09, .33, -.04], [.09, .33, -.04]]) {
      const [x, y] = at(headT(q));
      flame(p, x, y, w * .045 * blaze, t * 1.1 + q[0] * 20, fire, L.core);
    }
    for (const s of [-1, 1]) for (const dx of [0, .06]) {
      const [x, y] = at(bodyT([s * (.3 + dx), .15, 0]));
      flame(p, x, y, w * .04 * blaze, t * .9 + s + dx * 30, fire, L.core);
    }
    p.glow(mouth[0], mouth[1], w * (.06 + jawA * .25 + breath * .2), hot, .5 + roar * .5 + breath * .5);
    for (const [x, y] of eyes) {
      p.glow(x, y, w * (.07 + .02 * pulse + ch * .05), rage ? '#ff2236' : L.eye, .95);
      p.star(x, y, w * .022, '#ffffff', t * 2);
    }
    // Claws glow as they draw back to strike.
    if (claw || slam) for (const [x, y] of hands) p.glow(x, y, w * .08 * (claw + slam), hot, .8);
    if (!low) {
      // Embers stream upward and smoke swallows the base of the torso.
      for (let i = 0; i < 14; i++) {
        const k = (t * .35 + i / 14) % 1;
        p.glow(ox + sin(i * 2.3 + t * .4) * w * .42, oy + w * (.2 - k * .9), w * .012, fire, sin(k * PI) * (.8 + rage * .2));
      }
      for (let i = 0; i < 16; i++) {
        const k = (t * .25 + i / 16) % 1;
        p.glow(ox + sin(i * 2.3 + t * .3) * w * .32, oy + w * (.58 - k * .34), w * (.1 + k * .12), '#06030c', sin(k * PI) * .8);
      }
    }
  }
  c.restore();
  return { eyes, mouth, hands };
}
