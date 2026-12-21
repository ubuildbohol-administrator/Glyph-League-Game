// Glyph's cinematic trailer: a scripted film drawn from the game's own arenas, fonts and baked 3D models, with a
// synthesized score. illustrations/trailer.mjs records it frame by frame to glyph-trailer.mp4, which /trailer/ plays.
// Every shot is a pure function of time, so the recording and the live page show the same film.
const W = 1920, H = 1080, K = W / 1600, DUR = 52;
const TAU = Math.PI * 2;
const film = document.getElementById('film'), out = film.getContext('2d');
const buf = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = buf.getContext('2d');
const IMG = {}, SHEET = {};

// ---------- maths ----------
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const smooth = k => k * k * (3 - 2 * k);
const expo = k => k >= 1 ? 1 : 1 - 2 ** (-10 * k);
const back = k => { const c = 1.9; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; };
const lerp = (a, b, k) => a + (b - a) * k;
const fade = (t, a, b, inn = .3, outt = .3) => Math.min(seg(t, a, a + inn), 1 - seg(t, b - outt, b));
function rng(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const R0 = rng(7), DUST = Array.from({ length: 200 }, () => [R0() * 1900 - 150, R0() * 1100 - 100, R0(), R0() * TAU]);
const rgba = (hex, a) => { const n = parseInt(hex.slice(1, 7), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };

// ---------- timeline (shared by the picture and the score) ----------
const HORDE = [
  { model: 'shade', name: 'SHADE', line: 'Whispers out of the dark. Never alone.', arena: 'moon', color: '#e285ff', speed: 3, tough: 1, h: 390 },
  { model: 'firewing', name: 'FIREWING', line: 'Fastest of the horde. Strike before it lands.', arena: 'moon', color: '#ff805c', speed: 5, tough: 1, h: 380 },
  { model: 'golem', name: 'GOLEM', line: 'A hide of stone. It takes two words to break.', arena: 'ember', color: '#72ceff', speed: 2, tough: 4, h: 470 },
  { model: 'soulflame', name: 'SOULFLAME', line: 'Slay it and it splits into wisps.', arena: 'ember', color: '#bcff67', speed: 3, tough: 2, h: 390 },
  { model: 'oracle', name: 'ORACLE', line: 'Leave it alive and it evolves.', arena: 'astral', color: '#ff7fdc', speed: 3, tough: 3, h: 400 }
];
const INTRO = 8.2, SPAN = 3.4;
const SHOTS = [
  [0, 5, coldOpen], [5, 8.2, title],
  ...HORDE.map((m, i) => [INTRO + i * SPAN, INTRO + (i + 1) * SPAN, lt => horde(lt, i)]),
  [25.2, 26.6, awaken], [26.6, 30.6, ashKnight], [30.6, 34.6, eclipseKing], [34.6, 45.6, howTo], [45.6, DUR, endCard]
];
// How to play: three words typed letter by letter, each a kill.
const FOES = [
  { model: 'shade', x: 420, y: 330, h: 150, word: 'shadow', color: '#e285ff' },
  { model: 'firewing', x: 1200, y: 300, h: 150, word: 'storm', color: '#ff805c' },
  { model: 'golem', x: 1190, y: 650, h: 175, word: 'glyph', color: '#72ceff' },
  { model: 'shade', x: 400, y: 660, h: 150, word: 'ember', color: '#e285ff' },
  { model: 'soulflame', x: 800, y: 170, h: 150, word: 'quiet', color: '#bcff67' }
];
const TYPED = [{ foe: 0, start: 35.3, step: .17 }, { foe: 1, start: 37.05, step: .1 }, { foe: 2, start: 37.85, step: .1 }]
  .map(w => ({ ...w, kill: w.start + FOES[w.foe].word.length * w.step + .12 }));
const NOVA = 40.2, CUT = 41.6;
const HITS = [5.35, 25.45, 27.4, 30.7, NOVA, 46.0];

// ---------- frame state ----------
let T = 0, cam, shakeAmt, blur, blurDir, flash, bars;
function view(f = 1) {
  const z = 1 + (cam.z - 1) * f, x = 800 + (cam.x - 800) * f, y = 450 + (cam.y - 450) * f;
  const sx = shakeAmt * (Math.sin(T * 91) + .5 * Math.sin(T * 173)), sy = shakeAmt * (Math.cos(T * 79) + .5 * Math.sin(T * 151));
  ctx.setTransform(K, 0, 0, K, 0, 0);
  ctx.translate(800 + sx * f, 450 + sy * f);
  ctx.rotate(cam.r * f);
  ctx.scale(z, z);
  ctx.translate(-x, -y);
}
const screen = () => ctx.setTransform(K, 0, 0, K, 0, 0);

// ---------- drawing kit ----------
const GLOWS = {};
function glow(x, y, r, col, a = 1, ratio = 1) {
  if (r <= 0 || a <= 0) return;
  let s = GLOWS[col];
  if (!s) {
    s = GLOWS[col] = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    const g = s.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    [[0, 1], [.14, .72], [.34, .3], [.6, .09], [1, 0]].forEach(([k, al]) => gr.addColorStop(k, rgba(col, al)));
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= clamp(a);
  ctx.drawImage(s, x - r, y - r * ratio, r * 2, r * 2 * ratio);
  ctx.restore();
}
function text(str, x, y, size, o = {}) {
  ctx.save();
  ctx.globalAlpha *= o.alpha ?? 1;
  ctx.font = `${size}px ${o.font || 'JostBold'}`;
  ctx.letterSpacing = (o.spacing || 0) + 'px';
  ctx.textAlign = o.align || 'center';
  ctx.textBaseline = 'middle';
  if (o.glow) { ctx.shadowColor = o.glowColor || o.color || '#fff'; ctx.shadowBlur = o.glow; }
  ctx.fillStyle = o.fill || o.color || '#fff';
  ctx.fillText(str, x, y);
  ctx.restore();
}
function ring(x, y, r, col, w, a = 1, ratio = .42) {
  if (r <= 0 || a <= 0) return;
  ctx.save();
  ctx.globalAlpha *= clamp(a);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * ratio, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
}
function burst(x, y, dt, col, n = 40, seed = 1, speed = 460) {
  if (dt < 0 || dt > 1.4) return;
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, s = speed * (.25 + r() * .95), life = .45 + r() * .8, k = dt / life;
    if (k >= 1) continue;
    const d = s * (1 - Math.exp(-3 * dt)) / 3, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * .75 + 70 * dt * dt;
    glow(px, py, 6 + 16 * (1 - k), col, 1 - k);
    ctx.save();
    ctx.globalAlpha *= 1 - k;
    ctx.fillStyle = '#fff8e8';
    ctx.fillRect(px - 1.6, py - 1.6, 3.2, 3.2);
    ctx.restore();
  }
}
function bolt(x1, y1, x2, y2, col, seed, w = 3) {
  const r = rng(seed), pts = [[x1, y1]], n = 9;
  for (let i = 1; i < n; i++) {
    const k = i / n, j = (r() - .5) * 70 * Math.sin(k * Math.PI);
    pts.push([lerp(x1, x2, k) + j, lerp(y1, y2, k) + (r() - .5) * 30]);
  }
  pts.push([x2, y2]);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [lw, c] of [[w * 5, rgba(col, .25)], [w * 2, rgba(col, .7)], [w * .7, '#ffffff']]) {
    ctx.strokeStyle = c;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
    ctx.stroke();
  }
  ctx.restore();
}
// An arena painting, drawn larger than the frame so the camera can roam; f is its parallax depth.
function arena(key, f = .5, dim = .2) {
  view(f);
  ctx.drawImage(IMG[key], -200, -112, 2000, 1125);
  if (dim) { screen(); ctx.fillStyle = `rgba(2,4,14,${dim})`; ctx.fillRect(-10, -10, 1620, 920); }
}
function embers(col, n = 80, f = 1.3, speed = 40, seed = 0, size = 1) {
  view(f);
  for (let i = 0; i < n; i++) {
    const [x0, y0, z, ph] = DUST[(i + seed) % DUST.length];
    const y = ((y0 - T * speed * (.4 + z)) % 1150 + 1150) % 1150 - 120, x = x0 + Math.sin(T * .7 + ph) * 34;
    const s = (1 + z * 2.6) * size, a = .35 + .65 * Math.abs(Math.sin(T * 1.7 + ph));
    glow(x, y, s * 7, col, a * .7);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = '#fff3d6';
    ctx.fillRect(x - s * .5, y - s * .5, s, s);
    ctx.restore();
  }
}
function fog(col, a = .3, f = .8) {
  view(f);
  for (let i = 0; i < 5; i++) glow(200 + i * 330 + Math.sin(T * .15 + i) * 160, 640 + 60 * Math.cos(T * .2 + i * 2), 520, col, a, .32);
}
function rays(col, a = .25, x = 300) {
  screen();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const k = .5 + .5 * Math.sin(T * .6 + i * 1.7), x0 = x + i * 120 + Math.sin(T * .2 + i) * 40;
    const g = ctx.createLinearGradient(x0, -50, x0 + 300, 900);
    g.addColorStop(0, rgba(col, a * k));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, -50);
    ctx.lineTo(x0 + 70 + i * 10, -50);
    ctx.lineTo(x0 + 520, 950);
    ctx.lineTo(x0 + 260, 950);
    ctx.fill();
  }
  ctx.restore();
}
function vignette(a = .75) {
  screen();
  const g = ctx.createRadialGradient(800, 450, 260, 800, 450, 980);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,6,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(-10, -10, 1620, 920);
}
const tmp = document.createElement('canvas'), tg = tmp.getContext('2d');
// A baked 3D model's frame with its feet at (x, feet) and h units tall. o: flip, once, alpha, tint (0-1 silhouette),
// tintColor, rim (colour), rimK, shadow.
function model(name, clip, time, x, feet, h, o = {}) {
  const s = SHEET[name], c = s.clips.find(k => k.clip === clip) || s.clips[0];
  let q = time / c.duration, f;
  if (o.once) f = Math.min(c.frames - 1, Math.floor(clamp(q, 0, .999) * c.frames));
  else {
    q = (q % 1 + 1) % 1;
    f = c.pingpong ? Math.round((q < .5 ? q * 2 : 2 - q * 2) * (c.frames - 1)) : Math.floor(q * c.frames) % c.frames;
  }
  const n = c.start + f, sx = n % s.cols * s.size, sy = Math.floor(n / s.cols) * s.size, D = h / s.unit;
  ctx.save();
  ctx.translate(x, feet);
  ctx.globalAlpha *= o.alpha ?? 1;
  if (o.shadow !== false) {
    ctx.fillStyle = 'rgba(0,0,8,.55)';
    ctx.beginPath();
    ctx.ellipse(0, 4, h * .3, h * .065, 0, 0, TAU);
    ctx.fill();
  }
  if (o.flip) ctx.scale(-1, 1);
  const tint = clamp(o.tint || 0);
  const solid = col => {
    tmp.width = tmp.height = s.size;
    tg.drawImage(s.img, sx, sy, s.size, s.size, 0, 0, s.size, s.size);
    tg.globalCompositeOperation = 'source-in';
    tg.fillStyle = col;
    tg.fillRect(0, 0, s.size, s.size);
    tg.globalCompositeOperation = 'source-over';
  };
  if (tint < 1) ctx.drawImage(s.img, sx, sy, s.size, s.size, -D / 2, -D * s.feet, D, D);
  if (tint > 0) {
    solid(o.tintColor || '#04030a');
    ctx.globalAlpha *= tint;
    ctx.drawImage(tmp, -D / 2, -D * s.feet, D, D);
    ctx.globalAlpha /= tint;
  }
  if (o.rim) {
    // Only the lit edge: the silhouette minus itself nudged away from the light (upper left).
    solid(o.rim);
    const k = s.size * .022;
    tg.globalCompositeOperation = 'destination-out';
    tg.drawImage(s.img, sx, sy, s.size, s.size, k, k * .7, s.size, s.size);
    tg.globalCompositeOperation = 'source-over';
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= Math.min(1, (o.rimK ?? .3) * 2.4);
    ctx.drawImage(tmp, -D / 2, -D * s.feet, D, D);
  }
  ctx.restore();
}
const PATHS = {
  chain: 'M2-13L-7 1H0L-1 13L9-4H2Z M-4-12L-13-3L-11 2L-15 7 M8 2L13 0L11 6L5 11',
  frost: 'M0-14V14M-12-7L12 7M12-7L-12 7M-4-11L0-7L4-11M-4 11L0 7L4 11M-12-2L-7-4L-8-9M12 2L7 4L8 9M12-2L7-4L8-9M-12 2L-7 4L-8 9',
  gale: 'M-13-5H0C7-5 3-14 -2-9M-10 0H9C16 0 13-10 8-6M-13 5H2C9 5 6 14 1 10',
  ward: 'M0-13Q6-8 11-9Q12 6 0 13Q-12 6-11-9Q-6-8 0-13Z M0-7L-4 0L0 6L4 0Z',
  nova: 'M0-15L3-5L10-10L5-3L15 0L5 3L10 10L3 5L0 15L-3 5L-10 10L-5 3L-15 0L-5-3L-10-10L-3-5Z'
};
const SKILLS = [['chain', 'CHAIN', '#81eaff'], ['frost', 'FROST', '#a8beff'], ['gale', 'GALE', '#6df4b6'], ['ward', 'WARD', '#ffd574'], ['nova', 'NOVA', '#ffa381']];
function icon(id, x, y, size, col, w = 1.8) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 28, size / 28);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.lineWidth = w;
  ctx.strokeStyle = col;
  ctx.stroke(new Path2D(PATHS[id]));
  ctx.restore();
}
// A lower-third title: kicker, name and line, revealed by a wipe. align 'left' or 'right' at x.
function card(lt, x, y, kicker, name, line, col, align = 'left', size = 110) {
  if (lt <= 0) return;
  const dir = align === 'left' ? 1 : -1;
  text(kicker, x, y - size * .78, 21, { color: col, spacing: 7, align, alpha: seg(lt, 0, .3) });
  const wipe = expo(seg(lt, .12, .62));
  ctx.save();
  ctx.font = `${size}px Crown`;
  const w = ctx.measureText(name).width + 40;
  ctx.beginPath();
  ctx.rect(align === 'left' ? x - 20 : x - w * wipe, y - size, w * wipe + 20, size * 2);
  ctx.clip();
  text(name, x + dir * (1 - wipe) * -30, y, size, { font: 'Crown', align, fill: goldText(y, size), glow: 30, glowColor: rgba(col, .6) });
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= seg(lt, .35, .7);
  ctx.fillStyle = col;
  const bw = 260 * expo(seg(lt, .3, .9));
  ctx.fillRect(align === 'left' ? x : x - bw, y + size * .5, bw, 3);
  ctx.restore();
  text(line, x, y + size * .5 + 38, 30, { font: 'Jost', color: '#f4ecdc', align, alpha: seg(lt, .5, .85) });
}
function goldText(y, size) {
  const g = ctx.createLinearGradient(0, y - size * .5, 0, y + size * .5);
  g.addColorStop(0, '#fff6d8');
  g.addColorStop(.5, '#f3cf86');
  g.addColorStop(1, '#b07a2e');
  return g;
}
// Each shot whips in from the right and out to the left with motion blur.
function whip(lt, len, inLen = .32, outLen = .24) {
  const a = 1 - expo(seg(lt, 0, inLen)), b = smooth(seg(lt, len - outLen, len));
  cam.x += -a * 950 + b * 950;
  blur = Math.max(blur, (a + b) * 190);
}

// ---------- shots ----------
function coldOpen(lt) {
  const k = smooth(seg(lt, 0, 5));
  cam = { x: 800, y: lerp(390, 450, k), z: lerp(2.1, 1.35, k), r: lerp(-.05, .015, k) };
  arena('moon', .55, lerp(.7, .3, seg(lt, 0, 2.5)));
  rays('#9fe8ff', .16, 260);
  fog('#16305e', .45);
  view(1);
  model('mage', 'idle', lt, 800, 560, 170, { tint: 1, rim: '#7ffaff', rimK: .25 + .2 * seg(lt, 3, 5), alpha: seg(lt, 2.6, 3.6) });
  glow(800 + 30, 560 - 135, 40 + 30 * seg(lt, 3, 5), '#7ffaff', seg(lt, 3, 5));
  embers('#7ffaff', 70, 1.4, 16);
  vignette(.85);
  screen();
  const a1 = fade(lt, .5, 2.4, .5, .4), a2 = fade(lt, 2.7, 4.7, .5, .4);
  text('WHEN THE SEAL BREAKS', 800, 450, 62, { font: 'Crown', color: '#f3dca8', spacing: 6 + 8 * seg(lt, .5, 2.4), alpha: a1, glow: 20 });
  text('EVERY WORD BECOMES A WEAPON', 800, 450, 62, { font: 'Crown', color: '#f3dca8', spacing: 6 + 8 * seg(lt, 2.7, 4.7), alpha: a2, glow: 20 });
  flash = Math.max(flash, seg(lt, 4.75, 5) ** 2);
}
function title(lt) {
  const crash = expo(seg(lt, 0, .7));
  cam = { x: 800, y: lerp(400, 450, crash), z: lerp(3.6, 1.12, crash) + lt * .03, r: lerp(.08, 0, crash) };
  shakeAmt = 22 * Math.max(0, 1 - (lt - .35) * 1.6) * (lt > .35);
  arena('moon', .6, .25);
  fog('#1d3a7a', .35);
  view(1);
  const hit = lt - .35;
  ring(800, 690, 1300 * expo(clamp(hit / 1.1)), '#f3cf86', 6, hit > 0 ? 1 - hit / 1.1 : 0);
  model('mage', lt < 1.2 ? 'cast' : 'idle', lt < 1.2 ? lt : lt - 1.2, 800, 690, 250, { once: lt < 1.2, rim: '#ffe3a6', rimK: .35 });
  glow(835, 690 - 195, 70 + 26 * Math.sin(lt * 7), '#ffe3a6', .8);
  burst(800, 470, hit, '#ffd98a', 70, 3, 900);
  embers('#ffd27a', 90, 1.5, 30);
  vignette(.7);
  screen();
  const s = hit > 0 ? lerp(1.5, 1, back(clamp(hit / .55))) : 0;
  if (s) {
    ctx.save();
    ctx.translate(800, 245);
    ctx.scale(s, s);
    text('GLYPH', 0, 0, 200, { font: 'Crown', fill: goldText(0, 220), glow: 50, glowColor: '#ffc85a', spacing: 18, alpha: clamp(hit * 5) });
    ctx.restore();
  }
  text('ARCANE  SURVIVAL', 800, 352, 32, { color: '#f3dca8', spacing: 14 + 10 * (1 - expo(seg(lt, .7, 1.4))), alpha: seg(lt, .7, 1.1) });
  if (hit > 0 && hit < .2) flash = Math.max(flash, 1 - hit / .2);
  whip(lt, 3.2, .01, .24);
}
function horde(lt, i) {
  const m = HORDE[i], side = i % 2 ? -1 : 1;
  cam = { x: 800 + side * 50 - lt * side * 45, y: 470 - lt * 6, z: 1.2 + lt * .07, r: side * (.04 - lt * .02) };
  shakeAmt = 0;
  whip(lt, SPAN);
  arena(m.arena, .45, .35);
  fog(m.arena === 'ember' ? '#5a1c08' : '#1a2a5e', .4);
  const x = 800 - side * 330, float = m.model !== 'golem';
  const feet = 740 - (float ? 40 + 14 * Math.sin(lt * 2.3) : 0);
  view(1);
  glow(x, feet - m.h * .5, m.h * 1.15, m.color, .32);
  glow(x, 745, m.h * .9, m.color, .35, .18);
  // A light sweep finds the creature as the camera lands.
  glow(x - 300 + 900 * smooth(seg(lt, .25, 1)), feet - m.h * .5, m.h * .55, '#ffffff', .35 * fade(lt, .25, 1, .2, .3), 2.2);
  const atk = lt > 1.5 && lt < 2.5;
  model(m.model, atk ? 'attack' : 'walk', atk ? (lt - 1.5) * 1.1 : lt, x, feet, m.h, { once: atk, flip: side < 0, rim: m.color, rimK: .4 });
  if (atk) burst(x + side * m.h * .35, feet - m.h * .45, lt - 1.75, m.color, 30, 11 + i, 380);
  embers(m.arena === 'ember' ? '#ff8a3d' : m.color, 60, 1.5, 34, i * 17);
  vignette(.8);
  screen();
  const cx = side > 0 ? 1000 - lt * 12 : 700 + lt * 12, left = side > 0 ? cx : cx - 340;
  card(lt - .45, cx, 400, `THE HORDE  ·  0${i + 1} / 05`, m.name, m.line, m.color, side > 0 ? 'left' : 'right', 100);
  for (const [r, label, v] of [[0, 'SPEED', m.speed], [1, 'TOUGHNESS', m.tough]]) {
    const a = seg(lt, 1.05 + r * .12, 1.35 + r * .12), y = 560 + r * 42;
    text(label, left, y, 19, { color: '#cfc6b4', spacing: 5, align: 'left', alpha: a });
    for (let d = 0; d < 5; d++) {
      const dx = left + 190 + d * 30, on = d < v;
      ctx.save();
      ctx.globalAlpha = a * (on ? 1 : .3);
      ctx.translate(dx, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = on ? m.color : '#3a3a48';
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }
  }
}
function awaken(lt) {
  cam = { x: 800, y: 450, z: 1 + lt * .05, r: 0 };
  const hit = lt - .25;
  shakeAmt = hit > 0 ? 26 * Math.max(0, 1 - hit * 1.5) : 0;
  screen();
  const g = ctx.createRadialGradient(800, 450, 50, 800, 450, 900);
  g.addColorStop(0, '#3a0610');
  g.addColorStop(1, '#000');
  ctx.fillStyle = g;
  ctx.fillRect(-10, -10, 1620, 920);
  if (hit > 0) {
    const r = rng(5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const a = r() * TAU, len = 900 * expo(clamp(hit * 2)), x0 = 800, y0 = 450;
      ctx.strokeStyle = rgba('#ff4a3a', .55 * (1 - clamp(hit)));
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      let px = x0, py = y0;
      for (let k = 1; k <= 6; k++) {
        px = x0 + Math.cos(a + (r() - .5) * .3) * len * k / 6;
        py = y0 + Math.sin(a + (r() - .5) * .3) * len * k / 6 * .6;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
    view(1);
    burst(800, 450, hit, '#ff6a4a', 60, 9, 1100);
    screen();
  }
  const s = hit > 0 ? lerp(1.7, 1, back(clamp(hit / .5))) : 0;
  if (s) {
    ctx.save();
    ctx.translate(800, 420);
    ctx.scale(s, s);
    text('THE GUARDIANS', 0, 0, 120, { font: 'Crown', fill: goldText(0, 120), glow: 40, glowColor: '#ff3a2a', spacing: 10, alpha: clamp(hit * 6) });
    ctx.restore();
  }
  text('AWAKEN', 800, 530, 40, { color: '#ff8a6a', spacing: 30 - 16 * expo(seg(lt, .6, 1.2)), alpha: seg(lt, .6, .9), glow: 20 });
  if (hit > 0 && hit < .15) flash = Math.max(flash, .8 * (1 - hit / .15));
  whip(lt, 1.4, .01, .2);
}
function ashKnight(lt) {
  const tilt = expo(seg(lt, 0, 2.6));
  cam = { x: 820, y: lerp(800, 430, tilt), z: lerp(2.5, 1.2, tilt) + lt * .025, r: lerp(-.07, .025, tilt) };
  const strike = lt - 2.9;
  shakeAmt = strike > .35 ? 24 * Math.max(0, 1 - (strike - .35) * 1.4) : 2;
  arena('ember', .5, .4);
  fog('#6a1a06', .55);
  rays('#ff9a4a', .12, 700);
  const reveal = seg(lt, .8, 1.4), h = lerp(360, 385, seg(lt, 0, 4)), x = 1000, feet = 750;
  view(1);
  glow(x, feet, 420, '#ff6a1a', .4, .2);
  glow(x, feet - h * .55, h, '#ff5a1a', .25 + .25 * reveal);
  const atk = strike > 0;
  model('ash-knight', atk ? 'attack' : 'walk', atk ? strike * 1.1 : lt * .7, x, feet, h, { once: atk, tint: 1 - reveal, rim: '#ff8a3d', rimK: .5 });
  glow(x - 14, feet - h * .87, 16, '#ff2a10', reveal);
  glow(x + 10, feet - h * .87, 16, '#ff2a10', reveal);
  if (strike > .35) {
    ring(x, feet, 1100 * expo(clamp((strike - .35) / .9)), '#ffb86a', 8, 1 - (strike - .35) / .9);
    burst(x - 120, feet - 40, strike - .35, '#ffb050', 60, 21, 700);
  }
  embers('#ff7a2a', 120, 1.6, 60, 40, 1.3);
  vignette(.85);
  screen();
  card(lt - 1.45, 110, 560, 'GUARDIAN  ·  ARENA  II', 'ASH KNIGHT', 'Warden of the Ember Citadel', '#ff9957', 'left', 96);
  if (lt > .8 && lt < .95) flash = Math.max(flash, .55 * (1 - (lt - .8) / .15));
  whip(lt, 4, .01, .24);
}
function eclipseKing(lt) {
  const k = smooth(seg(lt, 0, 4));
  cam = { x: lerp(690, 880, k), y: lerp(620, 440, expo(seg(lt, 0, 1.6))), z: lerp(1.15, 1.42, k), r: lerp(.11, -.05, k) };
  const strike = lt - 1.75;
  shakeAmt = strike > 0 ? 14 * Math.max(0, 1 - strike) : 1.5;
  arena('astral', .4, .45);
  fog('#3a1a7a', .5);
  view(.7);
  // The eclipse behind the throne: a dark disc in a gold corona.
  glow(880, 230, 420, '#ffcf6a', .55);
  ctx.fillStyle = '#05030f';
  ctx.beginPath();
  ctx.arc(880 + 8 * Math.sin(T), 230, 150, 0, TAU);
  ctx.fill();
  ring(880, 230, 152, '#fff0c0', 3, .9, 1);
  view(1);
  for (const [t0, x2] of [[.1, 520], [1.72, 1240]]) {
    const d = lt - t0;
    if (d > 0 && d < .22) { bolt(x2 + 200, -100, x2, 760, '#c9a8ff', 33 + t0 * 10, 3); flash = Math.max(flash, .5 * (1 - d / .22)); }
  }
  const x = 640, feet = 800, h = 520, atk = strike > 0;
  glow(x, feet - h * .5, h * .9, '#8a4aff', .4);
  model('eclipse-king', atk ? 'attack' : 'idle', atk ? strike : lt, x, feet, h, { once: atk, rim: '#ffda76', rimK: .45 });
  // A volley of fire hurled at the camera.
  for (let j = 0; j < 3; j++) {
    const d = strike - .25 - j * .12;
    if (d < 0 || d > .7) continue;
    const e = d / .7, fx = lerp(x - 60 + j * 60, 300 + j * 380, e), fy = lerp(feet - h * .62, 820, e), r = lerp(18, 160, e * e);
    glow(fx, fy, r * 2.4, '#ff7a2a', 1 - e * .3);
    glow(fx, fy, r, '#fff1c8', 1);
  }
  embers('#c9a8ff', 90, 1.5, 26, 80);
  vignette(.85);
  screen();
  card(lt - 1, 1530, 540, 'FINAL GUARDIAN  ·  ARENA  X', 'ECLIPSE KING', 'Sovereign of the Astral Throne', '#ffda76', 'right', 96);
  whip(lt, 4, .01, .24);
}
// Where foe i stands at film time t: they creep toward the mage.
function foeAt(i, t) {
  const f = FOES[i], k = Math.min(.4, (t - 34.6) * .035);
  return [lerp(f.x, 800, k), lerp(f.y, 470, k)];
}
function howTo(lt, t) {
  const killed = i => { const w = TYPED.find(w => w.foe === i); return w ? t >= w.kill : t >= NOVA; };
  const active = TYPED.find(w => t >= w.start - .2 && t < w.kill + .25);
  let fx = 800, fy = 450, zoom = 1.06;
  if (active && t < CUT) { [fx, fy] = foeAt(active.foe, t); fx = lerp(800, fx, .32); fy = lerp(450, fy, .32); zoom = 1.24; }
  const toward = smooth(seg(lt, 0, .5));
  cam = { x: lerp(800, fx, toward), y: lerp(450, fy, toward), z: lerp(1.0, zoom, toward), r: 0 };
  // Spring the camera toward the action, a little behind, as a real operator would.
  shakeAmt = 0;
  for (const w of TYPED) { const d = t - w.kill; if (d > 0 && d < .35) shakeAmt = Math.max(shakeAmt, 12 * (1 - d / .35)); }
  const nova = t - NOVA;
  if (nova > 0 && nova < .8) { shakeAmt = Math.max(shakeAmt, 28 * (1 - nova / .8)); cam.z += .12 * (1 - nova / .8); }
  if (t >= CUT) return montage(t - CUT);
  bars = .35;
  whip(lt, CUT - 34.6, .32, .01);
  arena('moon', .9, .15);
  view(1);
  // The arena seal under the mage.
  ring(800, 500, 150, '#5ff6e2', 2, .55);
  ring(800, 500, 110 + 6 * Math.sin(T * 2), '#5ff6e2', 1.5, .4);
  glow(800, 500, 260, '#29ddef', .3, .5);
  // Foes, back to front, with their word labels.
  const order = FOES.map((f, i) => i).sort((a, b) => foeAt(a, t)[1] - foeAt(b, t)[1]);
  for (const i of order) {
    const f = FOES[i], [x, y] = foeAt(i, t), w = TYPED.find(w => w.foe === i), dead = killed(i);
    const deathT = w ? w.kill : NOVA, d = t - deathT;
    if (!dead) model(f.model, 'walk', t + i, x, y + f.h * .35, f.h, { flip: x > 800, rim: f.color, rimK: .3 });
    else if (d < .3) model(f.model, 'walk', t + i, x, y + f.h * .35, f.h * (1 + d), { flip: x > 800, alpha: 1 - d / .3, tint: 1, tintColor: '#ffffff' });
    burst(x, y, d, f.color, 46, 50 + i, 520);
    if (dead && d < .9) text('+' + (f.model === 'golem' ? 250 : 100), x, y - f.h * .75 - 40 * expo(clamp(d)), 30, { color: '#ffe3a6', alpha: 1 - seg(d, .5, .9), glow: 12 });
    if (!dead && t < NOVA) {
      const typed = w && t >= w.start ? Math.min(f.word.length, Math.floor((t - w.start) / w.step) + 1) : 0;
      label(f.word, typed, x, y - f.h * .78, !!(w && t >= w.start - .2));
    }
  }
  // The mage turns toward the word being typed and casts as it completes.
  const target = active ? foeAt(active.foe, t) : [700, 470];
  const casting = TYPED.find(w => t >= w.kill - .12 && t < w.kill + .35);
  model('mage', casting ? 'cast' : 'idle', casting ? (t - casting.kill + .12) * 1.4 : t, 800, 525, 175, { once: !!casting, flip: target[0] > 800, rim: '#ffe3a6', rimK: .25 });
  for (const w of TYPED) {
    const d = t - (w.kill - .12);
    if (d < 0 || d > .2) continue;
    const [x, y] = foeAt(w.foe, w.kill), sx = 800 + (x > 800 ? 50 : -50), sy = 400, e = clamp(d / .12);
    bolt(sx, sy, lerp(sx, x, e), lerp(sy, y, e), '#9ff4ff', 70 + w.foe, 4);
    glow(lerp(sx, x, e), lerp(sy, y, e), 60, '#9ff4ff', 1);
  }
  if (nova > 0) {
    for (let j = 0; j < 3; j++) ring(800, 500, 1500 * expo(clamp((nova - j * .08) / .9)), j ? '#ffd0a0' : '#fff6e0', 14 - j * 4, 1 - clamp(nova / 1.1));
    glow(800, 470, 900 * expo(clamp(nova / .4)), '#ffa381', .8 * (1 - clamp(nova / .8)));
  }
  embers('#9ff4ff', 40, 1.4, 20, 120);
  vignette(.6);
  screen();
  hud(t);
}
// A word label as the game draws it: dark pill, typed letters gold.
function label(word, typed, x, y, focus) {
  ctx.save();
  ctx.font = '30px JostBold';
  const w = ctx.measureText(word).width + 36;
  ctx.fillStyle = focus ? 'rgba(40,26,6,.92)' : 'rgba(8,10,26,.88)';
  ctx.strokeStyle = focus ? '#f3cf86' : 'rgba(180,170,220,.5)';
  ctx.lineWidth = focus ? 2.5 : 1.2;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 22, w, 44, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  let cx = x - w / 2 + 18;
  for (let i = 0; i < word.length; i++) {
    ctx.fillStyle = i < typed ? '#ffd56a' : '#ffffff';
    if (i < typed) { ctx.shadowColor = '#ffb030'; ctx.shadowBlur = 14; } else ctx.shadowBlur = 0;
    ctx.fillText(word[i], cx, y + 1);
    cx += ctx.measureText(word[i]).width;
  }
  ctx.restore();
}
function hud(t) {
  const kills = TYPED.filter(w => t >= w.kill), score = kills.reduce((s, w) => s + (FOES[w.foe].model === 'golem' ? 250 : 100), 0) + (t >= NOVA ? 360 : 0);
  text('SCORE', 1500, 72, 18, { color: '#d9c9a2', spacing: 5, align: 'right' });
  text(String(score), 1500, 106, 44, { color: '#ffffff', align: 'right' });
  if (kills.length > 1) text(`STREAK ×${kills.length}`, 1500, 146, 24, { color: '#ffd56a', align: 'right', glow: 14, alpha: seg(t, kills[1].kill, kills[1].kill + .2) });
  // The keyboard: each typed letter pops a keycap.
  const w = TYPED.find(w => t >= w.start && t < w.kill + .1);
  if (w) {
    const i = Math.min(FOES[w.foe].word.length - 1, Math.floor((t - w.start) / w.step)), p = (t - w.start - i * w.step) / w.step;
    const ch = FOES[w.foe].word[i].toUpperCase(), s = 1 + .25 * (1 - expo(clamp(p * 3)));
    ctx.save();
    ctx.translate(800, 630);
    ctx.scale(s, s);
    ctx.fillStyle = '#10182c';
    ctx.strokeStyle = '#f3cf86';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-38, -38, 76, 76, 12);
    ctx.fill();
    ctx.stroke();
    text(ch, 0, 2, 40, { color: '#ffe3a6' });
    ctx.restore();
  }
  // Skills: the bar slams in, then Nova fires.
  if (t > 38.8) {
    SKILLS.forEach(([id, name, col], i) => {
      const d = t - (38.9 + i * .14), x = 560 + i * 120, y = 735;
      if (d < 0) return;
      const s = lerp(1.8, 1, back(clamp(d / .3))), hot = id === 'nova' && t > NOVA - .5 && t < NOVA + .4;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s * (hot ? 1.2 : 1), s * (hot ? 1.2 : 1));
      ctx.globalAlpha = clamp(d * 6);
      ctx.fillStyle = '#0b1424';
      ctx.strokeStyle = col;
      ctx.lineWidth = hot ? 4 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, TAU);
      ctx.fill();
      ctx.stroke();
      if (hot) glow(0, 0, 90, col, .9);
      icon(id, 0, 0, 40, col, 2);
      text(name, 0, 62, 18, { color: '#f4ecdc', spacing: 3 });
      ctx.restore();
    });
  }
  // The how-to captions.
  const steps = [[34.75, 36.95, '01', 'TYPE A MONSTER’S WORD'], [36.95, 38.8, '02', 'CHAIN KILLS · BUILD YOUR STREAK'], [38.8, CUT, '03', 'UNLEASH FIVE SPELLS']];
  for (const [a, b, n, s] of steps) caption(t, a, b, n, s);
}
function caption(t, a, b, n, s) {
  const k = fade(t, a, b, .25, .2);
  if (k <= 0) return;
  const x = 90 - 40 * (1 - expo(seg(t, a, a + .4)));
  ctx.save();
  ctx.globalAlpha = k;
  ctx.fillStyle = 'rgba(4,8,20,.72)';
  ctx.fillRect(x - 30, 66, 720, 70);
  ctx.fillStyle = '#f3cf86';
  ctx.fillRect(x - 30, 66, 5, 70);
  ctx.restore();
  text(n, x, 101, 40, { font: 'Crown', color: '#f3cf86', align: 'left', alpha: k });
  text(s, x + 80, 101, 30, { color: '#ffffff', align: 'left', spacing: 3, alpha: k });
}
// Survive ten arenas: hard cuts every half second between the guardians, counting the arenas.
function montage(mt) {
  const n = Math.min(7, Math.floor(mt / .5)), ct = mt - n * .5, r = rng(200 + n);
  const shots = [['moon', 'golem', 'attack', '#76efff'], ['ember', 'ash-knight', 'walk', '#ff9957'], ['astral', 'eclipse-king', 'attack', '#ffda76'],
    ['ember', 'firewing', 'attack', '#ff805c'], ['moon', 'golem', 'walk', '#76efff'], ['astral', 'oracle', 'attack', '#ff7fdc'], ['ember', 'ash-knight', 'attack', '#ff9957'], ['astral', 'eclipse-king', 'idle', '#ffda76']];
  const [key, name, clip, col] = shots[n], side = r() < .5 ? -1 : 1;
  cam = { x: 800 + side * 80 + ct * side * -120, y: 460 - ct * 30, z: 1.1 + r() * .25 + ct * .2, r: (r() - .5) * .22 };
  shakeAmt = 8 * (1 - clamp(ct * 4));
  arena(key, .5, .35);
  view(1);
  const h = name === 'eclipse-king' ? 500 : name === 'ash-knight' ? 430 : 400;
  glow(800, 760 - h * .5, h, col, .4);
  model(name, clip, clip === 'attack' ? ct * 1.6 : T, 800, 770, h, { once: clip === 'attack', flip: side > 0, rim: col, rimK: .45 });
  embers(col, 70, 1.5, 50, n * 13);
  vignette(.8);
  screen();
  if (ct < .07) flash = Math.max(flash, .6 * (1 - ct / .07));
  const arenaNo = Math.min(10, Math.floor(mt / .4) + 1), num = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][arenaNo - 1];
  const pop = 1 + .3 * (1 - expo(clamp((mt % .4) * 6)));
  ctx.save();
  ctx.translate(1330, 470);
  ctx.scale(pop, pop);
  text(num, 0, 0, 120, { font: 'Crown', fill: goldText(0, 120), glow: 30, glowColor: col });
  ctx.restore();
  text('ARENA', 1330, 390, 24, { color: '#f4ecdc', spacing: 12 });
  caption(CUT + mt, CUT, CUT + 4, '04', 'SURVIVE TEN ARENAS · TOPPLE THE GUARDIANS');
  bars = .55;
}
function endCard(lt) {
  cam = { x: 800, y: 450, z: 1.25 - lt * .03, r: 0 };
  const hit = lt - .4;
  shakeAmt = hit > 0 ? 12 * Math.max(0, 1 - hit * 2) : 0;
  ctx.save();
  ctx.filter = 'blur(5px)';
  arena('astral', .3, 0);
  ctx.restore();
  screen();
  ctx.fillStyle = 'rgba(3,4,14,.62)';
  ctx.fillRect(-10, -10, 1620, 920);
  view(1);
  glow(800, 300, 600, '#8a5aff', .35);
  embers('#ffd27a', 110, 1.4, 26, 150);
  vignette(.8);
  screen();
  const s = hit > 0 ? lerp(1.35, 1, back(clamp(hit / .5))) : 0;
  if (s) {
    ctx.save();
    ctx.translate(800, 230);
    ctx.scale(s, s);
    text('GLYPH', 0, 0, 200, { font: 'Crown', fill: goldText(0, 200), glow: 50, glowColor: '#ffc85a', spacing: 16, alpha: clamp(hit * 6) });
    // A sheen crosses the title.
    const sx = lerp(-700, 700, seg(lt, 1.2, 2.2));
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(sx - 90, 0, sx + 90, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(.5, 'rgba(255,255,255,.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    text('GLYPH', 0, 0, 200, { font: 'Crown', fill: g, spacing: 16 });
    ctx.restore();
  }
  text('ARCANE  SURVIVAL', 800, 360, 34, { color: '#f3dca8', spacing: 14, alpha: seg(lt, .8, 1.2) });
  text('Type fast.  Cast true.  Survive.', 800, 430, 34, { font: 'Jost', color: '#ffffff', alpha: seg(lt, 1.3, 1.8) });
  text('DAILY CHALLENGE   ·   RANKED LEADERBOARDS   ·   DUEL A FRIEND', 800, 500, 20, { color: '#cfc6b4', spacing: 4, alpha: seg(lt, 1.9, 2.4) });
  const p = seg(lt, 2.5, 2.9);
  if (p > 0) {
    ctx.save();
    ctx.globalAlpha = p;
    ctx.translate(800, 580);
    ctx.scale(lerp(.8, 1, back(p)), lerp(.8, 1, back(p)));
    ctx.fillStyle = 'rgba(30,20,6,.9)';
    ctx.strokeStyle = '#f3cf86';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-250, -34, 500, 68, 34);
    ctx.fill();
    ctx.stroke();
    glow(0, 0, 260, '#f3cf86', .25 + .15 * Math.sin(lt * 4), .3);
    text('PLAY FREE IN YOUR BROWSER', 0, 2, 24, { color: '#ffe3a6', spacing: 5 });
    ctx.restore();
  }
  if (hit > 0 && hit < .15) flash = Math.max(flash, .7 * (1 - hit / .15));
}

// ---------- compositing ----------
const grain = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
{
  const g = grain.getContext('2d'), d = g.createImageData(256, 256), r = rng(99);
  for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
}
function draw(t) {
  T = clamp(t, 0, DUR - 1e-3);
  cam = { x: 800, y: 450, z: 1, r: 0 };
  shakeAmt = blur = flash = 0;
  blurDir = 1;
  bars = 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const [start, , shot] = SHOTS.find(([, end]) => T < end) || SHOTS.at(-1);
  shot(T - start, T);
  // Film grain, and a slow fade to black at the very end.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = .035;
  const gx = Math.floor(T * 600) % 256, gy = Math.floor(T * 377) % 256;
  ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.translate(-gx, -gy);
  ctx.fillRect(0, 0, W + 256, H + 256);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // Present with motion blur along the whip.
  out.setTransform(1, 0, 0, 1, 0, 0);
  out.globalAlpha = 1;
  out.drawImage(buf, 0, 0);
  if (blur > 2) {
    const n = 10, b = blur * K * blurDir;
    for (let i = 1; i < n; i++) {
      out.globalAlpha = 1 / (i + 1);
      out.drawImage(buf, (i / (n - 1) - .5) * b, 0);
    }
    out.globalAlpha = 1;
  }
  if (flash > 0) { out.fillStyle = `rgba(255,248,232,${clamp(flash)})`; out.fillRect(0, 0, W, H); }
  // Cinema bars, and fades at the head and tail.
  const bh = 130 * bars;
  out.fillStyle = '#000';
  out.fillRect(0, 0, W, bh);
  out.fillRect(0, H - bh, W, bh);
  const black = Math.max(1 - seg(T, 0, .6), seg(T, DUR - .9, DUR));
  if (black > 0) { out.fillStyle = `rgba(0,0,0,${black})`; out.fillRect(0, 0, W, H); }
}

// ---------- score ----------
// The soundtrack is synthesized offline so it lands on the cuts exactly: pads, braams, whooshes, drums and typing.
async function score(rate = 48000) {
  const ac = new OfflineAudioContext(2, Math.ceil(DUR * rate), rate);
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.ratio.value = 8;
  comp.attack.value = .003;
  comp.connect(ac.destination);
  // Headroom so the braams never clip; the recorder normalizes loudness afterwards.
  const master = ac.createGain();
  master.gain.value = .5;
  master.connect(comp);
  const verb = ac.createConvolver(), ir = ac.createBuffer(2, rate * 3, rate), rr = rng(4);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (rr() * 2 - 1) * (1 - i / d.length) ** 2.6; }
  verb.buffer = ir;
  const wet = ac.createGain();
  wet.gain.value = .35;
  verb.connect(wet).connect(master);
  const noise = ac.createBuffer(1, rate * 2, rate), nd = noise.getChannelData(0), nr = rng(8);
  for (let i = 0; i < nd.length; i++) nd[i] = nr() * 2 - 1;
  const out = (node, send = .3) => { node.connect(master); if (send) { const g = ac.createGain(); g.gain.value = send; node.connect(g).connect(verb); } };
  const env = (g, t, a, peak, d, sustain = 0) => {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(1e-4, sustain || 1e-4), t + a + d);
  };
  const osc = (type, f, t, len) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + len); return o; };
  const noiseSrc = (t, len) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.start(t, nr() * 1.5); s.stop(t + len); return s; };
  function pad(t0, t1, freqs, vol = .08, cutoff = 700) {
    const g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 1.2);
    g.gain.setValueAtTime(vol, Math.max(t0 + 1.2, t1 - 1));
    g.gain.linearRampToValueAtTime(0, t1 + .5);
    lp.connect(g);
    out(g, .5);
    for (const f of freqs) for (const det of [-7, 7]) { const o = osc('sawtooth', f, t0, t1 - t0 + .6); o.detune.value = det; o.connect(lp); }
  }
  function braam(t, v = .5) {
    const g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, t);
    lp.frequency.exponentialRampToValueAtTime(260, t + 2.2);
    env(g, t, .02, v, 2.8);
    lp.connect(g);
    out(g, .5);
    for (const f of [55, 82.4, 110, 164.8]) for (const det of [-12, 12]) { const o = osc('sawtooth', f, t, 3.2); o.detune.value = det; o.connect(lp); }
    const sub = osc('sine', 72, t, 1.6), sg = ac.createGain();
    sub.frequency.exponentialRampToValueAtTime(30, t + 1.2);
    env(sg, t, .005, v * 1.6, 1.4);
    sub.connect(sg);
    out(sg, 0);
    const n = noiseSrc(t, .8), ng = ac.createGain(), nf = ac.createBiquadFilter();
    nf.type = 'lowpass';
    nf.frequency.value = 1400;
    env(ng, t, .003, v * .8, .6);
    n.connect(nf).connect(ng);
    out(ng, .4);
  }
  function whoosh(t, len = .45, v = .35, up = true) {
    const n = noiseSrc(t, len + .1), bp = ac.createBiquadFilter(), g = ac.createGain();
    bp.type = 'bandpass';
    bp.Q.value = 1.3;
    bp.frequency.setValueAtTime(up ? 300 : 5000, t);
    bp.frequency.exponentialRampToValueAtTime(up ? 5000 : 300, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + len * .6);
    g.gain.linearRampToValueAtTime(0, t + len);
    n.connect(bp).connect(g);
    out(g, .3);
  }
  function riser(t0, t1, v = .3) {
    const n = noiseSrc(t0, t1 - t0), hp = ac.createBiquadFilter(), g = ac.createGain();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(200, t0);
    hp.frequency.exponentialRampToValueAtTime(7000, t1);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(v, t1);
    g.gain.linearRampToValueAtTime(0, t1 + .02);
    n.connect(hp).connect(g);
    out(g, .4);
    const o = osc('sawtooth', 110, t0, t1 - t0), og = ac.createGain(), lp = ac.createBiquadFilter();
    o.frequency.exponentialRampToValueAtTime(660, t1);
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    og.gain.setValueAtTime(0, t0);
    og.gain.linearRampToValueAtTime(v * .25, t1);
    og.gain.linearRampToValueAtTime(0, t1 + .02);
    o.connect(lp).connect(og);
    out(og, .3);
  }
  function kick(t, v = .7) {
    const o = osc('sine', 150, t, .4), g = ac.createGain();
    o.frequency.exponentialRampToValueAtTime(42, t + .12);
    env(g, t, .002, v, .35);
    o.connect(g);
    out(g, 0);
  }
  function snare(t, v = .3) {
    const n = noiseSrc(t, .25), hp = ac.createBiquadFilter(), g = ac.createGain();
    hp.type = 'highpass';
    hp.frequency.value = 1400;
    env(g, t, .002, v, .18);
    n.connect(hp).connect(g);
    out(g, .35);
    const o = osc('triangle', 190, t, .15), og = ac.createGain();
    env(og, t, .002, v * .6, .1);
    o.connect(og);
    out(og, .2);
  }
  function hat(t, v = .06) {
    const n = noiseSrc(t, .06), hp = ac.createBiquadFilter(), g = ac.createGain();
    hp.type = 'highpass';
    hp.frequency.value = 7500;
    env(g, t, .001, v, .04);
    n.connect(hp).connect(g);
    out(g, .1);
  }
  function click(t, v = .22) {
    const n = noiseSrc(t, .05), bp = ac.createBiquadFilter(), g = ac.createGain();
    bp.type = 'bandpass';
    bp.frequency.value = 3200;
    env(g, t, .001, v, .03);
    n.connect(bp).connect(g);
    out(g, .1);
  }
  function zap(t, v = .25) {
    const o = osc('sawtooth', 1800, t, .35), g = ac.createGain(), lp = ac.createBiquadFilter();
    o.frequency.exponentialRampToValueAtTime(140, t + .3);
    lp.type = 'lowpass';
    lp.frequency.value = 3000;
    env(g, t, .003, v, .3);
    o.connect(lp).connect(g);
    out(g, .4);
    kick(t + .1, .5);
  }
  function pluck(t, f, v = .1) {
    const o = osc('sawtooth', f, t, .4), g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, t);
    lp.frequency.exponentialRampToValueAtTime(300, t + .2);
    env(g, t, .003, v, .3);
    o.connect(lp).connect(g);
    out(g, .25);
  }
  function bell(t, f, v = .08) {
    for (const [m, a] of [[1, 1], [2.76, .4], [5.4, .15]]) {
      const o = osc('sine', f * m, t, 2.5), g = ac.createGain();
      env(g, t, .004, v * a, 2.2);
      o.connect(g);
      out(g, .7);
    }
  }
  // Cold open and title.
  pad(0, 8.2, [55, 110, 130.8, 164.8], .07, 600);
  riser(2.3, 5, .35);
  bell(.6, 880, .06);
  bell(2.75, 659.3, .06);
  HITS.forEach(t => braam(t, t === NOVA ? .45 : .55));
  [880, 1318.5, 1046.5].forEach((f, i) => bell(5.75 + i * .2, f, .05));
  // The horde: a driving ostinato, a whoosh into every introduction.
  const roots = [55, 43.65, 36.7, 41.2, 55];
  HORDE.forEach((m, i) => {
    const t0 = INTRO + i * SPAN;
    pad(t0, t0 + SPAN, [roots[i] * 2, roots[i] * 3, roots[i] * 4], .05, 800);
    whoosh(t0 - .32, .4, .4);
    kick(t0, .9);
  });
  const ost = [110, 110, 130.8, 110, 164.8, 110, 146.8, 130.8];
  for (let t = INTRO, i = 0; t < 25.1; t += .25, i++) {
    pluck(t, ost[i % 8] * (Math.floor((t - INTRO) / SPAN) % 2 ? .75 : 1), .07);
    if (i % 2 === 0) kick(t, .45);
    else hat(t);
  }
  // The guardians.
  whoosh(24.95, .3, .4);
  pad(25.4, 34.6, [43.65, 87.3, 103.8, 130.8], .08, 500);
  for (let t = 26.6; t < 34.5; t += .8) { kick(t, .55); kick(t + .2, .35); }
  kick(29.65, 1);
  snare(29.65, .5);
  whoosh(30.35, .3, .4);
  braam(32.35, .45);
  for (let j = 0; j < 3; j++) whoosh(32.6 + j * .12, .6, .25, false);
  // How to play: drums, typing, kills, Nova.
  whoosh(34.3, .35, .4);
  pad(34.6, 45.6, [55, 82.4, 110, 130.8], .06, 900);
  for (let t = 34.6, i = 0; t < CUT; t += .25, i++) {
    if (i % 2 === 0) kick(t, .5);
    if (i % 4 === 2) snare(t, .22);
    hat(t + .125, .04);
    pluck(t, ost[i % 8], .05);
  }
  for (const w of TYPED) {
    for (let i = 0; i < FOES[w.foe].word.length; i++) click(w.start + i * w.step);
    zap(w.kill - .12);
  }
  riser(39.4, NOVA, .3);
  for (let t = CUT, i = 0; t < 45.6; t += .5, i++) { kick(t, .9); snare(t, .35); whoosh(t - .12, .14, .2); hat(t + .25, .05); }
  // End card.
  pad(45.6, DUR, [55, 110, 138.6, 164.8, 220], .08, 1200);
  [659.3, 880, 1108.7, 1318.5].forEach((f, i) => bell(47 + i * .3, f, .05));
  return ac.startRendering();
}
function wav(audio) {
  const n = audio.length, ch = audio.numberOfChannels, bufr = new ArrayBuffer(44 + n * ch * 2), v = new DataView(bufr);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, ch, true); v.setUint32(24, audio.sampleRate, true); v.setUint32(28, audio.sampleRate * ch * 2, true);
  v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => audio.getChannelData(c));
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) v.setInt16(o, clamp(data[c][i], -1, 1) * 32767, true);
  return new Uint8Array(bufr);
}

// ---------- loading and playback ----------
async function load() {
  const image = async src => { const i = new Image(); i.src = src; await i.decode(); return createImageBitmap(i); };
  const names = ['shade', 'firewing', 'golem', 'soulflame', 'oracle', 'ash-knight', 'eclipse-king', 'mage'];
  await Promise.all([
    ...['moon', 'ember', 'astral'].map(async k => { IMG[k] = await image(`/art/arenas/${k}.webp`); }),
    ...names.map(async n => { const [layout, img] = await Promise.all([import(`/art/models/${n}.js`), image(`/art/models/${n}.webp`)]); SHEET[n] = { ...layout.default, img }; }),
    ...['Jost', 'JostBold', 'Crown'].map(f => document.fonts.load(`40px ${f}`))
  ]);
}
// Viewers of the page get the MP4, so the art (about 200 MB decoded) loads only for the recorder.
const capture = new URLSearchParams(location.search).has('capture'), ready = capture ? load() : null;
window.trailer = {
  DUR,
  ready,
  frame: t => { draw(t); return film.toDataURL('image/jpeg', .92); },
  audio: async () => {
    const bytes = wav(await score());
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
};
// The page plays the recorded MP4; only the recorder (?capture) draws the film live.
if (capture) {
  film.hidden = false;
  document.querySelector('video').remove();
}
