import { sin, cos, TAU } from '../../engine/math.js';

// Local coordinates are fractions of the guardian's width. These layers are
// drawn behind the character and brighten as its interruptible attack charges.
function crystalCrown(p, t, power) {
  for (let k = -3; k <= 3; k++) {
    const a = k * .41;
    const lift = .48 + .03 * sin(t * 3.8 + k) + .1 * power;
    p.group(sin(a) * lift, -cos(a) * lift, a);
    p.glow(0, -.07, .17, '#37dafa', .58);
    const height = .095 + .065 * (1 - Math.abs(k) / 3) + .045 * power;
    p.line([-.05, .027, 0, -height, 0, .127], '#3878d3', 0, true);
    p.line([.05, .027, 0, -height, 0, .127], '#6ad6f5', 0, true);
    p.line([0, -height, .05, .027, 0, .127, -.05, .027, 0, -height], '#adeffe', .006);
    p.line([0, -height, 0, .022, -.05, .027], '#fffce1', .006);
    p.star(0, -height, .019 + power * .017, '#ffffe7', t);
    p.end();
  }
}
function ashenWake(p, t, power) {
  for (let i = 0; i < 26; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    const life = (i * .391 + t * (.51 + .11 * (i % 4))) % 1;
    const x = sign * (.18 + .25 * sin(i * 4.2) ** 2 + .17 * life) + sin(t * 5 + i) * .026;
    const y = .35 - life * (.76 + power * .3);
    p.fade(sin(life * 3.14159) * .86, () => {
      p.glow(x, y, .11, '#ff5421', .88);
      p.line([x, y, x - .025 * sign, y + .047, x + .02 * sign, y + .022], '#ffd78b', 0, true);
    });
  }
}
function eclipseHalo(p, t, power) {
  p.oval(0, -.05, .445, .445, '#0f071cb0');
  for (let ring = 0; ring < 2; ring++) {
    const r = .435 + .046 * ring,
      turn = (ring ? 1 : -1) * t * (.38 + power * .5);
    for (let i = 0; i < 6; i++) {
      const a = turn + i * TAU / 6;
      p.oval(0, -.05, r, r, ring ? '#fbd481' : '#cb9dff', .006, a, a + .83);
      p.star(cos(a) * r, sin(a) * r - .05, .027 + power * .018, '#fff3da', -a);
    }
  }
}
const backdrops = {
  titan: crystalCrown,
  miniboss: ashenWake,
  boss: eclipseHalo
};
export function guardianAura(p, u, w) {
  if (!u.guardian) return;
  p.group(0, 0, 0, w, w);
  backdrops[u.type](p, p.opts.low ? 0 : u.walk, u.channel);
  p.end();
}
