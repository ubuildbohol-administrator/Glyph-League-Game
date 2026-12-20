// A small 3D kit for the canvas: low-poly meshes, a camera tilted down over the arena, key light with a
// coloured rim and specular glint, painter's-order faces and cast shadows on the floor.
// Model space: y up from the feet, z toward the viewer, one unit is the creature's size in pixels.
import { sin, cos, clamp, TAU } from '../../engine/math.js';

export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
export const rotX = (p, a) => [p[0], p[1] * cos(a) - p[2] * sin(a), p[1] * sin(a) + p[2] * cos(a)];
export const rotY = (p, a) => [p[0] * cos(a) + p[2] * sin(a), p[1], -p[0] * sin(a) + p[2] * cos(a)];
export const rotZ = (p, a) => [p[0] * cos(a) - p[1] * sin(a), p[0] * sin(a) + p[1] * cos(a), p[2]];
// Rotate q about a pivot with fn.
export const about = (q, pivot, fn) => add(fn(sub(q, pivot)), pivot);
export const curve = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
export const taper = (n, a, b) => curve(n, s => a + (b - a) * s);

// Appends mesh n to m. A face's e: 'hot' always glows, 'crack' glows by the render's glow amount.
export function join(m, n, shift = [0, 0, 0]) {
  const o = m.v.length;
  m.v.push(...n.v.map(q => add(q, shift)));
  for (const f of n.f) m.f.push({ ...f, i: f.i.map(k => k + o) });
  return m;
}
export const mesh = (...parts) => parts.reduce((m, n) => join(m, n), { v: [], f: [] });
// Surface of revolution from [radius, y] pairs, top to bottom. sz flattens it front to back.
export function lathe(profile, segs, color, sz = 1, glow = () => false) {
  const m = { v: [], f: [] };
  for (const [r, y] of profile) for (let j = 0; j < segs; j++) {
    const a = j * TAU / segs;
    m.v.push([r * cos(a), y, r * sin(a) * sz]);
  }
  for (let k = 0; k + 1 < profile.length; k++) for (let j = 0; j < segs; j++) {
    const j1 = (j + 1) % segs,
      e = glow(k, j);
    m.f.push({ i: [k * segs + j, k * segs + j1, (k + 1) * segs + j1, (k + 1) * segs + j], c: rgb(color), e: e === true ? 'crack' : e });
  }
  return m;
}
// A tapering tube along a path; a radius of 0 makes a point.
export function tube(path, radii, segs, color, e = false) {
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
// A flat kite from root to tip (wing membrane, blade, fin), widened along side.
export function blade(root, tip, width, color, e = false, side = null) {
  const s = mul(unit(side || cross(sub(tip, root), [0, 0, 1])), width);
  return { v: [add(root, s), add(mul(add(root, tip), .5), mul(s, 1.6)), tip, sub(root, s)], f: [{ i: [0, 1, 2, 3], c: rgb(color), e }] };
}

const LIGHT = unit([-.45, .6, .65]),
  HALF = unit(add(LIGHT, [0, 0, 1])),
  UNDER = unit([0, -.8, .45]),
  CHAR = [26, 6, 10];

/* Draws parts, a list of [mesh, T] where T maps model points to world points.
   o: x, y the ground point on screen; w pixels per unit; pitch camera tilt; F camera distance;
      rim, hot [r,g,b]; glow 0..1 for 'crack' faces; flash 0..1 to white; char 0..1 to burnt;
      shadow to cast one on the floor; shatter 0..1 to blow the plates apart; fog height below which faces darken.
   Returns at(world point) -> [x, y] on screen, for eyes, mouths and effects. */
export function render(p, parts, o) {
  const c = p.c,
    pitch = o.pitch ?? .34,
    F = o.F ?? 3.2,
    w = o.w;
  const cam = q => rotX(q, pitch);
  const at = q => {
    const v = cam(q),
      k = F / (F - v[2]);
    return [o.x + v[0] * w * k, o.y - v[1] * w * k];
  };
  const faces = [];
  for (const [m, T] of parts) {
    const v = m.v.map(T);
    for (const f of m.f) {
      let pts = f.i.map(k => v[k]);
      if (o.shatter) {
        const mid = mul(pts.reduce(add), 1 / pts.length),
          d = o.shatter * (1.1 + .5 * sin(f.i[0] * 7.1));
        pts = pts.map(q => add(q, add(mul(unit(sub(mid, o.core || [0, .5, 0])), d * .7), [0, -d * d * .9, 0])));
      }
      faces.push({ world: pts, c: f.c, e: f.e });
    }
  }
  c.save();
  if (o.alpha != null) c.globalAlpha *= o.alpha;
  // Cast shadow: every face flattened onto the floor and pushed away from the key light.
  if (o.shadow && !p.opts.low) {
    c.save();
    c.globalAlpha *= .32;
    c.fillStyle = '#04020a';
    c.beginPath();
    for (const f of faces) {
      const s = f.world.map(q => at([q[0] + Math.max(0, q[1]) * .45, 0, q[2] - Math.max(0, q[1]) * .35]));
      c.moveTo(s[0][0], s[0][1]);
      for (let k = 1; k < s.length; k++) c.lineTo(s[k][0], s[k][1]);
    }
    c.fill('nonzero');
    c.restore();
  }
  for (const f of faces) {
    const v = f.world.map(cam);
    let n = unit(cross(sub(v[1], v[0]), sub(v[2], v[0])));
    if (!n[0] && !n[1] && !n[2] && v[3]) n = unit(cross(sub(v[2], v[1]), sub(v[3], v[1])));
    // Two-sided lighting: light whichever side faces the viewer.
    f.n = n[2] < 0 ? mul(n, -1) : n;
    f.z = v.reduce((s, q) => s + q[2], 0) / v.length;
    f.y = f.world.reduce((s, q) => s + q[1], 0) / v.length;
  }
  faces.sort((a, b) => a.z - b.z);
  const rim = o.rim || [120, 140, 200],
    hot = o.hot || [255, 190, 110],
    pulse = .7 + .3 * sin(p.clock * 6);
  c.lineJoin = 'round';
  c.lineWidth = .8;
  for (const f of faces) {
    const n = f.n,
      lit = .12 + .88 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]),
      back = Math.max(0, n[0] * UNDER[0] + n[1] * UNDER[1] + n[2] * UNDER[2]) ** 2 * .8,
      spec = Math.max(0, n[0] * HALF[0] + n[1] * HALF[1] + n[2] * HALF[2]) ** 24 * .6,
      fog = o.fog == null ? 1 : 1 - .85 * clamp((o.fog - f.y) / .38);
    let col = f.c.map((v, i) => (v * lit + rim[i] * back + 255 * spec) * fog);
    const g = f.e === 'hot' ? .65 + .3 * pulse : f.e ? (o.glow || 0) * pulse : 0;
    if (g) col = col.map((v, i) => v + (hot[i] - v) * g);
    if (o.char) col = col.map((v, i) => v + (CHAR[i] - v) * o.char);
    if (o.flash) col = col.map(v => v + (255 - v) * o.flash);
    c.fillStyle = c.strokeStyle = 'rgb(' + col.map(v => Math.round(clamp(v, 0, 255))).join(',') + ')';
    const s = f.world.map(at);
    c.beginPath();
    c.moveTo(s[0][0], s[0][1]);
    for (let k = 1; k < s.length; k++) c.lineTo(s[k][0], s[k][1]);
    c.closePath();
    c.fill();
    c.stroke();
  }
  c.restore();
  return at;
}

// A licking flame tongue, drawn additively: burning demons, fire breath, embers on the floor.
export function flame(p, x, y, size, t, color = '#ff6a14', core = '#ffe6a0') {
  const c = p.c,
    sway = sin(t * 9) * size * .2,
    h = size * (1.7 + .4 * sin(t * 13));
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createLinearGradient(x, y, x + sway, y - h);
  g.addColorStop(0, core);
  g.addColorStop(.35, color);
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x - size * .5, y);
  c.quadraticCurveTo(x - size * .55, y - h * .45, x + sway, y - h);
  c.quadraticCurveTo(x + size * .55, y - h * .45, x + size * .5, y);
  c.quadraticCurveTo(x, y + size * .35, x - size * .5, y);
  c.fill();
  c.restore();
}
