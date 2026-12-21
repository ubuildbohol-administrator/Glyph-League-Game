// Bakes a rigged Hyper3D model (illustrations/models/<name>.glb) into a sprite sheet the game draws with drawImage,
// so 3D characters cost no more per frame than a painting. Dev tool only: needs three and puppeteer-core plus Edge or Chrome.
// Usage: node illustrations/bake3d.mjs ash-knight [--preview]
// Extra clips retargeted onto the same rig (Hyper3D rodin_rigging_retarget) go in illustrations/models/<name>-clips/<id>.glb.
// --preview writes a front-view contact sheet of every clip at 3 fps to illustrations/models/<name>-preview.webp, to choose spans.
// Writes public/art/models/<name>.webp (frames packed in a grid: each clip's views in turn) and <name>.js (layout module).
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const name = process.argv[2] || 'ash-knight';
// One view turned left (radians); the game mirrors it for the right, which also keeps clips that swing the body
// around from showing their back. Every extra view or frame costs graphics memory for as long as the game runs:
// keep all eight sheets together under about 200 MB decoded (191 MB now), or the GPU runs short and Chrome wipes canvases to black.
// Game state -> [Hyper3D catalog animation id (clip names contain it), start, end as shares of the clip, fps].
// No catalog clip swings a sword, so the knight's strike is the overhead swing of a golf drive (only its front-facing second half);
// the idle is the front-facing offensive stance. Slow clips bake at 10 fps; the game cross-fades between frames.
// Models without a skeleton (floaters) use '@' motions instead: [motion, 0, seconds, fps], whole-body moves defined in the page.
const FLOAT = { idle: ['@float', 0, 2, 8], walk: ['@drift', 0, 1, 10], attack: ['@lunge', 0, .8, 12], jump: ['@hop', 0, 1, 12] };
const SPEC = {
  'ash-knight': {
    clips: { idle: ['human_000040', 0, .2, 10], walk: ['human_000089', 0, 1, 20], attack: ['human_000023', .5, .95, 10], jump: ['human_000171', 0, 1, 12] }, size: 320, views: [-.55], pitch: .34
  },
  shade: { clips: FLOAT, size: 224, views: [-.55], pitch: .34, unlit: true },
  soulflame: { clips: FLOAT, size: 224, views: [-.55], pitch: .34, unlit: true },
  oracle: { clips: FLOAT, size: 224, views: [-.55], pitch: .34, unlit: true },
  golem: { clips: { idle: ['human_000040', 0, .2, 10], walk: ['human_000053', 0, 1, 20], attack: ['human_000038', .3, .8, 10], jump: ['human_000171', 0, 1, 12] }, size: 224, views: [-.55], pitch: .34, unlit: true },
  firewing: { clips: { idle: ['bird_000003', 0, 1, 10], walk: ['bird_000001', 0, 1, 10], attack: ['bird_000002', 0, .3, 10], jump: ['bird_000001', 0, 1, 12] }, size: 224, views: [-.55], pitch: .34, unlit: true },
  // The arena mage: one three-quarter view, mirrored by the game when it faces the other way.
  mage: { clips: { idle: ['human_000093', 0, .25, 10], aim: ['human_000126', .25, .5, 10], cast: ['human_000064', .15, .65, 12], surge: ['human_000016', .1, .35, 10], hurt: ['human_000026', 0, .6, 12] }, size: 320, views: [-.5], pitch: .2, unlit: true },
  'eclipse-king': { clips: { idle: ['human_000040', 0, .2, 10], walk: ['human_000088', 0, 1, 20], attack: ['human_000165', 0, .46, 12], jump: ['human_000171', 0, 1, 12] }, size: 320, views: [-.55], pitch: .34, unlit: true }
};
const preview = process.argv.includes('--preview');
const spec = SPEC[name];
if (!spec) throw new Error('No bake spec for ' + name);

const browsers = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const executablePath = browsers.find(existsSync);
if (!executablePath) throw new Error('Install Edge or Chrome to bake 3D sprites.');

// The three package is served whole so the loader's relative imports resolve.
const files = { '/model.glb': `illustrations/models/${name}.glb` }, clipDir = `illustrations/models/${name}-clips`;
const extra = existsSync(clipDir) ? readdirSync(clipDir).filter(f => f.endsWith('.glb')) : [];
for (const f of extra) files['/clips/' + f] = clipDir + '/' + f;
const page = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from '/three/examples/jsm/loaders/GLTFLoader.js';
const spec = ${JSON.stringify(spec)}, preview = ${preview}, loader = new GLTFLoader();
const gltf = await loader.loadAsync('/model.glb');
for (const f of ${JSON.stringify(extra)}) gltf.animations.push(...(await loader.loadAsync('/clips/' + f)).animations);
const scene = new THREE.Scene(), root = gltf.scene;
// Unlit models use Hyper3D's shaded texture, whose painted light already matches the 2D art; scene lights would darken it twice.
if (spec.unlit) root.traverse(o => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ map: o.material.map || o.material.emissiveMap, transparent: o.material.transparent, alphaTest: .5, side: THREE.DoubleSide }); });
scene.add(root);
// Match the game's key light (upper left, toward the viewer) with a warm rim from behind.
scene.add(new THREE.HemisphereLight(0xd8d0ff, 0x2a1810, 1.3));
const key = new THREE.DirectionalLight(0xfff1dc, 2.6); key.position.set(-.45, .6, .65); scene.add(key);
const rim = new THREE.DirectionalLight(0xff6a2a, 1.8); rim.position.set(.5, .3, -.8); scene.add(rim);
// Feet on y = 0, one unit tall, so the game can size frames like its other monsters.
// Wide models (spread wings) fit their span instead, so nothing leaves the frame.
const box = new THREE.Box3().setFromObject(root), height = Math.max(box.max.y - box.min.y, (box.max.x - box.min.x) / 1.15);
root.scale.setScalar(1 / height);
root.position.set(-(box.min.x + box.max.x) / 2 / height, -box.min.y / height, -(box.min.z + box.max.z) / 2 / height);
const W = 1.6, camera = new THREE.OrthographicCamera(-W, W, W, -W, -10, 10);
camera.position.set(0, .5 + Math.sin(spec.pitch), Math.cos(spec.pitch)); camera.lookAt(0, .5, 0); camera.updateMatrixWorld();
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setClearColor(0, 0); renderer.outputColorSpace = THREE.SRGBColorSpace;
const mixer = new THREE.AnimationMixer(root), rows = [], rest = root.position.clone(), rest0 = root.scale.x;
// Whole-body motions for unrigged models, phase q in [0, 1): lift, lean toward the camera, turn and scale.
const wave = q => Math.sin(q * Math.PI * 2);
const MOTION = {
  float: q => ({ y: .03 * wave(q), ry: .08 * wave(q), rz: .03 * wave(q + .25) }),
  drift: q => ({ y: .025 * Math.abs(wave(q)), rx: .14, rz: .05 * wave(q) }),
  lunge: q => { const w = Math.min(1, q / .4), t = Math.max(0, (q - .4) / .6), e = 1 - (1 - t) ** 3; return { rx: -.18 * w * (1 - e) + .35 * e, z: .14 * e, s: 1 - .05 * w + .13 * e }; },
  hop: q => ({ y: .3 * Math.sin(Math.PI * q), sy: 1 - .12 * Math.sin(Math.PI * Math.min(1, q * 4)) })
};
const pose = (m = {}) => {
  root.position.set(rest.x, rest.y + (m.y || 0), rest.z + (m.z || 0));
  root.rotation.set(m.rx || 0, root.rotation.y, m.rz || 0);
  root.scale.set(rest0 * (m.s || 1), rest0 * (m.s || 1) * (m.sy || 1), rest0 * (m.s || 1));
};
// Clips the game repeats (walk, idle, aim) must loop without a seam: the walk stays in place (the game moves the monster,
// so travel baked into the hips would slide the body forward and snap it back), and the span ends where the pose
// comes back to the start, not at an arbitrary cut.
const LOOPS = ['walk', 'idle', 'aim'];
function looped(source, from, to) {
  const clip = source.clone();
  for (const t of clip.tracks) if (t.name.endsWith('.position')) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
  const turns = clip.tracks.filter(t => t.name.endsWith('.quaternion')).map(t => t.createInterpolant());
  const at = time => turns.map(q => [...q.evaluate(time)]), start = at(from);
  const gap = time => at(time).reduce((d, q, i) => d + 1 - Math.abs(q[0] * start[i][0] + q[1] * start[i][1] + q[2] * start[i][2] + q[3] * start[i][3]), 0);
  // The first time after .8 s the pose is back where it started (or failing that, the closest one).
  let best = to, low = Infinity;
  for (let time = from + Math.min(.8, (to - from) * .45); time <= to + 1e-6; time += 1 / 120) {
    const d = gap(time);
    if (d < low) { low = d; best = time; }
    if (d < .01 && gap(time + 1 / 120) > d) break;
  }
  // No true repeat in the span (a slice of a longer idle): keep the whole span and let the game play it forward then back.
  const pingpong = low > .01;
  console.log(source.name, pingpong ? 'plays forward and back' : 'loops at ' + ((best - from) / (to - from)).toFixed(2) + ' of the span', 'gap', low.toFixed(4));
  return { clip, span: pingpong ? to - from : best - from, pingpong };
}
// In preview every clip plays whole at 3 fps from the front; otherwise the spec's spans at full rate.
const jobs = preview
  ? gltf.animations.map(clip => ({ id: clip.name, clip, from: 0, span: Math.min(clip.duration, 30), frames: Math.min(90, Math.max(1, Math.round(clip.duration * 3))), views: [0] }))
  : Object.entries(spec.clips).map(([id, [source, a, b, fps]]) => {
    if (source[0] === '@') return { id, motion: MOTION[source.slice(1)], clip: { name: source }, from: 0, span: b, frames: Math.round(b * fps), views: spec.views };
    let clip = gltf.animations.find(c => c.name.includes(source));
    if (!clip) throw new Error('No clip ' + source + ' in ' + gltf.animations.map(c => c.name));
    let from = clip.duration * a, span = clip.duration * (b - a);
    let pingpong = false;
    if (LOOPS.includes(id)) ({ clip, span, pingpong } = looped(clip, from, clip.duration * b));
    return { id, clip, from, span, pingpong, frames: Math.max(1, Math.round(span * fps)), views: spec.views };
  });
// Every frame of a job, posed in turn.
const each = async (job, fn) => {
  mixer.stopAllAction();
  if (!job.motion) mixer.clipAction(job.clip).play();
  for (const yaw of job.views) {
    await new Promise(r => setTimeout(r));
    for (let f = 0; f < job.frames; f++) {
      if (job.motion) pose(job.motion(f / job.frames)); else mixer.setTime(job.from + f / job.frames * job.span);
      root.rotation.y = yaw + (job.motion?.(f / job.frames).ry || 0);
      fn(f, yaw);
    }
  }
  pose();
};
// Measure pass: render every frame wide and find where any pixel lands, so the square frame fits the whole motion
// (leaps and slams included) instead of cutting the model off at its edge.
const M = 128, px = new Uint8Array(M * M * 4), gl = renderer.getContext();
let x0 = M, x1 = -1, y0 = M, y1 = -1;
renderer.setSize(M, M, false);
for (const job of jobs) await each(job, () => {
  renderer.render(scene, camera);
  gl.readPixels(0, 0, M, M, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) if (px[(y * M + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
});
const at = p => -W + (p + .5) / M * 2 * W, pad = 2 * W / M * 1.5;
// Horizontally centred on the feet so the game's mirroring stays put; vertically just around the motion.
const half = Math.max(Math.abs(at(x0)), Math.abs(at(x1)), (at(y1) - at(y0)) / 2) + pad, mid = (at(y0) + at(y1)) / 2;
Object.assign(camera, { left: -half, right: half, top: mid + half, bottom: mid - half }); camera.updateProjectionMatrix();
// Where the feet (y = 0) and one unit of height land in a frame, so the game can stand the sprite on its shadow.
const feet = (1 - new THREE.Vector3(0, 0, 0).project(camera).y) / 2, unit = (new THREE.Vector3(0, 1, 0).project(camera).y - new THREE.Vector3(0, 0, 0).project(camera).y) / 2;
// A bigger frame gets more pixels, so the model keeps the sharpness spec.size gave the old .62 frame.
const size = preview ? 160 : Math.ceil(spec.size * Math.min(1.4, half / .62) / 16) * 16, total = jobs.reduce((n, j) => n + j.frames * j.views.length, 0);
// Preview keeps one row per clip to read; the game sheet packs as many frames to a row as fit in 4096 pixels, the largest
// texture many laptop and phone GPUs hold. A bigger sheet can't live on the GPU: Chrome then skips it or draws it on the CPU.
const cols = preview ? Math.max(...jobs.map(j => j.frames)) : Math.floor(4096 / size);
const sheet = document.createElement('canvas');
sheet.width = cols * size; sheet.height = (preview ? jobs.length : Math.ceil(total / cols)) * size;
if (sheet.width > (preview ? 16384 : 4096) || sheet.height > (preview ? 16384 : 4096)) throw new Error('Sheet over 4096 px: lower fps, size or a span');
const g = sheet.getContext('2d');
renderer.setSize(size, size, false);
console.log('frame', half.toFixed(2), 'size', size);
let row = 0, next = 0;
for (const job of jobs) {
  const start = next;
  console.log('baking', job.id);
  await each(job, (f, yaw) => {
    if (!f && yaw !== job.views[0]) row++;
    renderer.render(scene, camera);
    const cell = preview ? [f, row] : [next % cols, Math.floor(next / cols)];
    next++;
    g.drawImage(renderer.domElement, cell[0] * size, cell[1] * size);
    if (preview) { g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText((f / job.frames).toFixed(2), f * size + 4, row * size + 14); if (!f) { g.fillStyle = '#ff0'; g.fillText(job.id, 4, row * size + 28); } }
  });
  row++;
  rows.push({ clip: job.id, source: job.clip.name, start, frames: job.frames, duration: job.span, ...(job.pingpong && { pingpong: true }) });
}
window.baked = { data: sheet.toDataURL('image/webp', preview ? .8 : .9), layout: { size, cols, views: spec.views, feet, unit, clips: rows } };
</script>`;

const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(page);
  const file = files[path] || (path.startsWith('/three/') && !path.includes('..') ? 'node_modules' + path : null);
  if (!file || !existsSync(file)) return console.error('404', path), res.writeHead(404).end();
  res.writeHead(200, { 'content-type': path.endsWith('.js') ? 'text/javascript' : 'model/gltf-binary' }).end(readFileSync(file));
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));

const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 1800000, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const tab = await browser.newPage();
  tab.on('pageerror', e => console.error(e));
  tab.on('console', m => console.log(m.text()));
  await tab.goto(`http://127.0.0.1:${server.address().port}/`);
  await tab.waitForFunction('window.baked', { timeout: 600000 });
  const { data, layout } = await tab.evaluate(() => window.baked);
  if (preview) {
    writeFileSync(`illustrations/models/${name}-preview.webp`, Buffer.from(data.split(',')[1], 'base64'));
    console.log('preview', layout.clips.map(c => c.source).join(', '));
    process.exitCode = 0;
  } else {
  mkdirSync('public/art/models', { recursive: true });
  writeFileSync(`public/art/models/${name}.webp`, Buffer.from(data.split(',')[1], 'base64'));
  writeFileSync(`public/art/models/${name}.js`, `// Generated by illustrations/bake3d.mjs.\nexport default ${JSON.stringify(layout)};\n`);
  console.log(name, layout.clips.map(c => `${c.clip}<-${c.source} ${c.frames}f`).join(', '));
  }
} finally {
  await browser.close();
  server.close();
}
