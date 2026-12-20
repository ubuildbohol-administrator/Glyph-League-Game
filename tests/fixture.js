// Deterministic game input for tests. The HTTP client never supplies a score.
import { HZ, LIMIT, input, makeRun } from '../engine/match.js';
export const start = Date.UTC(2026, 4, 2, 10);
export const one = {
  id: 'test-id-1',
  email: 'first@example.test'
};
export const two = {
  id: 'test-id-2',
  email: 'second@example.test'
};
export function play(challenge, interval = 7) {
  const run = makeRun(challenge);
  const events = [];
  let tick = 0;
  for (; tick < LIMIT && run.state === 'active'; tick++) {
    if (tick % interval === 0) {
      // Like a person, only pick words that have been on screen for a quarter second.
      const unit = run.lock || run.nearest().find(u => u.age >= .25);
      if (unit) {
        const letter = unit.word[run.input.length];
        events.push([tick, letter]);
        input(run, letter);
      }
    }
    run.update(1 / HZ);
  }
  return {
    run,
    events,
    duration: Math.round(tick / HZ * 1000) + 2400
  };
}
