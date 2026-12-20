import { HZ, LIMIT, ACCEPTED, makeRun, checkpoint, input, scoreLine } from '../engine/match.js';
const BURST = 20,
  SUSTAIN = 150,
  REACTION = 6;
export class Rejected extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function requireThat(condition, message, status = 400) {
  if (!condition) throw new Rejected(message, status);
}

// Only the server's challenge and events are accepted. There is no score field
// in the submission protocol. The event array is not kept after adjudication.
export function replay(challenge, events, elapsedMs) {
  requireThat(Array.isArray(events) && events.length <= 1250, 'Invalid action count.');
  let last = -1;
  for (let i = 0; i < events.length; i++) {
    const item = events[i];
    requireThat(Array.isArray(item) && item.length === 2, 'Invalid action.');
    const [when, key] = item;
    requireThat(Number.isSafeInteger(when) && when >= 0 && when >= last && when < LIMIT, 'Invalid action time.');
    requireThat(typeof key === 'string' && key.length === 1 && ACCEPTED.test(key), 'Invalid control.');
    // Human limits: 20 keys in any second (240 WPM burst), 150 in any ten (180 WPM sustained).
    requireThat(i < BURST || when - events[i - BURST][0] >= HZ, 'Input exceeded the ranked speed limit.');
    requireThat(i < SUSTAIN || when - events[i - SUSTAIN][0] >= 10 * HZ, 'Input exceeded the ranked speed limit.');
    requireThat(i < 5 || when !== events[i - 5][0], 'Too many simultaneous actions.');
    last = when;
  }
  // Tick on which each enemy's current word appeared. Arena-start words show during the intro.
  let tick = 0;
  const shown = new Map();
  const run = makeRun(challenge, (event, unit) => {
    if ((event === 'spawn' || event === 'break' || event === 'surface' || event === 'windup') && tick > 0) shown.set(unit, tick);
  });
  let index = 0,
    instant = 0;
  while (run.state === 'active' && tick < LIMIT) {
    while (index < events.length && events[index][0] === tick) {
      const before = run.lock;
      input(run, events[index++][1]);
      // Nobody can read a new word and pick its first letter within 100 ms. Allow rare accidents.
      if (!before && run.lock && tick - (shown.get(run.lock) ?? -Infinity) < REACTION) instant++;
    }
    run.update(1 / HZ);
    tick++;
  }
  requireThat(instant < 3, 'Input reacted faster than a human can read.');
  requireThat(index === events.length && run.state !== 'active', 'Input did not match this arena.');
  requireThat(elapsedMs + 600 >= tick * 1000 / HZ, 'The server timer has not finished yet.', 409);
  requireThat(elapsedMs < tick * 1000 / HZ + 18500, 'Ranked clock expired. Start a new run.', 409);
  return {
    overall: scoreLine(run, false),
    arena: scoreLine(run, true),
    outcome: run.state,
    carry: checkpoint(run)
  };
}
