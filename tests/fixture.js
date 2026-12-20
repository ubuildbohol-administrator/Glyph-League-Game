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
  // Like a person, only type words that have been on screen for a quarter second.
  let tick = 0;
  const shown = new Map();
  const run = makeRun(challenge, (e, u) => ['spawn', 'break', 'surface', 'windup'].includes(e) && shown.set(u, tick));
  const events = [];
  for (; tick < LIMIT && run.state === 'active'; tick++) {
    if (tick % interval === 0) {
      const unit = run.lock || run.nearest().find(u => run.visible(u) && tick - (shown.get(u) ?? 0) >= HZ / 4);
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
