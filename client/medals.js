// Medals earned in a run, for the share card. Tiers: 1 bronze, 2 silver, 3 gold.
import { STAGES } from '../engine/catalog.js';

export const TIERS = ['', '#d08f55', '#dfe7f0', '#ffd36b'];

const MEDALS = [
  { name: 'Quicksilver', icon: 'bolt', of: s => s.wpm, at: [45, 65, 90], title: 'Lightning Scribe', line: s => 'You typed ' + s.wpm + ' words per minute this run!' },
  { name: 'Guardian Slayer', icon: 'crown', of: s => s.bosses, at: [1, 3, 6], title: 'Bane of Guardians', line: s => 'You felled ' + s.bosses + (s.bosses === 1 ? ' guardian!' : ' guardians!') },
  { name: 'True Aim', icon: 'tick', of: s => s.accuracy, at: [90, 95, 99], title: 'Flawless Hand', line: s => s.accuracy + '% of your keystrokes struck true!' },
  { name: 'Chainweaver', icon: 'chain', of: s => s.chain, at: [10, 20, 35], title: 'Unbroken Chain', line: s => 'A ' + s.chain + '-word streak without a single miss!' },
  { name: 'Horde Breaker', icon: 'nova', of: s => s.kills, at: [15, 35, 60], title: 'Horde Breaker', line: s => 'You banished ' + s.kills + ' monsters!' },
  { name: 'Spellweaver', icon: 'frost', of: s => s.spells, at: [3, 8, 15], title: 'Archmage', line: s => 'You unleashed ' + s.spells + ' spells!' },
  { name: 'Delver', icon: 'gem', of: s => s.reached, at: [3, 6, 9], title: 'Abyss Walker', line: s => 'You fought your way to Level ' + STAGES[s.reached - 1].numeral + '!' },
  { name: 'Untouched', icon: 'ward', of: s => s.untouched, at: [1, 1, 1], title: 'Untouchable', line: () => 'Not a single blow landed on you!' }
];

export function runStats(run) {
  const s = run.stats();
  return {
    wpm: s.wpm,
    accuracy: s.accuracy ?? 0,
    kills: s.kills,
    chain: run.bestChain,
    spells: Math.max(0, run.words - run.attacks),
    // Every cleared arena needed its guardian felled.
    bosses: run.level + (run.fallen ? 1 : 0),
    reached: run.level + 1,
    untouched: run.state !== 'lost' && run.hp >= run.maxHP && s.kills > 0 ? 1 : 0
  };
}

// Earned medals, best first; the first one is the card's headline.
export function medals(run) {
  const s = runStats(run);
  const earned = MEDALS.map((m, order) => {
    const value = m.of(s), tier = m.at.filter(t => value >= t).length;
    return { ...m, tier, order, score: tier + Math.min(.99, value / m.at[2] / 4), line: m.line(s) };
  }).filter(m => m.tier > 0);
  earned.sort((a, b) => b.score - a.score || a.order - b.order);
  return { stats: s, earned, headline: earned[0] || { title: 'Brave Apprentice', line: 'Every archmage began with a single word.', icon: 'book', tier: 1 } };
}
