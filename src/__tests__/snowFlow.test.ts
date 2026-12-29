import { describe, expect, it } from 'vitest';

import { flow, initialFlow, type SnowFlow, steerFrom } from '../core/snow/flow';
import { initialRide } from '../core/snow/ride';

const FRAME_MS = 1000 / 60;
const title = (best: number | null = null): SnowFlow => flow(initialFlow(best), { type: 'loaded' });
const riding = (best: number | null = null): SnowFlow =>
  flow(title(best), { type: 'start', seed: 5 });
const crashed = (state: SnowFlow, z: number): SnowFlow => ({
  ...state,
  ride: { ...state.ride, z, x: 6.5 },
});

describe('flow while loading', () => {
  it('starts loading with the stored best', () => {
    expect(initialFlow(1580)).toMatchObject({ phase: 'loading', best: 1580 });
  });

  it('shows the title once the slope has loaded', () => {
    expect(title().phase).toBe('title');
  });

  it('fails when the slope chunk does not load', () => {
    expect(flow(initialFlow(null), { type: 'loadFailed' }).phase).toBe('failed');
  });

  it('says the device cannot play when WebGL is missing', () => {
    expect(flow(initialFlow(null), { type: 'unsupported' }).phase).toBe('unsupported');
  });
});

describe('flow from the title', () => {
  it('starts a fresh run on the seeded course', () => {
    expect(riding()).toMatchObject({ phase: 'riding', ride: initialRide(5) });
  });

  it('ignores a second start while riding', () => {
    const state = riding();
    expect(flow(state, { type: 'start', seed: 9 })).toBe(state);
  });

  it('ignores ticks before the run starts', () => {
    const state = title();
    expect(flow(state, { type: 'tick', steer: 1, dtMs: FRAME_MS })).toBe(state);
  });
});

describe('flow while riding', () => {
  it('moves the rider on each tick', () => {
    const next = flow(riding(), { type: 'tick', steer: 1, dtMs: FRAME_MS });
    expect(next.ride.z).toBeGreaterThan(0);
    expect(next.ride.vx).toBeGreaterThan(0);
  });

  it('pauses when the page is hidden and resumes on request', () => {
    const paused = flow(riding(), { type: 'hidden' });
    expect(paused.phase).toBe('paused');
    expect(flow(paused, { type: 'tick', steer: 1, dtMs: FRAME_MS })).toBe(paused);
    expect(flow(paused, { type: 'resume' }).phase).toBe('riding');
  });

  it('pauses in mid-air and resumes the same jump', () => {
    const airborne = {
      ...riding().ride,
      t: 10,
      z: 190,
      y: 1.4,
      air: { vy: 2.5, spin: 1, armed: true, launched: true },
    };
    const paused = flow({ ...riding(), ride: airborne }, { type: 'hidden' });
    expect(flow(paused, { type: 'tick', steer: 0, dtMs: 5000 }).ride).toEqual(airborne);
    const resumed = flow(paused, { type: 'resume' });
    expect(resumed.ride).toEqual(airborne);
    const next = flow(resumed, { type: 'tick', steer: 0, dtMs: FRAME_MS }).ride;
    expect(next.air?.vy).toBeLessThan(2.5);
    expect(next.y).toBeGreaterThan(1.4);
  });

  it('ignores hidden outside a run', () => {
    const state = title();
    expect(flow(state, { type: 'hidden' })).toBe(state);
  });

  it('ends in the result with the score after a crash', () => {
    const result = flow(crashed(riding(1580), 1240.6), { type: 'tick', steer: 0, dtMs: FRAME_MS });
    expect(result).toMatchObject({ phase: 'result', score: 1240, best: 1580, newBest: false });
  });

  it('records a new best', () => {
    const result = flow(crashed(riding(900), 1240.6), { type: 'tick', steer: 0, dtMs: FRAME_MS });
    expect(result).toMatchObject({ score: 1240, best: 1240, newBest: true });
  });

  it('counts the first finished run as a new best', () => {
    const result = flow(crashed(riding(null), 40), { type: 'tick', steer: 0, dtMs: FRAME_MS });
    expect(result).toMatchObject({ score: 40, best: 40, newBest: true });
  });
});

describe('flow after the run', () => {
  it('starts again from the result', () => {
    const result = flow(crashed(riding(), 300), { type: 'tick', steer: 0, dtMs: FRAME_MS });
    expect(flow(result, { type: 'start', seed: 8 })).toMatchObject({
      phase: 'riding',
      ride: initialRide(8),
      best: 300,
    });
  });

  it('fails from any phase when the WebGL context is lost', () => {
    for (const state of [title(), riding(), flow(riding(), { type: 'hidden' })]) {
      expect(flow(state, { type: 'lost' }).phase).toBe('failed');
    }
  });
});

describe('steerFrom', () => {
  const none = { left: false, right: false };

  it('steers left for a touch on the left half and right for the right half', () => {
    expect(steerFrom([{ x: 100 }], none)).toBe(-1);
    expect(steerFrom([{ x: 300 }], none)).toBe(1);
  });

  it('goes straight with both halves or none held', () => {
    expect(steerFrom([{ x: 100 }, { x: 300 }], none)).toBe(0);
    expect(steerFrom([], none)).toBe(0);
  });

  it('steers with the arrow keys and cancels against an opposite touch', () => {
    expect(steerFrom([], { left: true, right: false })).toBe(-1);
    expect(steerFrom([], { left: false, right: true })).toBe(1);
    expect(steerFrom([{ x: 300 }], { left: true, right: false })).toBe(0);
  });
});
