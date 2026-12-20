// C, F, G, W and N are reserved for spells. Unique initials avoid ambiguous locks.
const BASE = `
air ash ant ale ark axe arm art arc aim ape apt add ask all any age
bat bow bay bee bus bid bed bit bug buy bar bet bag big box bad boy
day dew dim dog den dye doe dot dug dip due dry dig dam die din duo
eye egg era elf end eat ear eel elm ebb eve
ice ink ivy ion ill inn imp its
jet joy jaw jam jar jig job jug jog
key kit kin kid keg koi
low log leg law lag led lid lip let lit lay lap lot lie
mud mix map mat mob mug mid men mad met max man may mop mist
oak old owl ore orb odd oil one our owe own out
pie pen pit pad put paw pet pot pin pop pan pig pat pod pea
rat red ray run rye row rib raw rob rim ram rod rag rot rid rug
sky sun sea spy shy sum sip six sit set saw sad say sap sand sob sin
tea tip tin toe top tie tap toy try two tan tag ten tug
use urn up us
van vet via vow vex
yak yam yes yet you yaw
zip zen zoo zap
aura arch aqua apex army atom away amid axis area acid ally able alarm arrow angle amber armor azure angel alive altar alien adore arise adept
bane bolt beam blue bone bird burn bark book bear bell bray beet boat blow bite balm base boom bead belt boot band back ball bank blade bloom blaze brave beast beach break black basil burst brook birch blood blind bound broom braid blank blast
dawn dusk doom dove dust dark dive door dart deal dock dragon deep drop dear deer drum date down dice draw duck dual dream drift demon delta dodge drake decay dance daisy depth death drown
echo east envy edge ease epic each even ever else eden echo eagle earth elude enemy ember empty elder exile elite event evade early
iris idle iron isle item into idol idea inch icon ivory image input inner index
jade jump jolt join joke jazz jury jinx just jewel joint juice judge
king keep kick kind knot kite knee keen knife kneel knock known
leaf lost link lens lone loom lava loud lift last lion line lure lake lamp love luck late land leap list lock light lunar lotus laser layer laugh lodge learn
moon moss mage mint mind more mask mark move mole mind maze myth mace mane mild melt meal milk main mine mode many metal magic maple music minor mimic march mount motor mouse mirth
opal omen oath open only over okay obey once oven ocean orbit olive order oxide outer
palm peak pond pale pier pure path park pace play pool pick pine peak pest port past pile ping plume prism piano point power pulse plant party pixel place patch paper peace
quiz quit queen quick quiet quest quill quake quartz
rune rain rose reef rock ruin ring roof dusk root rage rush road road read rest rich ride rope roll raid roam roar rank room river raven ridge royal rogue realm relic reach range round rider right risen reset raise relay
star soul song sage seal silk slow snow soot soil seed soar step snap sail spin sunken sand salt sign safe ship shot skin stop stay save sort sure side swim slip smoke solar sword spirit storm spear shine steel shade spray sound spark stone score spell sleep scout snake shape shell slice skill siege skull shock speed
tide tear time turn tree twin tail tell tone tune tomb trap torn type team tile task tower thorn trail tiger titan torch trade trick train trust tribe tooth track
unit undo upon used urge user ultra under unity until upper union
veil vine void vast view vein vary vice vote vale very vapor venom vivid voice vault value
year yoga yell young youth yield
zone zero zoom zeal
aflame arcane autumn awaken amulet anchor archer ancient abyss astral aurora artisan avenue arctic
breath blight broken beacon bright balance bridge blossom breeze bandit bronze blade border bubble
dagger defend danger desert divide double divine dragon damage diamond
eclipse escape emerge estate energy eternal essence engine enigma enchant
ignite island insect inferno inside impact imagine instant illusion
jungle jester journey knight kingdom keeper kindle
legend lightning little lantern leader liquid listen
marble mirror memory midnight master mystic meteor melody monster mantle
oracle origin ornate ocean omen orange
palace phantom planet shadow player potion plasma prayer portal prince powder poison phoenix
ranger rescue reason ripple rhythm ritual radiant radiant rocket
silver signal secret strike sacred symbol scream spring stream silent spirit shield summit sunrise shadow storm shining serpent shelter
temple thunder target twilight talon travel trance tunnel trophy
unique unlock united upper universe
velvet vision violet valley victory vortex vessel
yellow wonder zephyr
`.trim().split(/\s+/).filter((w, i, a) => a.indexOf(w) === i && !/^[cfgwn]/.test(w) && w.length >= 3);

// Curated boss vocabulary. The selector keeps every initial distinct across
// living targets and the five spell commands, even in a packed final wave.
const ADVANCED = `
absorb abyssal abstract acrobat alchemy alliance ancient anchor anxiety aperture apothecary apprentice archer archive armory arrowhead artifact asteroid assault astral atlas autumn avalanche azure
balance banish barrier battle beacon beast bitter blacksmith blade blizzard bloodstone blossom blueprint boulder boundary bravery breach breeze brilliance broken bronze brother burning butterfly
dagger danger darkness daylight deadly deathless defense deliver descent desert design destiny diamond disaster distance divine dragon dungeon durability dusk
earthquake echoing eclipse elder element emerald empire enchantment endless energy engine escape eternal evening evolution exile expert explosion explosive
harmony harvest hazard helmet heroic history hollow horizon hunter hurricane hydration
iceberg illusion immense immortal imperial impulse inferno infinite insight inspire island ivory
jasmine javelin journey justice jungle junction jeopardy jubilee
keeper kingdom knight knowledge lantern legacy legend library lightning luminous labyrinth landscape lavender leather leviathan loyalty
machine magic magnetic marble master memory meteor midnight mirror monster mountain mystery mythical moment motion mutiny
obsidian ocean oracle origin outpost overdrive oxygen
palace paradox pattern phantom phoenix poison portal potion power pressure prism prophet puzzle
quartz quest quicksilver quiet quiver
radiant rainbow rapid reality realm rebellion reflect relic rescue resistance revenge revival rhythm ritual river rogue royal
sacred savage scarlet shadow shelter shield silver silence skill soldier sorcery spirit storm strike sunlight sword symbol
target temple terror thunder titan torch tower tracker treasure twilight
ultimate unique unlock universe unusual urgency
valley vanish vapor vault venom victory village violet vision vortex voyage
yellow yearning youthful zenith zephyr zodiac
abruptly absolute accuracy acoustic activate airborne alchemist allegory alphabet altitude ambition amethyst architect archive artisan assassin atmosphere
backlash backbone balefire bandit battalion battlefield belladonna betrayal bewildered blackthorn bloodline breathtaking brilliance brimstone
dazzling deception decisive defense daylight delicate delirium demonic descendant desperate destruction determined dimension discovery dispatch distortion dominion dragonfire dreadnought
earthbound electric elemental elevation elusive enchanted encounter endurance engulfing enigma entropy eruption eternity evidence exception executioner existence expansion expedition experience
hallucination hammerfall haunting heartbeat hemisphere heritage hierarchy historian horizon hospital hurricane
identity ignition illuminate illusionist imaginary imitation immortal impossible inception incision instinct intensity invention invincible ironclad judgement judgment junction keystone
language learning legendary leviathan liberation lightning lightkeeper limelight limitless lodestone longitude luminescent
machinery magnificent malicious manuscript material meditation mercenary messenger metamorphosis midnight miniature miracle misfortune mysterious mythology
oblivion observation obstacle octagon opponent ordinary original outnumbered overgrowth
parallel parasite patience perimeter phenomenon philosophy physician precision prophecy protection punishment quarantine
radiation reaction rebellion recovery reflection relentless resonance revelation revolution ritualistic
sacrifice sanctuary sapphire sentinel shadowfall shapeshifter silhouette skeleton slaughter sorcerer sovereign spectrum spellbound spiritual starlight steadfast strength submarine survivor
technique tempest territory threshold timekeeper tournament tradition transformation twilight
underground universal unstoppable unyielding vengeance victorious wilderness
abomination acceleration accomplishment adaptability admiration adversarial aerodynamic afterimage agriculture annihilate anticipation architecture astronomer atmospheric authenticity autobiography avalanche
battleground belligerent bewilderment bibliography bioluminescence blacksmithing bloodthirsty
declaration decryption dedication deforestation deliberation demonstration determination devastation dimensionless disadvantage disappearance disbelief disillusioned disintegration disorientation
effectiveness electrifying encyclopedia endothermic enlightenment equilibrium establishment exaggeration extraordinary extraterrestrial
hallucination headquarters hemispherical heterogeneous hierarchical hospitality humanitarian hyperactive
illumination imagination immediately immovable incomparable independence indestructible inevitability infiltration information inspiration intelligence interstellar intimidation introduction irresistible
kaleidoscope kindergarten labyrinthine lightningrod luminescence
magnificence manipulation mathematical mechanical metamorphosis misdirection misunderstanding multiplication
observatory opportunity orchestration organization overwhelming
perception perseverance personality perspective petrification pharmaceutical philosophical photosynthesis polymorphism pronunciation psychological purification
quintessence reconstruction regeneration reinforcement resurrection revolutionary
sanctification simultaneous sophistication specialization supernatural sustainability synchronization
teleportation thunderstorm tranquility translucent transmission transportation triangular
unbreakable unbelievable unforgettable unpredictable uninterrupted untouchable
vulnerability ventilation visualization
xylophone yesterday zoological
`;
export const LEXICON = [...new Set([...BASE, ...ADVANCED.trim().split(/\s+/)])].filter(w => /^[a-z]{3,16}$/.test(w) && !'cfgwn'.includes(w[0]));
const lengths = Array.from({
  length: 17
}, (_, n) => LEXICON.filter(w => w.length === n));
export function chooseWord(random, length, living, recent) {
  const busy = new Set(living.filter(u => u.live).map(u => u.word[0]));
  for (let distance = 0; distance <= 16; distance++) {
    let pool = distance ? [...(lengths[length + distance] || []), ...(lengths[length - distance] || [])] : lengths[length];
    pool = pool.filter(w => !busy.has(w[0]) && (distance >= 2 || !recent.includes(w)));
    if (!pool.length) continue;
    const word = pool[Math.floor(random() * pool.length)];
    recent.push(word);
    if (recent.length > 42) recent.shift();
    return word;
  }
  throw new Error('Enemy cap exceeds initial-letter pool');
}
