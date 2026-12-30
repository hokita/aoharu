import { describe, expect, it } from 'vitest';

import {
  BOARD_WIDTH,
  createTrack,
  recordTrack,
  TRACK_SECONDS,
  TRACK_SPACING,
  trackStrip,
} from '../track.ts';

const at = (z: number, grounded = true, edge = 0, segment = 0) => ({
  position: { x: 0, y: 0, z },
  heading: 0,
  edge,
  grounded,
  segment,
});

describe('recordTrack', () => {
  it('drops a sample each time the board has moved one spacing', () => {
    const track = createTrack();
    for (let z = 0; z <= 1.0001; z += 0.05) recordTrack(track, at(z), z);
    expect(track.samples).toHaveLength(Math.round(1 / TRACK_SPACING) + 1);
  });

  it('forgets samples older than the track lasts', () => {
    const track = createTrack();
    recordTrack(track, at(0), 0);
    recordTrack(track, at(1), TRACK_SECONDS + 1);
    expect(track.samples).toHaveLength(1);
  });
});

describe('trackStrip', () => {
  it('lays a board-wide strip across the direction of travel', () => {
    const track = createTrack();
    recordTrack(track, at(0), 0);
    recordTrack(track, at(1), 0.1);
    const strip = trackStrip(track, 0.1);
    const left = strip.positions.slice(0, 3);
    const right = strip.positions.slice(3, 6);
    expect(Math.abs((left[0] ?? 0) - (right[0] ?? 0))).toBeCloseTo(BOARD_WIDTH, 5);
    expect(left[2]).toBe(right[2]);
  });

  it('narrows the strip when the board rides on its edge', () => {
    const track = createTrack();
    recordTrack(track, at(0, true, 1), 0);
    const strip = trackStrip(track, 0);
    expect(Math.abs((strip.positions[0] ?? 0) - (strip.positions[3] ?? 0))).toBeLessThan(
      BOARD_WIDTH,
    );
  });

  it('fades the oldest part of the track and leaves a gap where she was in the air', () => {
    const track = createTrack();
    recordTrack(track, at(0), 0);
    recordTrack(track, at(1, false), 1);
    recordTrack(track, at(2), 2);
    const strip = trackStrip(track, 2);
    expect(strip.alphas[0]).toBeLessThan(strip.alphas[4] ?? 0);
    expect(strip.alphas[2]).toBe(0);
  });

  it('leaves no strip between where she fell and where she was put back', () => {
    const track = createTrack();
    recordTrack(track, at(0), 0);
    recordTrack(track, at(1), 0.1);
    recordTrack(track, at(30, true, 0, 1), 0.2);
    recordTrack(track, at(31, true, 0, 1), 0.3);
    const strip = trackStrip(track, 0.3);
    expect(Array.from(strip.alphas.slice(2, 6))).toEqual([0, 0, 0, 0]);
    expect(strip.alphas[0]).toBeGreaterThan(0);
    expect(strip.alphas[6]).toBeGreaterThan(0);
  });
});
