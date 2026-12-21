import { Run, CAP } from './simulation.js';
import { rng } from './math.js';

// Scores and the event clock use the same fixed step on every device.
export const HZ = 60;
export const LIMIT = CAP * HZ;
export const PROTOCOL = 11;
export const ACCEPTED = /^[a-z1-5 <]$/;
export function makeRun(challenge, notify) {
  const {
    seed,
    level,
    carry,
    relic
  } = challenge;
  if (!level) return new Run(1, seed, notify);
  // Apply the player's selected relic to the previous, server-confirmed checkpoint.
  const run = new Run(1, seed, () => {}, level - 1, carry);
  run.state = 'clear';
  run.random = rng(seed);
  run.recent = [];
  run.notify = notify || (() => {});
  run.advance(relic);
  return run;
}
export function checkpoint(run) {
  const fields = Object.keys(run.checkpoint);
  const carry = Object.fromEntries(fields.map(key => [key, run[key]]));
  carry.relics = [...run.relics];
  return carry;
}
export function input(run, key) {
  if (run.state !== 'active') return;
  if (key === ' ') run.clear();else if (key === '<') run.back();else if (/^[1-5]$/.test(key)) run.cast(Number(key) - 1);else run.letter(key);
}
export function scoreLine(run, stage) {
  const stat = run.stats(stage);
  const letters = stage ? run.credited : run.totalLetters;
  return {
    score: stat.score,
    level: run.level + 1,
    kills: stat.kills,
    accuracy: stat.accuracy || 0,
    wpm: Math.round(letters * 12 / Math.max(1, stat.time)),
    cleared: run.state === 'lost' ? 0 : 1
  };
}
