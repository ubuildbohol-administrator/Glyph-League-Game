// Ten arenas on three terrains (theme 0 moon, 1 ember, 2 astral). Stage X is built to outpace any human.
const STAGES = [
  ['Moonlit Shrine', 'I', 0, '#79f5ec', 'Banish the Crystal Titan before the bell.'],
  ['Ember Citadel', 'II', 1, '#ffad5c', 'Interrupt the Ash Knight before he unleashes his flames.'],
  ['Astral Eclipse', 'III', 2, '#cca8ff', 'Break the Eclipse King’s curse by dodging its attacks.'],
  ['Drowned Sanctum', 'IV', 0, '#5fb8ff', 'The Abyssal Titan rises from black water.'],
  ['Ashen Foundry', 'V', 1, '#ff6a3d', 'The Cinder Warlord forges a burning horde.'],
  ['Void Observatory', 'VI', 2, '#9d7bff', 'The Starless King swallows the light.'],
  ['Bone Cathedral', 'VII', 0, '#d9e6ff', 'The Ossuary Colossus wakes the dead.'],
  ['Infernal Throne', 'VIII', 1, '#ff3b3b', 'The Hellforged Knight never stops charging.'],
  ['Shattered Heavens', 'IX', 2, '#ff8af2', 'The Fallen Seraph tears the sky apart.'],
  ['The Endless Night', 'X', 2, '#ff2d55', 'The Devourer. Nobody has seen the dawn.']
].map(([name, numeral, theme, tint, line]) => ({ name, numeral, theme, key: ['moon', 'ember', 'astral'][theme], tint, line }));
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
  cd: 14,
  desc: 'Strike up to three foes, nearest first.'
}, {
  word: 'frost',
  title: 'Frostbite',
  color: '#a8beff',
  cd: 20,
  desc: 'Stop every enemy for 3 seconds.'
}, {
  word: 'gale',
  title: 'Wind Burst',
  color: '#6df4b6',
  cd: 18,
  desc: 'Push the entire horde away.'
}, {
  word: 'ward',
  title: 'Aegis',
  color: '#ffd574',
  cd: 24,
  charge: 10,
  desc: 'Reflect incoming enemies for 6 seconds.'
}, {
  word: 'nova',
  title: 'Nova · Worldfall',
  color: '#ffa381',
  cd: 24,
  charge: 10,
  desc: 'Destroy every living foe, including bosses and buried enemies.'
}];
const TYPES = {
  basic: {
    damage: .25,
    name: 'Shade',
    sprite: 1,
    hp: 1,
    size: 110,
    time: 12.8,
    color: '#e285ff',
    value: 100
  },
  fast: {
    damage: .5,
    name: 'Firewing',
    sprite: 2,
    hp: 1,
    size: 121,
    time: 7.2,
    color: '#ff805c',
    value: 130
  },
  tank: {
    damage: 1,
    name: 'Golem',
    sprite: 3,
    hp: 2,
    size: 143,
    time: 17.5,
    color: '#72ceff',
    value: 250
  },
  splitter: {
    damage: .5,
    name: 'Soulflame',
    sprite: 4,
    hp: 1,
    size: 120,
    time: 13.8,
    color: '#bcff67',
    value: 155
  },
  shard: {
    damage: .25,
    name: 'Wisp',
    sprite: 4,
    hp: 1,
    size: 82,
    time: 10.5,
    color: '#c5ff70',
    value: 60
  },
  evolver: {
    damage: .75,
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
    damage: 1.5,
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
    damage: 2,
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
    damage: 2.5,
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
    damage: 3,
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
}], [{
  title: 'Mending',
  icon: 'heart',
  color: '#83efae',
  desc: 'Restore 4 health.'
}, {
  title: 'Bulwark',
  icon: 'ward',
  color: '#ffd574',
  desc: 'Gain 2 maximum health.'
}, {
  title: 'Overcharge',
  icon: 'gem',
  color: '#ffb244',
  desc: 'Start the next arena fully charged.'
}]];
// Relic offer after clearing a stage. From stage III on, the stackable boons repeat.
const relicsFor = level => RELICS[Math.min(level, 2)];

// Fixed ranked balance. Practice can change speed and word length.
// speed scales walking pace, lunge is how hard minions surge forward, charge is the guardian's ring in seconds.
const wave = (guardian, title, intro, delay, length, guardLength, guardHP, charge, speed, lunge, types) => ({ guardian, title, intro, delay, length, guardLength, guardHP, charge, speed, lunge, types });
const WAVES = [
  wave('titan', 'Crystal Titan', 16, 2.3, 5, 8, 4, 11, 1, 0, ['basic', 'basic', 'fast', 'basic', 'tank', 'burrower', 'fast', 'basic']),
  wave('miniboss', 'Ash Knight', 14, 2.05, 6, 10, 6, 9, 1.06, 0, ['basic', 'fast', 'basic', 'tank', 'burrower', 'splitter', 'basic', 'fast', 'basic', 'tank']),
  wave('boss', 'Eclipse King', 12, 1.85, 7, 12, 9, 7.5, 1.12, .3, ['basic', 'fast', 'evolver', 'burrower', 'tank', 'basic', 'fast', 'splitter', 'evolver', 'burrower', 'tank', 'fast']),
  wave('titan', 'Abyssal Titan', 12, 1.65, 7, 12, 10, 7, 1.2, .5, ['fast', 'burrower', 'tank', 'basic', 'fast', 'splitter', 'burrower', 'evolver', 'tank', 'fast']),
  wave('miniboss', 'Cinder Warlord', 11, 1.48, 8, 13, 12, 6.5, 1.3, .7, ['fast', 'fast', 'tank', 'burrower', 'splitter', 'evolver', 'basic', 'tank', 'fast', 'burrower']),
  wave('boss', 'Starless King', 10, 1.32, 8, 13, 13, 6, 1.4, .9, ['evolver', 'fast', 'burrower', 'tank', 'fast', 'splitter', 'evolver', 'tank', 'burrower', 'fast']),
  wave('titan', 'Ossuary Colossus', 10, 1.18, 9, 14, 15, 5.5, 1.5, 1.1, ['tank', 'fast', 'burrower', 'evolver', 'tank', 'splitter', 'fast', 'burrower', 'tank', 'fast']),
  wave('miniboss', 'Hellforged Knight', 9, 1.05, 9, 14, 16, 5, 1.62, 1.3, ['fast', 'tank', 'burrower', 'fast', 'evolver', 'tank', 'splitter', 'burrower', 'fast', 'tank']),
  wave('boss', 'Fallen Seraph', 8, .92, 10, 15, 18, 4.5, 1.75, 1.5, ['fast', 'evolver', 'tank', 'burrower', 'fast', 'tank', 'evolver', 'burrower', 'splitter', 'fast']),
  wave('boss', 'The Devourer', 8, .78, 11, 15, 22, 4, 1.9, 1.8, ['tank', 'fast', 'burrower', 'evolver', 'tank', 'fast', 'burrower', 'tank', 'evolver', 'fast'])
];
// Every third arena is a boss fight against a demon colossus that attacks the mage directly.
// guardHP is how many dodges fell it; pace scales how long each attack takes to land.
// Felling the colossus ends the stage at once, so it carries far more words than a walking guardian.
for (const [i, guardHP, pace] of [[2, 8, .7], [5, 10, .47], [8, 12, .44]]) Object.assign(WAVES[i], { intro: 1.2, guardHP, colossus: { pace } });
// The colossus's attacks: seconds to land at pace 1, word length against the stage's guardian words, base damage.
export const ATTACKS = [
  // Ranged: the shots are cast for the first 40% of the time, then fly at the mage until they land.
  { kind: 'volley', name: 'Hellfire Volley', time: 3, len: -5, hurt: 1 },
  { kind: 'tide', name: 'Inferno Tide', time: 3.6, len: -3, hurt: 1.5 },
  { kind: 'meteor', name: 'Meteor Rain', time: 4.2, len: -1, hurt: 2.25 }
];
export { STAGES, WAVES, TYPES, SKILLS, RELICS, MODES, relicsFor };
