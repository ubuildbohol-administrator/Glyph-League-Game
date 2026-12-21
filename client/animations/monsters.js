// Every walking and flying foe as a low-poly 3D model shaped after its 2D portrait: built once per type,
// posed every frame, turned to face the mage, lit by the arena and casting a shadow on the floor.
import { sin, cos, clamp, PI, TAU, CX, CY } from '../../engine/math.js';
import { lathe, tube, blade, join, mesh, curve, taper, rotX, rotY, rotZ, about, add, rgb, render, flame, skin } from './mesh.js';
import { ATLAS } from '../paint.js';
import { skinHues } from '../records.js';
import { GAIT, stride } from './impact.js';
import { rimLight } from './lighting.js';

// A ball from the top down; sz flattens it front to back.
const ball = (r, cy, s, color, sz = 1, glow) => lathe(curve(6, q => [sin(q * PI) * r, cy + cos(q * PI) * r]), s, color, sz, glow);
// Three hooked claws spreading forward from a hand.
function claws(hand, color, len = .1) {
  const m = { v: [], f: [] };
  for (let k = -1; k <= 1; k++) join(m, tube(curve(2, q => add(hand, [k * .03 + k * .03 * q, -len * .6 * q - .02 * q * q, len * q])), taper(2, .014, 0), 3, color));
  return m;
}
// An arm from the shoulder (origin) to a clawed hand, pointing out along +x.
const arm = (hand, r, color, nail) => join(tube([[0, 0, 0], [hand[0] * .55, hand[1] * .3, hand[2] * .4], hand], [r, r * .85, r * .7], 4, color), claws(hand, nail));

const BUILD = {
  // Shade: a purple smoke spirit, round head with pointed ears, a curling wisp on top, a trailing smoke tail.
  basic(s) {
    const head = ball(.19, .7, s + 1, '#5b2a8e', .92);
    for (const d of [-1, 1]) join(head, tube([[d * .14, .74, 0], [d * .26, .8, -.02], [d * .38, .88, -.06]], [.06, .035, 0], 4, '#4a2278'));
    join(head, tube(curve(5, q => [.06 * sin(q * 5), .86 + .3 * q, -.04 - .05 * q]), taper(5, .07, 0), 4, '#7a3fc0'));
    const tail = lathe([[.15, .56], [.16, .46], [.13, .36], [.09, .26], [.05, .16], [.02, .06], [0, 0]], s, '#4e2382', .9);
    return { head, tail, arm: arm([.22, -.12, .14], .035, '#5b2a8e', '#c9a2ff') };
  },
  // Firewing: a red bat demon with burning hair, little horns and great leathery wings.
  fast(s) {
    const body = lathe([[0, .64], [.08, .62], [.11, .54], [.1, .44], [.07, .36], [0, .32]], s, '#b52a1c', .85);
    const head = ball(.1, .72, s, '#c4321f', .9);
    for (const d of [-1, 1]) join(head, tube([[d * .06, .79, 0], [d * .1, .88, -.03]], [.022, 0], 3, '#5a140c'));
    for (let j = -2; j <= 2; j++) join(head, tube([[j * .02, .66, .085], [j * .02, .63, .09]], [.008, 0], 3, '#fff1d6'));
    const wing = { v: [], f: [] },
      elbow = [.22, .2, -.02],
      tips = [[.56, .3, -.06], [.62, .04, -.06], [.44, -.16, -.04]];
    join(wing, tube([[0, 0, 0], elbow], [.025, .02], 4, '#7a160e'));
    for (const tip of tips) {
      join(wing, tube([elbow, tip], [.018, 0], 3, '#7a160e'));
      join(wing, blade([0, 0, 0], tip, .2, '#9c1c12', false, [0, 0, 1]));
    }
    const leg = join(tube([[0, 0, 0], [0, -.12, .03], [0, -.2, .01]], [.03, .025, .02], 4, '#b52a1c'), claws([0, -.2, .01], '#3a0a06', .06));
    return { body, head, wing, leg, arm: arm([.13, -.1, .1], .026, '#b52a1c', '#3a0a06') };
  },
  tank: s => golem(s, '#2f3852', '#46a6ff', 4),
  titan: s => golem(s, '#3a4766', '#8fe8ff', 8),
  // Soulflame: a horned bone skull wreathed in green fire, small skulls circling it. The wisp is one of those skulls.
  splitter: s => skull(s, true),
  shard: s => skull(s, false),
  // Oracle: a hooded priest with one great eye, a gold-pointed hood, a chest gem and tentacles for legs.
  evolver(s) {
    const robe = lathe([[.07, .76], [.15, .7], [.19, .58], [.21, .46], [.2, .34]], s + 1, '#8a2a6e', .85);
    const hood = lathe([[0, 1.02], [.05, .96], [.12, .9], [.16, .8], [.17, .7], [.13, .64]], s + 1, '#7a1f5e', .95);
    join(hood, tube(curve(16, q => [sin(q * TAU) * .17, .76 + .06 * cos(q * TAU), cos(q * TAU) * .16]), taper(16, .012, .012), 3, '#e0b04a'));
    join(hood, tube([[0, .98, -.01], [0, 1.1, -.03]], [.03, 0], 4, '#e0b04a'));
    const face = lathe([[0, .82], [.1, .82], [.12, .76], [.1, .7], [0, .7]], s, '#1a0614', .5);
    const eye = lathe([[0, .012], [.05, .01], [.085, 0]], s + 1, '#ff4fa8', 1, () => 'hot');
    const gem = lathe([[0, .04], [.035, 0], [0, -.04]], 4, '#ff5ad0', .6, () => 'hot');
    const tent = tube(curve(5, q => [.1 * q, -.06 - .22 * q + .1 * q * q, .08 * q]), taper(5, .05, .006), 5, '#c2408a');
    return { robe, hood, face, eye, gem, tent, arm: arm([.24, -.08, .14], .035, '#8a2a6e', '#f2a2d6') };
  },
  // Ash Knight: spiked black plate, a spiked crown, a tattered red cape and a burning red greatsword.
  miniboss(s) {
    const torso = lathe([[.08, .82], [.2, .78], [.23, .66], [.19, .52], [.16, .42], [.19, .36]], s, '#26232b', .75, (k, j) => (k + j * 2) % 6 === 0);
    const helm = lathe([[0, .99], [.07, .97], [.1, .92], [.1, .85], [.08, .81]], s, '#1c1a20', .95);
    for (let k = 0; k < 7; k++) {
      const a = k * TAU / 7;
      join(helm, tube([[sin(a) * .09, .96, cos(a) * .09], [sin(a) * .11, 1.06 + (k % 2) * .04, cos(a) * .11]], [.02, 0], 3, '#c9a24a'));
    }
    const pauld = lathe([[0, .1], [.09, .08], [.11, .02], [.1, -.03]], s, '#2e2a33');
    for (let k = 0; k < 3; k++) join(pauld, tube([[.04 + k * .03, .08, -.02 + k * .03], [.08 + k * .05, .19, -.04 + k * .03]], [.022, 0], 3, '#9a9aa6'));
    const leg = tube([[0, 0, 0], [0, -.18, .04], [0, -.36, 0]], [.065, .06, .07], s, '#1f1d24');
    const limb = tube([[0, 0, 0], [.05, -.15, .08], [.04, -.27, .2]], [.055, .05, .045], s, '#26232b');
    const sword = mesh(blade([0, 0, 0], [0, .64, .02], .05, '#c0281a', 'hot', [1, 0, 0]), tube([[0, -.1, 0], [0, .02, 0]], [.02, .02], 4, '#3a2a1a'), tube([[-.09, 0, 0], [.09, 0, 0]], [.02, .02], 4, '#c9a24a'));
    const cape = mesh(blade([-.16, .78, -.12], [-.34, .04, -.22], .1, '#b3200f', 'crack', [0, 0, 1]), blade([.16, .78, -.12], [.34, .04, -.22], .1, '#b3200f', 'crack', [0, 0, 1]), blade([0, .8, -.14], [0, .02, -.26], .16, '#8c160a', false, [1, 0, 0]));
    return { torso, helm, pauld, leg, limb, sword, cape };
  },
  // Stage X's guardian: a tattered dark wraith with a gold horned crown, a burning gold heart and great ragged wings.
  boss(s) {
    const robe = lathe([[.08, .78], [.15, .7], [.18, .56], [.22, .4], [.27, .22], [.31, .04]], s + 2, '#231e33', .8);
    robe.v.forEach((q, i) => q[1] < .06 && (q[1] += .08 * Math.abs(sin(i * 1.9))));
    const head = lathe([[0, .96], [.07, .93], [.1, .86], [.09, .78], [.06, .74]], s, '#1a1624', .95);
    for (const d of [-1, 1]) join(head, tube(curve(4, q => [d * (.06 + .14 * q), .9 + .14 * q + .06 * q * q, -.02]), taper(4, .022, 0), 3, '#d9b04a'));
    join(head, tube([[0, .95, 0], [0, 1.1, -.02]], [.025, 0], 3, '#d9b04a'));
    const wing = { v: [], f: [] };
    for (let k = 0; k < 4; k++) join(wing, blade([0, 0, 0], [.5 - k * .06, .34 - k * .2, -.08], .07, k % 2 ? '#4a4366' : '#3b355a', false, [0, 0, 1]));
    join(wing, tube([[0, 0, 0], [.2, .22, -.03], [.48, .36, -.08]], [.02, .016, 0], 3, '#d9b04a'));
    return { robe, head, wing, arm: arm([.22, -.18, .12], .03, '#231e33', '#d9b04a') };
  }
};

function golem(s, stone, gem, spikes) {
  const n = Math.max(4, s - 2);
  const torso = lathe([[.1, .82], [.26, .78], [.32, .62], [.28, .46], [.18, .34]], n, stone, .75, (k, j) => (k * 3 + j) % 5 === 0);
  const head = lathe([[0, .9], [.09, .88], [.11, .82], [.09, .76]], n, stone, .9);
  const leg = tube([[0, 0, 0], [.01, -.16, .03], [0, -.34, 0]], [.1, .09, .11], n, stone);
  // Heavy rock fists at the end of long arms.
  const limb = join(tube([[0, 0, 0], [.06, -.2, .05], [.06, -.38, .1]], [.1, .085, .09], n, stone), ball(.12, -.44, n, stone, .9), [.06, 0, .1]);
  const gems = { v: [], f: [] };
  // Crystal clusters crowd the shoulders and crown the head.
  for (let k = 0; k < spikes; k++) {
    const d = k % 2 ? 1 : -1,
      j = Math.floor(k / 2);
    join(gems, tube([[d * (.2 + j * .04), .74, .02 + j * .03], [d * (.32 + j * .06), .98 + .06 * (j % 2), .04]], [.065, 0], 4, gem, 'hot'));
  }
  for (const x of [-.05, 0, .05]) join(gems, tube([[x, .86, .02], [x * 2, 1.02, .02]], [.04, 0], 4, gem, 'hot'));
  return { torso, head, leg, limb, gems, gem };
}

function skull(s, horned) {
  const head = lathe([[0, .86], [.1, .84], [.17, .77], [.19, .66], [.17, .56], [.12, .5]], s + 1, '#d6d0a0', .92);
  join(head, tube([[-.06, .62, .16], [.06, .62, .16]], [.025, .025], 3, '#5a5a3a'));
  const jaw = lathe([[.12, .52], [.11, .47], [.08, .43], [0, .42]], s + 1, '#c8c294', .9);
  for (let j = -3; j <= 3; j++) join(jaw, tube([[j * .028, .5, .12 - Math.abs(j) * .01], [j * .028, .55, .125 - Math.abs(j) * .01]], [.012, 0], 3, '#f4f0d0'));
  if (horned) for (const d of [-1, 1]) join(head, tube(curve(6, q => [d * (.14 + .2 * q), .8 + .2 * sin(q * 2.2), -.02 - .1 * sin(q * PI)]), taper(6, .06, 0), 5, '#4f5a24'));
  return { head, jaw, mini: horned && ball(.05, 0, 5, '#cfd09a', .9) };
}

// Pose functions: (M, t, step) -> { parts: [[mesh, T]], eyes: [points], eye colour, eyeSize, hot colour, fx(p, at, w) }.
const POSE = {
  basic(M, t) {
    const h = .06 + .04 * sin(t * 3),
      up = q => add(q, [0, h, 0]),
      smoke = q => up([q[0] + .08 * sin(t * 3 - q[1] * 9) * clamp(.6 - q[1]), q[1], q[2] - .05 * clamp(.5 - q[1])]);
    const limb = d => q => up(add(rotZ([d * q[0], q[1], q[2]], d * (.2 * sin(t * 2.2 + d) - .1)), [d * .13, .52, .03]));
    return { parts: [[M.tail, smoke], [M.head, up], [M.arm, limb(1)], [M.arm, limb(-1)]], eyes: [-1, 1].map(d => up([d * .075, .69, .17])), eye: '#ff4fd8', eyeSize: .08, hot: '#ff9cf0' };
  },
  fast(M, t) {
    const h = .2 + .06 * sin(t * 6),
      flap = sin(t * 12),
      up = q => add(q, [0, h, 0]);
    const wingT = d => q => up(add(rotY(rotZ([d * q[0], q[1], q[2]], d * .55 * flap), d * -.25), [d * .07, .58, -.04]));
    const leg = d => q => up(add(rotX(q, .3 + .15 * sin(t * 6 + d)), [d * .05, .36, 0]));
    const limb = d => q => up(add(rotZ([d * q[0], q[1], q[2]], d * -.2), [d * .09, .52, .03]));
    return {
      parts: [[M.wing, wingT(1)], [M.wing, wingT(-1)], [M.leg, leg(1)], [M.leg, leg(-1)], [M.body, up], [M.arm, limb(1)], [M.arm, limb(-1)], [M.head, up]],
      eyes: [-1, 1].map(d => up([d * .04, .73, .09])),
      eye: '#ffd84a',
      eyeSize: .06,
      hot: '#ff6a20',
      fx: (p, at, w) => {
        // Burning hair and fire licking along the top of each wing.
        const [x, y] = at(up([0, .8, 0]));
        flame(p, x, y, w * .07, t * 1.3);
        for (const d of [-1, 1]) {
          const [ex, ey] = at(wingT(d)([.22, .2, -.02]));
          flame(p, ex, ey, w * .05, t * 1.1 + d);
        }
      }
    };
  },
  tank: golemPose,
  titan: golemPose,
  splitter: skullPose,
  shard: skullPose,
  evolver(M, t) {
    const h = .03 + .02 * sin(t * 2.4),
      up = q => add(q, [0, h, 0]),
      face = q => up(add(rotX(q, PI / 2), [0, .76, .14]));
    const limb = d => q => up(add(rotZ([d * q[0], q[1], q[2]], d * .2 * sin(t * 1.8 + d)), [d * .17, .66, .03]));
    const parts = [];
    for (let k = 0; k < 6; k++) {
      const a = (k - 2.5) * .55;
      parts.push([M.tent, q => up(add(rotY(rotZ(q, .35 * sin(t * 2.5 + k * 1.3 + q[0] * 9)), PI / 2 - a), [sin(a) * .14, .34, cos(a) * .1]))]);
    }
    parts.push([M.robe, up], [M.hood, up], [M.face, up], [M.eye, face], [M.gem, q => up(add(q, [0, .58, .16]))], [M.arm, limb(1)], [M.arm, limb(-1)]);
    return { parts, eyes: [face([0, .015, 0])], eye: '#ff7fd0', eyeSize: .09, hot: '#ff9ce0' };
  },
  miniboss(M, t, st, raise=0) {
    const bob = -.02 * Math.abs(sin(st)),
      body = q => add(rotY(q, .1 * sin(st)), [0, bob, 0]);
    const leg = d => q => add(rotX(q, d * .5 * sin(st)), [d * .1, .38, 0]);
    const limb = d => q => body(add(rotX(rotZ([d * q[0], q[1], q[2]], d * (.15+raise*.43)), d > 0 ? -.5-raise*1.43 : -d * .35 * sin(st)-raise*.62), [d * .24, .74, 0]));
    const sword = q => limb(1)(add(rotX(q, -.75 + .12 * sin(t * 1.6)), [.04, -.27, .2]));
    const cape = q => body([q[0], q[1], q[2] - .08 * sin(t * 3 + q[1] * 5) * (.8 - q[1])]);
    return {
      parts: [[M.cape, cape], [M.leg, leg(1)], [M.leg, leg(-1)], [M.torso, body], [M.pauld, q => body(add(q, [.22, .78, 0]))], [M.pauld, q => body(add([-q[0], q[1], q[2]], [-.22, .78, 0]))], [M.helm, body], [M.limb, limb(1)], [M.limb, limb(-1)], [M.sword, sword]],
      eyes: [-1, 1].map(d => body([d * .035, .9, .1])),
      eye: '#ffb02a',
      eyeSize: .05,
      hot: '#ff5a1a',
      fx: (p, at, w) => {
        // The greatsword burns along its edge.
        for (const k of [.2, .4, .6]) {
          const [x, y] = at(sword([0, k, .02]));
          flame(p, x, y, w * .035, t * 1.4 + k * 9, '#ff3a14');
        }
      }
    };
  },
  boss(M, t, st, raise=0) {
    const h = .04 + .03 * sin(t * 2),
      up = q => add(q, [0, h, 0]),
      rag = q => up([q[0] + .03 * sin(t * 4 + q[0] * 9) * clamp(.4 - q[1]) * 3, q[1], q[2]]);
    const wingT = d => q => up(add(rotY(rotZ([d * q[0], q[1], q[2]], d * (.18 * sin(t * 1.6)+raise*.46)), d * -.35), [d * .1, .72, -.08]));
    const limb = d => q => up(add(rotZ([d * q[0], q[1], q[2]], d * (.15 * sin(t * 1.4 + d)+raise*1.84)), [d * .16, .66, .03]));
    return {
      parts: [[M.wing, wingT(1)], [M.wing, wingT(-1)], [M.robe, rag], [M.head, up], [M.arm, limb(1)], [M.arm, limb(-1)]],
      eyes: [-1, 1].map(d => up([d * .035, .86, .09])),
      eye: '#ffd84a',
      eyeSize: .05,
      hot: '#ffd84a',
      fx: (p, at, w) => {
        const [x, y] = at(up([0, .6, .16]));
        p.glow(x, y, w * .16, '#ffd84a', .8 + .2 * sin(t * 4));
        p.star(x, y, w * .05, '#fff6d0', t);
      }
    };
  }
};

function golemPose(M, t, st, raise=0) {
  const bob = -.03 * Math.abs(sin(st)),
    body = q => add(rotY(q, .08 * sin(st)), [0, bob, 0]);
  const leg = d => q => add(rotX(q, d * .45 * sin(st)), [d * .14, .34, 0]);
  const limb = d => q => body(add(rotX(rotZ([d * q[0], q[1], q[2]], d * (.14+raise*.69)), -d * .4 * sin(st)-raise*1.83), [d * .32, .7, 0]));
  return {
    parts: [[M.leg, leg(1)], [M.leg, leg(-1)], [M.gems, body], [M.torso, body], [M.head, body], [M.limb, limb(1)], [M.limb, limb(-1)]],
    eyes: [-1, 1].map(d => body([d * .04, .84, .09])),
    eye: '#7af2ff',
    eyeSize: .06,
    hot: M.gem
  };
}

function skullPose(M, t) {
  const h = .08 + .05 * sin(t * 2.6),
    up = q => add(q, [0, h, 0]),
    jaw = q => up(about(q, [0, .52, -.05], v => rotX(v, .12 + .1 * Math.max(0, sin(t * 4)))));
  const parts = [[M.head, up], [M.jaw, jaw]];
  // Little skulls circle the big one.
  if (M.mini) for (let k = 0; k < 3; k++) {
    const a = t * 1.2 + k * TAU / 3;
    parts.push([M.mini, q => up(add(q, [cos(a) * .38, .62 + .08 * sin(a * 2), sin(a) * .25]))]);
  }
  return {
    parts,
    eyes: [-1, 1].map(d => up([d * .07, .68, .16])),
    eye: '#a6ff3a',
    eyeSize: .08,
    hot: '#b6ff5a',
    fx: (p, at, w) => {
      // Green fire wreathes the skull and leaps off the horns.
      for (const [x0, y0] of [[0, .88], [-.16, .8], [.16, .8], [-.22, .6], [.22, .6]]) {
        const [x, y] = at(up([x0, y0, -.04]));
        flame(p, x, y, w * (x0 ? .06 : .09), t + x0 * 9, '#7cff2a', '#eaffc0');
      }
    }
  };
}

// Fills the same space as each creature's old portrait.
const SCALE = { fast: 1.05, splitter: 1.45, shard: 1.45, evolver: 1.25, basic: 1.35, boss: 1.05, miniboss: 1.1 };
// Every creature wears its own portrait as a painted skin.
const SKIN = { basic: 1, fast: 2, tank: 3, titan: 3, splitter: 4, shard: 4, evolver: 5, miniboss: 6, boss: 7 };
const cache = new Map(),
  skins = new Map();
// Spreads new walkers' redraws across frames so no frame redraws them all at once.
let stagger = 0;
// Milliseconds of walker redraws allowed per frame before the rest reuse their last pose (world.js resets it).
const BUDGET = 3;

// Hyper3D models baked into sprite sheets by illustrations/bake3d.mjs: frames in a grid of s.cols, each clip's views in turn.
// A missing clip falls back to the first row.
// They draw as two cross-faded images, cheaper than any mesh; until a sheet loads, the mesh above stands in.
const MODELS = { basic: 'shade', fast: 'firewing', tank: 'golem', titan: 'golem', splitter: 'soulflame', shard: 'soulflame', evolver: 'oracle', miniboss: 'ash-knight', boss: 'eclipse-king', hero: 'mage' }, sheets = {};
function sheet(type, ctx) {
  const name = MODELS[type];
  if (!name || typeof Image === 'undefined') return null;
  let s = sheets[name];
  if (!s) {
    s = sheets[name] = { name, ready: false };
    const img = new Image();
    img.src = `/art/models/${name}.webp`;
    // Kept as a bitmap so every frame is decoded up front: an <img> decodes regions lazily, a ~30 ms stall the first time a clip plays.
    s.loading = Promise.all([import(`/art/models/${name}.js`), img.decode().then(() => globalThis.createImageBitmap ? createImageBitmap(img).catch(() => img) : img)])
      .then(([layout, img]) => {
        // One invisible pixel on the arena canvas sends the sheet to the GPU now, not on its first visible frame.
        ctx.save();
        ctx.globalAlpha = .004;
        ctx.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
        ctx.restore();
        Object.assign(s, layout.default, { img, ready: true });
      }, () => {});
  }
  return s.ready ? s : null;
}
// Loads every sheet on the title screen, so no foe's first entrance or death stalls a fight while its sheet decodes and uploads.
// shortcut: needs ~210 MB of decoded sheets, so only where the browser reports 4 GB or more; elsewhere sheets still load on first sight.
export async function preloadModels(ctx, signal) {
  if (!(navigator.deviceMemory >= 4)) return;
  // Two decoders, starting with the first arena. A model needed in play can
  // still start immediately through sheet(), even if it hasn't been queued.
  const queue = ['hero', 'basic', 'fast', 'tank', 'splitter', 'evolver', 'miniboss', 'boss'];
  async function loadNext() {
    while (queue.length && !signal?.aborted) {
      const type = queue.shift();
      sheet(type, ctx);
      await sheets[MODELS[type]]?.loading;
    }
  }
  await Promise.all([loadNext(), loadNext()]);
}

// A single atlas can exceed the browser's entire pending canvas image
// budget. Pin only the current poses in draw calls, at native resolution.
// Reuse the same tinted tile through every blend of a wizard animation.
const tiles = new Map();
const TILE_BYTES = (globalThis.navigator?.deviceMemory < 4 ? 6 : 16) * 1024 * 1024;
let usedBytes = 0;
function drawPose(ctx, s, n, width, skin = 0) {
  const { size, cols } = s;
  const x = n % cols * size, y = Math.floor(n / cols) * size;
  const key = s.name + '/' + n + '/' + skin;
  let tile = tiles.get(key);
  if (tile) {
    tiles.delete(key);
  } else {
    usedBytes += size * size * 4;
    while (usedBytes > TILE_BYTES && tiles.size) {
      const oldest = tiles.keys().next().value;
      const evicted = tiles.get(oldest);
      usedBytes -= evicted.width * evicted.height * 4;
      tiles.delete(oldest);
      if (evicted.width === size) tile = evicted;
    }
    if (!tile) {
      tile = document.createElement('canvas');
      tile.width = tile.height = size;
    }
    const c = tile.getContext('2d');
    // Recycled tiles can be a different pose or skin. Replace transparent
    // pixels too, otherwise the previous silhouette would show through.
    c.clearRect(0, 0, size, size);
    c.filter = skin ? 'hue-rotate(' + skinHues[skin] + 'deg)' : 'none';
    c.drawImage(s.img, x, y, size, size, 0, 0, size, size);
    tile.oncontextlost = () => {
      if (tiles.get(key) === tile) {
        tiles.delete(key);
        usedBytes -= size * size * 4;
      }
    };
  }
  tiles.set(key, tile);
  ctx.drawImage(tile, -width / 2, -width * s.feet, width, width);
}
// Frame position in clip c at phase (0-1): [frame, next frame, blend]. Loops wrap the last frame into the first,
// forward-and-back clips (idle slices with no true repeat) bounce at both ends, one-shots hold their last frame.
function pick(c, phase, loop) {
  const q = (phase % 1 + 1) % 1, last = c.frames - 1;
  if (c.pingpong && loop) {
    const f = (q < .5 ? q * 2 : 2 - q * 2) * last, f0 = Math.floor(f);
    return [f0, Math.min(f0 + 1, last), f - f0];
  }
  const f = (loop ? q : Math.min(phase, .999)) * c.frames, f0 = Math.floor(f) % c.frames;
  return [f0, loop ? (f0 + 1) % c.frames : Math.min(f0 + 1, last), f - Math.floor(f)];
}
/* The arena mage's baked 3D frame: clip at phase (0-1, wrapping when loop), feet at (x, feet), h pixels tall,
   facing right when flip. Returns false until the sheet has loaded, so the painted pose can stand in. */
export function drawHero3d(p, clip, phase, loop, x, feet, h, flip) {
  const s = sheet('hero', p.c);
  if (!s) return false;
  const c = s.clips.find(k => k.clip === clip) || s.clips[0],
    [f0, f1, mix] = pick(c, phase, loop), D = h / s.unit, ctx = p.c;
  ctx.save();
  ctx.translate(x, feet);
  if (flip) ctx.scale(-1, 1);
  for (const [i, a] of [[f0, 1], [f1, mix]]) {
    if (a < .05) continue;
    ctx.globalAlpha *= a;
    const n = c.start + i;
    drawPose(ctx, s, n, D, p.book?.skin);
    ctx.globalAlpha /= a;
  }
  ctx.restore();
  return true;
}
function drawBaked(p, s, u, x, y, w, o) {
  // A leap plays the jump; a charge or dash runs its walk cycle at the ground it covers; a glide, blink or sink holds idle.
  const style = u.jump?.style, run = style === 'charge' || style === 'dash',
    clip = u.jump ? (run ? 'walk' : style === 'leap' || !style ? 'jump' : 'idle') : u.channel > 0 ? 'attack' : o.bake ? 'walk' : 'idle',
    row = Math.max(0, s.clips.findIndex(c => c.clip === clip)), c = s.clips[row],
    // Legged foes step with their stride; floaters, fliers and the boss have no gait and loop on the clock.
    // The colossus plays its strike while its shots are cast (the first 40% of the wind-up), then holds it.
    phase = clip === 'jump' ? u.jump.progress : run ? u.jump.travel / (u.size * 1.1) : clip === 'attack' ? (u.anchored ? Math.min(1, u.channel / .4) : u.channel) : clip === 'walk' && GAIT[u.type] ? stride(u) / TAU : ((u.fxFrozenAt ?? p.clock) + u.phase) / c.duration,
    [f0, f1, mix] = pick(c, phase, clip === 'walk' || clip === 'idle'),
    // Same turn toward the mage as the meshes, snapped to the nearest baked view; right turns are mirrored left ones.
    yaw = (o.yaw || 0) + .8 * Math.atan2(CX - u.x, Math.abs(CY - u.y) / .45 + 300), turn = -Math.abs(yaw),
    view = s.views.reduce((best, v, i) => Math.abs(v - turn) < Math.abs(s.views[best] - turn) ? i : best, 0),
    // The sheet records where the feet and one unit of height fall in a frame; .94 units matches the mesh's height.
    W = w * (SCALE[u.type] || 1.2), D = W * .94 / s.unit, feet = y + W * .36, base = c.start + view * c.frames, ctx = p.c;
  ctx.save();
  ctx.translate(x, feet);
  if (o.tilt) ctx.rotate(o.tilt);
  if (o.roll) ctx.rotate(o.roll);
  if (yaw > 0 && s.views[view]) ctx.scale(-1, 1);
  ctx.globalAlpha *= o.alpha ?? 1;
  // Hits wash the knight toward white and death chars it dark, as on the meshes; filters only run during those moments.
  if (o.char || o.flash) ctx.filter = `brightness(${(1 + 2.2 * (o.flash || 0)) * (1 - .85 * (o.char || 0))}) saturate(${1 - .7 * (o.flash || 0)})`;
  const frame = (i, a) => {
    ctx.globalAlpha *= a;
    const n = base + i;
    drawPose(ctx, s, n, D);
    ctx.globalAlpha /= a;
  };
  // Only the near-still idle cross-fades; blending a moving body's frames shows two bodies, so motion cuts cleanly.
  if (clip === 'idle') {
    frame(f0, 1);
    if (mix > .05) frame(f1, mix);
  } else frame(mix < .5 ? f0 : f1, 1);
  ctx.restore();
  return q => [x + q[0] * W, feet - q[1] * W];
}

/* The boss-fight colossus as its baked 3D model, feet where the mesh colossus stood. death (0-1) chars and fades it.
   Returns where its eyes, mouth and claws are (projectile origins), or null until the sheet has loaded. */
export function drawGiant(p, u, death = 0) {
  const s = sheet(u.type, p.c);
  if (!s) return null;
  const t = u.fxFrozenAt ?? p.clock, rage = u.enraged ? 1 : 0, ch = death ? 0 : clamp(u.channel || 0),
    stag = clamp(u.stagger || 0), w = u.size * .74, W = w * (SCALE[u.type] || 1.2), feet = u.y + 155,
    // It trembles as a blow builds and shakes with fury once enraged; a dodge rocks it back.
    quake = (Math.max(0, ch - .6) * 8 + rage * 1.5) * sin(t * 53), side = u.x < CX ? -1 : 1;
  if (!death) {
    p.glow(u.x, feet - W * .05, W * .7, rage ? '#ff1a2e' : u.signature.color, .3 + .1 * sin(t * 3) + ch * .3, .25);
    p.oval(u.x, feet, W * .34, W * .08, '#0008198c');
  }
  const at = drawBaked(p, s, u, u.x + quake, feet - W * .36, w, { tilt: side * stag * .22, flash: clamp((u.fxFlash || 0) / .17), char: death, alpha: 1 - clamp((death - .5) / .5) });
  return { eyes: [-1, 1].map(k => at([k * .035, .82])), mouth: at([0, .76]), hands: [1, -1].map(k => at([k * .3, .45])) };
}

/* Draws u's model with its feet on the floor below (x, y), w pixels per unit.
   o: tilt (lean in radians), roll (knocked-over corpses, about the feet), flash, char, alpha, shadow,
   bake (a live walker: its model may be kept as a bitmap and reused for a frame or two at lower detail). */
export function drawMonster(p, u, x, y, w, o = {}) {
  // In Smooth, small foes use their painted atlas frame. Guardians retain
  // articulated meshes and the normal animation clock on every tier.
  if (p.detail === 0 && !u.guardian && u.sprite != null) {
    const angle = o.roll || o.tilt || 0;
    p.sprite(u.sprite,x,y,w*.91,u.x>CX,angle);
    if (o.flash) p.whiteSprite(u.sprite,x,y,w*.91,u.x>CX,angle,o.flash);
    if (o.char) p.whiteSprite(u.sprite,x,y,w*.91,u.x>CX,angle,o.char,'#100815');
    return;
  }
  const baked3d = sheet(u.type, p.c);
  if (baked3d) return drawBaked(p, baked3d, u, x, y, w, o);
  // Give guardians priority over minion poses. Movement and aiming still
  // follow the live simulation, even while a cached pose is on screen.
  // Poses refresh on a time budget (guardians 60 a second, others 30), so limbs move just as
  // smoothly at 60 Hz as at 240 Hz, and faster screens spend less per frame. Slow devices stretch it a little.
  const period = o.bake ? (u.guardian ? [1/30, 1/45, 1/60] : [1/20, 1/24, 1/30])[p.detail ?? 2] * (1 + .25 * (p.pace || 0)) : 0,
    b = u.baked,
    age = b ? p.clock - b.clock : Infinity,
    // Once this frame's redraw budget is spent, walkers keep their pose for up to three more frames, so no one frame
    // redraws everyone, not even the first frame after a pause or cutscene, and no walker freezes.
    late = !u.guardian && p.bakeSpent > BUDGET && b && b.skips < 3;
  if (period && b && b.period === period && (o.flash || 0) === b.flash && (age >= 0 && age < period || late) && Math.abs(b.w - w) < w * .04) {
    if (!(age >= 0 && age < period)) b.skips++;
    const [sx, sy, sw, sh] = b.src;
    p.c.drawImage(b.canvas, sx, sy, sw, sh, x - b.ox + sx / b.k, y - b.oy + sy / b.k, sw / b.k, sh / b.k);
    glint(p, b.look, x - b.x, y - b.y);
    return b.at;
  }
  if (period) return bake(p, u, x, y, w, o, period);
  return model(p, u, x, y, w, o);
}

// Draws the model into the unit's own small bitmap at the canvas's scale, then onto the arena.
function bake(p, u, x, y, w, o, period) {
  const main = p.c,
    m = main.getTransform(),
    k = Math.hypot(m.a, m.b),
    W = w * 3.2,
    H = w * 3,
    ox = W / 2,
    oy = w * 2.2;
  const b = u.baked ??= { canvas: document.createElement('canvas') };
  const g = b.ctx ??= b.canvas.getContext('2d');
  const pw = Math.ceil(W * k), ph = Math.ceil(H * k);
  const begun = performance.now();
  if (b.canvas.width < pw || b.canvas.height < ph) {
    b.canvas.width = Math.ceil(pw / 32) * 32;
    b.canvas.height = Math.ceil(ph / 32) * 32;
    b.src = null;
  }
  // Only the part the last pose covered needs clearing, and only the part this pose covers is copied out.
  const cw = b.canvas.width, ch = b.canvas.height, last = b.src || [0, 0, cw, ch];
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(...last);
  g.setTransform(k, 0, 0, k, (ox - x) * k, (oy - y) * k);
  p.c = g;
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  let look;
  try {
    look = model(p, u, x, y, w, { ...o, box }, true);
    if (p.detail) rimLight(g, x, y, w * (SCALE[u.type] || 1.2), CX - u.x, CY - u.y);
  } finally {
    p.c = main;
  }
  const sx = Math.max(0, Math.floor((box[0] - x + ox) * k) - 3), sy = Math.max(0, Math.floor((box[1] - y + oy) * k) - 3),
    src = box[0] > box[2] ? [0, 0, 1, 1] : [sx, sy, Math.min(cw, Math.ceil((box[2] - x + ox) * k) + 3) - sx, Math.min(ch, Math.ceil((box[3] - y + oy) * k) + 3) - sy];
  // A new or changed cadence starts at the next stagger slot, so walkers never all redraw on one frame.
  Object.assign(b, { clock: b.period === period ? p.clock : p.clock - (stagger++ % 4) * period / 4, period, flash: o.flash || 0, w, x, y, ox, oy, k, src, skips: 0, at: look.at, look });
  p.bakeSpent = (p.bakeSpent || 0) + performance.now() - begun;
  main.drawImage(b.canvas, src[0], src[1], src[2], src[3], x - ox + src[0] / k, y - oy + src[1] / k, src[2] / k, src[3] / k);
  glint(p, look, 0, 0);
  return look.at;
}

// Eyes and flames go straight onto the arena (they glow additively, and keep burning between redraws).
function glint(p, look, dx, dy) {
  const { eyes, size, eye, seen, fx, w } = look;
  for (const [ex, ey] of eyes) {
    p.glow(ex + dx, ey + dy, w * size, eye, .95 * seen);
    p.glow(ex + dx, ey + dy, w * size * .35, '#ffffff', .8 * seen);
  }
  if (fx && seen > .3) {
    p.c.save();
    p.c.translate(dx, dy);
    fx();
    p.c.restore();
  }
}

function model(p, u, x, y, w, o, quiet = false) {
  // Fewer facets when the device is struggling.
  const low = !!p.opts.low || p.detail === 0 || (!u.guardian && p.detail === 1),
    type = BUILD[u.type] ? u.type : 'basic',
    key = type + low;
  if (!cache.has(key)) cache.set(key, BUILD[type](low ? 5 : 7));
  const t = (u.fxFrozenAt ?? p.clock) + u.phase,
    // Like the portraits, every creature faces the camera, only turned partway toward the mage.
    yaw = (o.yaw || 0) + .8 * Math.atan2(CX - u.x, Math.abs(CY - u.y) / .45 + 300),
    pose = POSE[type](cache.get(key), t, GAIT[u.type] ? stride(u) : 0,o.raise);
  const G = q => {
    let r = rotY(q, yaw);
    if (o.bend) r=about(r,[0,.31,0],v=>rotX(v,o.bend*clamp(q[1]*2)));
    if (o.jolt) r=about(r,[0,.35,0],v=>rotX(v,o.jolt*clamp(q[1]*1.6)));
    if (o.tilt) r = about(r, [0, .45, 0], v => rotZ(v, -o.tilt));
    return o.roll ? rotZ(r, -o.roll) : r;
  };
  w *= SCALE[type] || 1.2;
  const art = SKIN[type] != null && p.images?.cast;
  if (art && !skins.has(key)) skins.set(key, skin(art, ATLAS[SKIN[type]], POSE[type](cache.get(key), 0, 0).parts));
  const uv = art && skins.get(key);
  const at = render(p, pose.parts.map(([m, T], i) => [m, q => G(T(q)), uv && uv[i]]), {
    skin: art,
    // Small walkers only get painted texels on their larger faces; guardians show more of their art.
    texel: u.guardian ? 50 : 160,
    x,
    y: y + w * .36,
    w,
    shadow: o.shadow ?? true,
    box: o.box,
    flash: o.flash,
    char: o.char,
    alpha: o.alpha,
    rim: rgb(u.color),
    hot: rgb(pose.hot),
    glow: 1
  });
  const look = { at, w, eyes: pose.eyes.map(e => at(G(e))), size: pose.eyeSize, eye: pose.eye, seen: 1 - (o.char || 0), fx: pose.fx && (() => pose.fx(p, q => at(G(q)), w)) };
  if (quiet) return look;
  glint(p, look, 0, 0);
  return at;
}
