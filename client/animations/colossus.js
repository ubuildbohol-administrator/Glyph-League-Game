// The colossus of every third stage, drawn as a real 3D mesh: low-poly, flat-lit, depth sorted.
// Model space: y up, z toward the viewer, one unit is the boss's size in pixels.
import { sin, cos, clamp, TAU, PI } from '../../engine/math.js';

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
const rotX = (p, a) => [p[0], p[1] * cos(a) - p[2] * sin(a), p[1] * sin(a) + p[2] * cos(a)];
const rotY = (p, a) => [p[0] * cos(a) + p[2] * sin(a), p[1], -p[0] * sin(a) + p[2] * cos(a)];
const rotZ = (p, a) => [p[0] * cos(a) - p[1] * sin(a), p[0] * sin(a) + p[1] * cos(a), p[2]];

// A face's e: 'hot' always glows, 'crack' glows only once the colossus is enraged.
function join(m, n, shift = [0, 0, 0]) {
  const o = m.v.length;
  m.v.push(...n.v.map(q => add(q, shift)));
  for (const f of n.f) m.f.push({ ...f, i: f.i.map(k => k + o) });
  return m;
}
// Surface of revolution from [radius, y] pairs, top to bottom. sz flattens it front to back.
function lathe(profile, segs, color, sz = 1, glow = () => false) {
  const m = { v: [], f: [] };
  for (const [r, y] of profile) for (let j = 0; j < segs; j++) {
    const a = j * TAU / segs;
    m.v.push([r * cos(a), y, r * sin(a) * sz]);
  }
  for (let k = 0; k + 1 < profile.length; k++) for (let j = 0; j < segs; j++) {
    const j1 = (j + 1) % segs;
    m.f.push({ i: [k * segs + j, k * segs + j1, (k + 1) * segs + j1, (k + 1) * segs + j], c: rgb(color), e: glow(k, j) && 'crack' });
  }
  return m;
}
// A tapering tube along a path; a radius of 0 makes a point.
function tube(path, radii, segs, color, e = false) {
  const m = { v: [], f: [] };
  path.forEach((p, k) => {
    const t = unit(sub(path[Math.min(k + 1, path.length - 1)], path[Math.max(k - 1, 0)]));
    const n1 = unit(cross(t, Math.abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0])),
      n2 = cross(t, n1);
    for (let j = 0; j < segs; j++) {
      const a = j * TAU / segs;
      m.v.push(add(p, mul(add(mul(n1, cos(a)), mul(n2, sin(a))), radii[k])));
    }
  });
  for (let k = 0; k + 1 < path.length; k++) for (let j = 0; j < segs; j++) {
    const j1 = (j + 1) % segs;
    m.f.push({ i: [k * segs + j, k * segs + j1, (k + 1) * segs + j1, (k + 1) * segs + j], c: rgb(color), e });
  }
  return m;
}
const curve = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
const taper = (n, a, b) => curve(n, s => a + (b - a) * s);
// A flat blade from root to tip.
function blade(root, tip, width, color, e = false) {
  const side = mul(unit(cross(sub(tip, root), [0, 0, 1])), width);
  return { v: [add(root, side), add(mul(add(root, tip), .5), mul(side, 1.6)), tip, sub(root, side)], f: [{ i: [0, 1, 2, 3], c: rgb(color), e }] };
}

// Three original colossi: the Eclipse King (III), the Starless King (VI), the Fallen Seraph (IX).
const LOOKS = [
  { armor: '#1c1530', bone: '#d4a94a', hot: '#ffcc66', eye: '#ffe38a', rim: '#cca8ff' },
  { armor: '#120d1c', bone: '#5d43ad', hot: '#a77bff', eye: '#d2b6ff', rim: '#9d7bff' },
  { armor: '#6e6478', bone: '#e7dcef', hot: '#ff6fcf', eye: '#ff2d55', rim: '#ff8af2' }
];
const NECK = [0, .12, .02],
  HINGE = [0, .15, .03],
  SHOULDER = [.33, .02, 0];
const TOOTH = '#efe6d2';
const cache = new Map();

function build(kind, low) {
  const L = LOOKS[kind],
    seg = low ? 6 : 10;
  const body = lathe([[.05, .1], [.19, .08], [.29, .03], [.31, -.05], [.26, -.15], [.2, -.26], [.14, -.36], [.07, -.44], [0, -.48]], seg, L.armor, .6, (k, j) => (j * 3 + k * 5) % 9 === 0);
  for (const s of [-1, 1]) {
    join(body, lathe([[0, .14], [.07, .13], [.11, .09], [.13, .03], [.12, -.03]], seg, L.armor), [s * .33, 0, 0]);
    for (let k = 0; k < 3; k++) {
      const base = [s * (.27 + k * .05), .12 - k * .02, -.02 + k * .03];
      join(body, tube(curve(3, q => add(base, [s * (.05 + .09 * q), .18 * q, -.03 * q])), taper(3, .028, 0), 4, L.bone));
    }
  }
  const head = lathe([[0, .37], [.06, .365], [.1, .34], [.13, .3], [.145, .25], [.14, .2], [.125, .16], [.1, .13]], seg, L.armor, .92);
  head.v = head.v.map(q => add(q, [0, 0, .03]));
  // Brow ridge and upper fangs.
  join(head, tube(curve(6, q => [(q - .5) * .26, .245 + .02 * sin(q * PI), .13 - .03 * Math.abs(q - .5)]), taper(6, .018, .018), 4, L.bone));
  for (let j = -3; j <= 3; j++) join(head, tube([[j * .024, .14, .115 - Math.abs(j) * .008], [j * .022, .1, .12 - Math.abs(j) * .008]], [.009, 0], 3, TOOTH));
  const jaw = lathe([[.1, .135], [.095, .1], [.075, .07], [.035, .052], [0, .048]], seg, L.armor, .96);
  jaw.v = jaw.v.map(q => add(q, [0, 0, .03]));
  for (let j = -3; j <= 3; j++) join(jaw, tube([[j * .022, .075, .11 - Math.abs(j) * .008], [j * .022, .115, .112 - Math.abs(j) * .008]], [.009, 0], 3, TOOTH));
  const crown = { v: [], f: [] },
    n = low ? 6 : 12;
  if (kind === 0) {
    // Ram horns curling out, down and forward, and an eclipse ring behind the head.
    for (const s of [-1, 1]) join(crown, tube(curve(n, q => [s * (.1 + .2 * q - .05 * sin(q * 5)), .31 + .14 * sin(q * 2.6) - .18 * q * q, -.02 - .12 * sin(q * PI) + .16 * q * q]), taper(n, .05, .004), 6, L.bone));
    join(crown, tube(curve(n * 2, q => [cos(q * TAU) * .21, .29 + sin(q * TAU) * .21, -.16]), taper(n * 2, .01, .01), 4, L.hot, 'hot'));
  } else if (kind === 1) {
    // A crown of black spikes fanned behind the head like a dead star.
    for (let k = 0; k < 9; k++) {
      const b = (k - 4) * .3;
      join(crown, tube(curve(3, q => [sin(b) * (.09 + .32 * q), .27 + cos(b) * (.06 + .3 * q), -.07]), taper(3, .022, 0), 4, k % 2 ? L.hot : L.armor, k % 2 ? 'hot' : false));
    }
  } else {
    // Six blade wings and a broken halo.
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) join(crown, blade([s * .18, .02 + k * .05, -.08], [s * (.62 - k * .1), .38 - k * .22, -.16], .045, k ? L.armor : L.bone, k === 0 && 'crack'));
    join(crown, tube(curve(n + 4, q => [cos(.6 + q * 5) * .21, .46 + sin(.6 + q * 5) * .06, -.04]), taper(n + 4, .012, .012), 4, L.hot, 'hot'));
  }
  const arm = tube([[0, 0, 0], [.17, -.15, .06], [.24, -.33, .22]], [.075, .06, .045], 6, L.armor);
  for (let k = -1; k <= 1; k++) join(arm, tube(curve(3, q => [.24 + k * .035 + .02 * q * k, -.33 - .1 * q + .03 * q * q, .22 + .12 * q - .06 * q * q]), taper(3, .02, 0), 4, L.bone));
  return { L, body, head, jaw, crown, arm };
}

// Draws the colossus at u, or its shattering when death > 0. Returns its eye and mouth positions.
export function drawColossus(p, u, death = 0) {
  const kind = Math.min(2, Math.floor(p.run.level / 3)),
    low = !!p.opts.low,
    key = kind + (low ? 'l' : '');
  if (!cache.has(key)) cache.set(key, build(kind, low));
  const M = cache.get(key),
    L = M.L,
    t = p.clock,
    w = u.size * .8,
    rage = u.enraged ? 1 : 0,
    roar = clamp(u.roar || 0),
    ch = death ? 0 : u.channel || 0,
    flash = clamp((u.fxFlash || 0) / .17);
  const ox = u.x + (u.fxp || 0) * (u.fxdx || 0),
    oy = u.y + 64 + (u.fxp || 0) * (u.fxdy || 0) * .6 + sin(t * 1.3) * 5;
  // Pose: a slow sway, a lean over the arena, the head tracking, the jaw opening to summon or drain.
  const yaw = .2 * sin(t * .37) + rage * .04 * sin(t * 9),
    breath = 1 + .015 * sin(t * (rage ? 3.2 : 1.6)),
    hy = .22 * sin(t * .53 + 1),
    hp = .1 - roar * .16 + ch * .1,
    jawA = .06 + .08 * Math.max(0, sin(t * .9)) ** 4 + roar * .55 + ch * .3;
  const bodyT = q => add(rotX(rotY(mul(q, breath), yaw), .16), [0, -.04, 0]);
  const headT = q => bodyT(add(rotX(rotY(mul(sub(q, NECK), 1.45), hy), hp), NECK));
  const jawT = q => headT(add(rotX(sub(q, HINGE), jawA), HINGE));
  const crownT = kind === 2 ? q => bodyT([q[0] * (1 + .06 * sin(t * 2)), q[1] + .02 * sin(t * 2 + Math.abs(q[0]) * 6), q[2]]) : kind === 0 ? q => headT(q[2] < -.14 ? add(rotZ(sub(q, [0, .29, 0]), t * .3), [0, .29, 0]) : q) : headT;
  // Arms reach toward the arena, swing up as it roars and pull back while it drains.
  const armT = s => q => bodyT(add(rotX(rotZ([s * q[0], q[1], q[2]], s * (.12 * sin(t * .8 + s) + roar * .6 - ch * .2)), -roar * .35 + .1 * sin(t * .6)), [s * SHOULDER[0], SHOULDER[1], SHOULDER[2]]));
  const F = 2.6,
    project = q => {
      const k = F / (F - q[2]);
      return [ox + q[0] * w * k, oy - q[1] * w * k];
    };
  const light = unit([-.45, .55, .7]),
    half = unit(add(unit([-.45, .55, .7]), [0, 0, 1])),
    under = unit([0, -.8, .45]),
    rim = rgb(rage ? '#ff3048' : L.rim),
    hot = rgb(rage ? '#ff3b2a' : L.hot);
  const faces = [];
  const collect = (m, T) => {
    const v = m.v.map(T);
    for (const f of m.f) {
      let pts = f.i.map(k => v[k]);
      let nrm = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
      if (!nrm[0] && !nrm[1] && !nrm[2]) nrm = unit(cross(sub(pts[2], pts[1]), sub(pts[3] || pts[0], pts[1])));
      // Two-sided lighting: always light the side that faces the viewer.
      if (nrm[2] < 0) nrm = mul(nrm, -1);
      if (death) {
        // Shatter: every plate flies outward from the core and falls.
        const mid = mul(pts.reduce(add), 1 / pts.length),
          d = death * (1.1 + .5 * sin(f.i[0] * 7.1));
        const shift = add(mul(unit(mid), d * .7), [0, -d * d * .9, 0]);
        pts = pts.map(q => add(q, shift));
      }
      faces.push({ low: pts.reduce((s, q) => s + q[1], 0) / pts.length, pts: pts.map(project), z: pts.reduce((s, q) => s + q[2], 0) / pts.length, n: nrm, c: f.c, e: f.e });
    }
  };
  collect(M.crown, crownT);
  collect(M.body, bodyT);
  collect(M.head, headT);
  collect(M.jaw, jawT);
  collect(M.arm, armT(1));
  collect(M.arm, armT(-1));
  faces.sort((a, b) => a.z - b.z);
  const c = p.c;
  c.save();
  c.globalAlpha *= 1 - clamp((death - .55) / .45);
  if (!death) {
    p.glow(ox, oy - w * .1, w * 1.05, '#05010c', .85, .1);
    p.glow(ox, oy - w * .15, w * .95, rage ? '#ff1a2e' : L.rim, .22 + .08 * sin(t * 2) + ch * .25, .2);
  }
  c.lineJoin = 'round';
  c.lineWidth = .8;
  const pulse = .55 + .45 * sin(t * 6);
  for (const f of faces) {
    const lit = .08 + .92 * Math.max(0, f.n[0] * light[0] + f.n[1] * light[1] + f.n[2] * light[2]),
      back = Math.max(0, f.n[0] * under[0] + f.n[1] * under[1] + f.n[2] * under[2]) ** 2 * .85;
    // Key light, a coloured rim from the arena below and a hard specular glint on every plate.
    const spec = Math.max(0, f.n[0] * half[0] + f.n[1] * half[1] + f.n[2] * half[2]) ** 24 * .7;
    // Everything below the chest sinks into shadow.
    const fog = 1 - .9 * clamp((-.02 - f.low) / .38);
    let col = f.c.map((v, i) => (v * lit + rim[i] * back + 255 * spec) * fog);
    const g = f.e === 'hot' ? .55 + .3 * pulse : f.e ? rage * pulse : 0;
    if (g) col = col.map((v, i) => v + (hot[i] - v) * g);
    if (flash) col = col.map(v => v + (255 - v) * flash * .85);
    c.fillStyle = c.strokeStyle = 'rgb(' + col.map(v => Math.round(clamp(v, 0, 255))).join(',') + ')';
    c.beginPath();
    c.moveTo(f.pts[0][0], f.pts[0][1]);
    for (let k = 1; k < f.pts.length; k++) c.lineTo(f.pts[k][0], f.pts[k][1]);
    c.closePath();
    c.fill();
    c.stroke();
  }
  // Eyes and the furnace in its throat follow the head as it turns and opens.
  const eyes = [-1, 1].map(s => project(headT([s * .052, .225, .135]))),
    mouth = project(jawT([0, .1, .11]));
  if (death < .5) {
    p.glow(mouth[0], mouth[1], w * (.06 + jawA * .25), rage ? '#ff3b2a' : L.hot, .5 + roar * .5 + ch * .4);
    for (const [x, y] of eyes) {
      p.glow(x, y, w * (.07 + .02 * pulse + ch * .04), rage ? '#ff2236' : L.eye, .95);
      p.star(x, y, w * .022, '#ffffff', t * 2);
    }
    // Smoke swallows the base of the torso.
    if (!low) for (let i = 0; i < 16; i++) {
      const k = (t * .25 + i / 16) % 1;
      p.glow(ox + sin(i * 2.3 + t * .3) * w * .32, oy + w * (.58 - k * .34), w * (.1 + k * .12), '#06030c', sin(k * PI) * .8);
    }
  }
  c.restore();
  return { eyes, mouth };
}
