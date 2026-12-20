const STAGES = [{
  name: 'Moonlit Shrine',
  key: 'moon',
  numeral: 'I',
  tint: '#79f5ec',
  line: 'Banish the Crystal Titan before the bell.'
}, {
  name: 'Ember Citadel',
  key: 'ember',
  numeral: 'II',
  tint: '#ffad5c',
  line: 'Interrupt the Ash Knight before he unleashes his flames.'
}, {
  name: 'Astral Eclipse',
  key: 'astral',
  numeral: 'III',
  tint: '#cca8ff',
  line: 'Break the Eclipse King’s curse in sixty seconds.'
}];
const MODES = [{
  name: 'Apprentice',
  pace: 1.32,
  travel: 1.28,
  pts: .8,
  tip: 'Slower waves and shorter words'
}, {
  name: 'Arcanist',
  pace: 1,
  travel: 1,
  pts: 1,
  tip: 'Competition pace'
}, {
  name: 'Archmage',
  pace: .79,
  travel: .83,
  pts: 1.5,
  tip: 'Longer words and faster waves'
}];
const SKILLS = [{
  word: 'chain',
  title: 'Chain Lightning',
  color: '#81eaff',
  cd: 8,
  desc: 'Strike up to three foes, nearest first.'
}, {
  word: 'frost',
  title: 'Deep Freeze',
  color: '#a8beff',
  cd: 11,
  desc: 'Stop every enemy for 3 seconds.'
}, {
  word: 'gale',
  title: 'Wind Burst',
  color: '#6df4b6',
  cd: 13,
  desc: 'Push the entire horde away.'
}, {
  word: 'ward',
  title: 'Aegis',
  color: '#ffd574',
  cd: 8,
  charge: 10,
  desc: 'Reflect incoming enemies for 6 seconds.'
}, {
  word: 'nova',
  title: 'Shockwave',
  color: '#ffa381',
  cd: 8,
  charge: 10,
  desc: 'Hit every foe and repel survivors.'
}];
const TYPES = {
  basic: {
    name: 'Shade',
    sprite: 1,
    hp: 1,
    size: 110,
    time: 12.8,
    color: '#e285ff',
    value: 100
  },
  fast: {
    name: 'Firewing',
    sprite: 2,
    hp: 1,
    size: 121,
    time: 7.2,
    color: '#ff805c',
    value: 130
  },
  tank: {
    name: 'Golem',
    sprite: 3,
    hp: 2,
    size: 143,
    time: 17.5,
    color: '#72ceff',
    value: 250
  },
  splitter: {
    name: 'Soulflame',
    sprite: 4,
    hp: 1,
    size: 120,
    time: 13.8,
    color: '#bcff67',
    value: 155
  },
  shard: {
    name: 'Wisp',
    sprite: 4,
    hp: 1,
    size: 82,
    time: 10.5,
    color: '#c5ff70',
    value: 60
  },
  evolver: {
    name: 'Oracle',
    sprite: 5,
    hp: 1,
    size: 138,
    time: 10.4,
    color: '#ff7fdc',
    value: 205
  },
  // Tunnels unseen at more than twice walking speed, then bursts up halfway in.
  burrower: {
    name: 'Deepmaw',
    sprite: 3,
    hp: 1,
    size: 132,
    time: 11,
    color: '#e8a25c',
    value: 180,
    burrow: true
  },
  titan: {
    name: 'Crystal Titan',
    sprite: 3,
    hp: 4,
    size: 214,
    time: 22,
    color: '#76efff',
    value: 1200,
    guardian: true,
    chargeTime: 11
  },
  miniboss: {
    name: 'Ash Knight',
    sprite: 6,
    hp: 6,
    size: 230,
    time: 22,
    color: '#ff9957',
    value: 1700,
    guardian: true,
    chargeTime: 9
  },
  boss: {
    name: 'Eclipse King',
    sprite: 7,
    hp: 9,
    size: 253,
    time: 24,
    color: '#ffda76',
    value: 2300,
    guardian: true,
    chargeTime: 7.5
  }
};
const RELICS = [[{
  title: 'Stormglass',
  icon: 'chain',
  color: '#7deaff',
  desc: 'Every fourth word strikes a second foe.'
}, {
  title: 'Heartwood',
  icon: 'heart',
  color: '#83efae',
  desc: 'Gain 2 maximum health and restore all health.'
}, {
  title: 'Hourglass',
  icon: 'clock',
  color: '#ffe199',
  desc: 'Reduce all spell cooldowns by 30%.'
}], [{
  title: 'Sunbreaker',
  icon: 'bolt',
  color: '#ffbb72',
  desc: 'Golems fall to one word. Every third word on a guardian hits twice.'
}, {
  title: 'Moonstone',
  icon: 'frost',
  color: '#a4bbff',
  desc: 'Freeze lasts 5 seconds. Gain 3 health now.'
}, {
  title: 'Starfire',
  icon: 'nova',
  color: '#ff9bc7',
  desc: 'Earn twice the charge per kill for Ward and Nova.'
}]];

// Fixed ranked balance. Practice can change speed and word length.
const WAVES = [{
  guardian: 'titan',
  intro: 16,
  delay: 2.52,
  length: 5,
  guardLength: 8,
  types: ['basic', 'basic', 'fast', 'basic', 'tank', 'burrower', 'fast', 'basic']
}, {
  guardian: 'miniboss',
  intro: 14,
  delay: 2.29,
  length: 6,
  guardLength: 10,
  types: ['basic', 'fast', 'basic', 'tank', 'burrower', 'splitter', 'basic', 'fast', 'basic', 'tank']
}, {
  guardian: 'boss',
  intro: 12,
  delay: 2.07,
  length: 7,
  guardLength: 12,
  types: ['basic', 'fast', 'evolver', 'burrower', 'tank', 'basic', 'fast', 'splitter', 'evolver', 'burrower', 'tank', 'fast']
}];
export { STAGES, WAVES, TYPES, SKILLS, RELICS, MODES };
