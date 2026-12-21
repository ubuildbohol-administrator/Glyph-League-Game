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
// unit(cross(b - a, c - a)) without the intermediate arrays: it runs for every face, every redraw.
function normal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2],
    x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}
const grow = (box, [x, y]) => {
  if (x < box[0]) box[0] = x;
  if (y < box[1]) box[1] = y;
  if (x > box[2]) box[2] = x;
  if (y > box[3]) box[3] = y;
};
export const rotX = (p, a) => [p[0], p[1] * cos(a) - p[2] * sin(a), p[1] * sin(a) + p[2] * cos(a)];
export const rotY = (p, a) => [p[0] * cos(a) + p[2] * sin(a), p[1], -p[0] * sin(a) + p[2] * cos(a)];
export const rotZ = (p, a) => [p[0] * cos(a) - p[1] * sin(a), p[0] * sin(a) + p[1] * cos(a), p[2]];
// Rotate q about a pivot with fn.
export const about = (q, pivot, fn) => add(fn(sub(q, pivot)), pivot);
export const curve = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
export const taper = (n, a, b) => curve(n, s => a + (b - a) * s);

// The opaque bounds of a painting inside its atlas box, so the skin is not stretched over empty margins.
const opaque = new Map();
function bounds(img, box) {
  const key = box.join();
  if (!opaque.has(key)) {
    const [a, b, w, h] = box,
      g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    g.canvas.width = w;
    g.canvas.height = h;
    g.drawImage(img, a, b, w, h, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 60) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    opaque.set(key, { rect: x1 > x0 ? [a + x0, b + y0, x1 - x0, y1 - y0] : box, d, box });
  }
  return opaque.get(key);
}

// Wraps a 2D portrait onto a model like a skin: projected from the front onto the parts in their rest pose,
// so the paint stays stuck to each limb as it moves. parts: [[mesh, restT]]; returns atlas pixels per vertex.
// Each face also takes its colour from the art under it, so even unpainted faces wear the portrait's colours.
export function skin(img, box, parts) {
  const { rect: [a, b, w, h], d, box: [bx, by, bw, bh] } = bounds(img, box),
    pos = parts.map(([m, T]) => m.v.map(T)),
    all = pos.flat(),
    xs = all.map(q => q[0]),
    ys = all.map(q => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pixel = (u, v) => {
    const x = clamp(Math.round(u - bx), 0, bw - 1), y = clamp(Math.round(v - by), 0, bh - 1), i = (y * bw + x) * 4;
    return d.slice(i, i + 4);
  };
  return pos.map((v, n) => {
    const uv = v.map(q => [a + (q[0] - x0) / (x1 - x0) * w, b + (y1 - q[1]) / (y1 - y0) * h]);
    const tint = parts[n][0].f.map(f => {
      // Average a few texels across the face; mostly transparent art keeps the model's own colour.
      const c = [0, 0, 0], k = f.i.length;
      let seen = 0,
        dark = null;
      for (const s of [...f.i.map(j => uv[j]), f.i.reduce((m, j) => [m[0] + uv[j][0] / k, m[1] + uv[j][1] / k], [0, 0])]) {
        const [cx, cy] = f.i.reduce((m, j) => [m[0] + uv[j][0] / k, m[1] + uv[j][1] / k], [0, 0]),
          px = pixel((s[0] + cx * 2) / 3, (s[1] + cy * 2) / 3);
        if (px[3] > 110) {
          seen++;
          for (let i = 0; i < 3; i++) c[i] += px[i];
          if (!dark || px[0] + px[1] + px[2] < dark[0] + dark[1] + dark[2]) dark = px;
        }
      }
      // Averaging washes out the painting's ink and shadow, so lean toward its darkest texel.
      return seen >= 2 ? c.map((x, i) => x / seen * .55 + dark[i] * .45) : null;
    });
    return { uv, tint };
  });
}

// One painted triangle: the atlas mapped onto screen points P from atlas points U, filled a hair wide to hide seams.
// The atlas is a pattern moved by the face's affine map: one fill, with no clip (clips are slow on GPU canvases).
const PATTERNS = new WeakMap();
let MAP; // made on first paint: Node (tests) has no DOMMatrix
function paint(c, img, P, U, k1) {
  const [x0, y0] = P[0], [x1, y1] = P[k1], [x2, y2] = P[k1+1],
    [u0, v0] = U[0], [u1, v1] = U[k1], [u2, v2] = U[k1+1];
  const du1 = u1 - u0, dv1 = v1 - v0, du2 = u2 - u0, dv2 = v2 - v0, det = du1 * dv2 - du2 * dv1;
  // Faces seen edge-on from the front have no painting of their own; they keep the flat colour.
  if (Math.abs(det) < 3) return;
  const dx1 = x1 - x0, dy1 = y1 - y0, dx2 = x2 - x0, dy2 = y2 - y0,
    a = (dx1 * dv2 - dx2 * dv1) / det, b = (dy1 * dv2 - dy2 * dv1) / det,
    k = (dx2 * du1 - dx1 * du2) / det, d = (dy2 * du1 - dy1 * du2) / det;
  const mx = (x0 + x1 + x2) / 3, my = (y0 + y1 + y2) / 3;
  let pattern = PATTERNS.get(c);
  if (pattern?.img !== img) PATTERNS.set(c, pattern = { img, fill: c.createPattern(img, 'no-repeat') });
  MAP ??= new DOMMatrix(); MAP.a = a; MAP.b = b; MAP.c = k; MAP.d = d; MAP.e = x0 - a * u0 - k * v0; MAP.f = y0 - b * u0 - d * v0;
  pattern.fill.setTransform(MAP);
  c.fillStyle = pattern.fill;
  c.beginPath();
  for (let i = 0; i < 3; i++) {
    const [x, y] = P[i ? k1 + i - 1 : 0];
    const l = Math.hypot(x - mx, y - my) || 1;
    c.lineTo(x + (x - mx) / l * .8, y + (y - my) / l * .8);
  }
  c.fill();
}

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
   box, if given, receives [x0, y0, x1, y1]: the screen area the faces and shadow cover.
   Returns at(world point) -> [x, y] on screen, for eyes, mouths and effects. */
const COL = [0, 0, 0];
export function render(p, parts, o) {
  const c = p.c,
    pitch = o.pitch ?? .34,
    F = o.F ?? 3.2,
    w = o.w;
  const cam = pitch ? q => rotX(q, pitch) : q => q;
  const project = v => {
    const k = F / (F - v[2]);
    return [o.x + v[0] * w * k, o.y - v[1] * w * k];
  };
  const at = q => project(cam(q));
  const faces = [];
  const detail = p.detail ?? 2;
  // Face sizes are compared in real pixels, so a lower resolution skips texture and facets too small to see.
  const m = c.getTransform(), px = m.a * m.a + m.b * m.b;
  for (const [m, T, sk] of parts) {
    const v = m.v.map(T);
    const camera = o.shatter ? null : pitch ? v.map(cam) : v;
    const projected = camera && camera.map(project),
      least = (detail > 1 ? 1 : 1.6) / px;
    for (let fi = 0; fi < m.f.length; fi++) {
      const f = m.f[fi], idx = f.i;
      // Measure the face from shared projected corners first: most faces too small to see then cost no arrays.
      if (projected) {
        let area = 0;
        for (let i = 0, j = idx.length - 1; i < idx.length; j = i++) area += projected[idx[j]][0] * projected[idx[i]][1] - projected[idx[i]][0] * projected[idx[j]][1];
        area = Math.abs(area) * .5;
        if (area < least) continue;
        const pts = idx.map(k => v[k]), tint = sk?.tint[fi];
        faces.push({ area, screen: idx.map(k => projected[k]), view: !pitch ? pts : idx.map(k => camera[k]), world: pts, c: tint || f.c, art: !!tint, e: f.e, uv: detail && o.skin && sk && idx.map(k => sk.uv[k]) });
        continue;
      }
      let pts = f.i.map(k => v[k]);
      if (o.shatter) {
        const mid = mul(pts.reduce(add), 1 / pts.length),
          d = o.shatter * (1.1 + .5 * sin(f.i[0] * 7.1));
        pts = pts.map(q => add(q, add(mul(unit(sub(mid, o.core || [0, .5, 0])), d * .7), [0, -d * d * .9, 0])));
      }
      const tint = sk?.tint[fi];
      const screen = projected ? f.i.map(k => projected[k]) : pts.map(at);
      let area = 0;
      for (let i=0, j=screen.length-1; i<screen.length; j=i++) {
        area += screen[j][0]*screen[i][1]-screen[i][0]*screen[j][1];
      }
      area = Math.abs(area)*.5;
      if (area * px < (detail > 1 ? 1 : 1.6)) continue;
      faces.push({ area, screen, view: !pitch ? pts : camera ? f.i.map(k => camera[k]) : pts.map(cam), world: pts, c: tint || f.c, art: !!tint, e: f.e, uv: detail && o.skin && sk && f.i.map(k => sk.uv[k]) });
    }
  }
  c.save();
  if (o.alpha != null) c.globalAlpha *= o.alpha;
  // Cast shadow: every face flattened onto the floor and pushed away from the key light.
  if (o.shadow && !p.opts.low && !detail) {
    // Fast mode: one soft oval under the feet instead of every face projected onto the floor.
    c.save();
    c.globalAlpha *= .3;
    c.fillStyle = '#04020a';
    c.beginPath();
    c.ellipse(o.x, o.y, w * .32, w * .09, 0, 0, TAU);
    c.fill();
    c.restore();
  } else if (o.shadow && !p.opts.low) {
    c.save();
    c.globalAlpha *= .32;
    c.fillStyle = '#04020a';
    c.beginPath();
    for (const f of faces) {
      const s = f.world.map(q => at([q[0] + Math.max(0, q[1]) * .45, 0, q[2] - Math.max(0, q[1]) * .35]));
      c.moveTo(s[0][0], s[0][1]);
      for (let k = 1; k < s.length; k++) c.lineTo(s[k][0], s[k][1]);
      if (o.box) for (const q of s) grow(o.box, q);
    }
    c.fill('nonzero');
    c.restore();
  }
  for (const f of faces) {
    const v = f.view;
    let n = normal(v[0], v[1], v[2]);
    if (!n[0] && !n[1] && !n[2] && v[3]) n = normal(v[1], v[2], v[3]);
    // Two-sided lighting: light whichever side faces the viewer.
    if (n[2] < 0) n[0] = -n[0], n[1] = -n[1], n[2] = -n[2];
    f.n = n;
    let z = 0, y = 0;
    for (let k = 0; k < v.length; k++) z += v[k][2], y += f.world[k][1];
    f.z = z / v.length;
    f.y = y / v.length;
    if (o.box) for (const q of f.screen) grow(o.box, q);
  }
  faces.sort((a, b) => a.z - b.z);
  const rim = o.rim || [120, 140, 200],
    hot = o.hot || [255, 190, 110],
    pulse = .7 + .3 * sin(p.clock * 6);
  const hotRGB = hot.join();
  const charTint = o.char > .01 ? 'rgba(26,6,10,' + o.char + ')' : null;
  const flashTint = o.flash > .01 ? 'rgba(255,255,255,' + o.flash + ')' : null;
  c.lineJoin = 'round';
  c.lineWidth = .8;
  for (const f of faces) {
    const n = f.n,
      lit = .12 + .88 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]),
      back = Math.max(0, n[0] * UNDER[0] + n[1] * UNDER[1] + n[2] * UNDER[2]) ** 2 * .8,
      spec = Math.max(0, n[0] * HALF[0] + n[1] * HALF[1] + n[2] * HALF[2]) ** 24 * .6,
      fog = o.fog == null ? 1 : 1 - .85 * clamp((o.fog - f.y) / .38);
    // Art colours already carry the painter's shading, so they take the light more gently.
    const soft = f.art ? .3 : 1,
      shade = f.art ? .34 + .7 * lit : lit;
    const g = f.e === 'hot' ? .65 + .3 * pulse : f.e ? (o.glow || 0) * pulse : 0;
    for (let i = 0; i < 3; i++) {
      let v = (f.c[i] * shade + (rim[i] * back + 255 * spec) * soft) * fog;
      if (g) v += (hot[i] - v) * g;
      if (o.char) v += (CHAR[i] - v) * o.char;
      if (o.flash) v += (255 - v) * o.flash;
      COL[i] = Math.round(clamp(v, 0, 255));
    }
    c.fillStyle = c.strokeStyle = 'rgb(' + COL[0] + ',' + COL[1] + ',' + COL[2] + ')';
    const s = f.screen;
    c.beginPath();
    c.moveTo(s[0][0], s[0][1]);
    for (let k = 1; k < s.length; k++) c.lineTo(s[k][0], s[k][1]);
    c.closePath();
    c.fill();
    // The outline hides hairline seams between faces; at lower detail it is the first thing to go.
    if (detail > 1) c.stroke();
    // The painted texture only where a face is big enough on screen to show it; the art colour covers the rest.
    if (f.uv && f.area * px > (o.texel ?? 40) * 1.56 * (detail > 1 ? 1 : 5)) {
      // A skinned face: the painting over the flat colour, then the same light, glow and flashes laid on top.
      for (let k = 1; k < s.length - 1; k++) paint(c, o.skin, s, f.uv, k);
      const dark = clamp(.6 * (1 - lit) + (1 - fog) * .7 - spec, 0, .85);
      if (dark <= .01 && g * .8 <= .01 && !charTint && !flashTint) continue;
      // Texture triangles replaced the face path. Retrace only for visible overlays.
      c.beginPath();
      for (const [x, y] of s) c.lineTo(x, y);
      c.closePath();
      if (dark > .01) { c.fillStyle = 'rgba(4,2,10,' + dark + ')'; c.fill(); }
      if (g * .8 > .01) { c.fillStyle = 'rgba(' + hotRGB + ',' + g * .8 + ')'; c.fill(); }
      if (charTint) { c.fillStyle = charTint; c.fill(); }
      if (flashTint) { c.fillStyle = flashTint; c.fill(); }
    }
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
