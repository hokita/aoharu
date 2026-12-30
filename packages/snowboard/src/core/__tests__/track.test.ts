import { describe, expect, it } from 'vitest';

import { groundHeight } from '../course.ts';

import {
  BOARD_WIDTH,
  createTrack as createSizedTrack,
  recordTrack,
  TRACK_POINTS,
  TRACK_SPACING,
  trackStrip,
} from '../track.ts';

const SECONDS = 8;
const createTrack = () => createSizedTrack(1024);

const at = (z: number, grounded = true, edge = 0, segment = 0, skid = false) => ({
  position: { x: 0, y: 0, z },
  heading: 0,
  edge,
  grounded,
  segment,
  skid,
});

function oneSample(input: ReturnType<typeof at>) {
  const track = createTrack();
  recordTrack(track, input, 0, SECONDS);
  const strip = trackStrip(track, 0, SECONDS);
  const vertex = (v: number) => ({
    x: strip.positions[v * 3] ?? 0,
    y: strip.positions[v * 3 + 1] ?? 0,
    alpha: strip.alphas[v] ?? 0,
    shade: strip.shades[v] ?? 0,
  });
  const [left, groove, right] = [0, 1, 2].map(vertex);
  const gap = (end: typeof left) => Math.abs((end?.x ?? 0) - (groove?.x ?? 0));
  const lipOnLeft = gap(left) < gap(right);
  const [inner, lip] = lipOnLeft ? [right, left] : [left, right];
  return { inner, groove, lip, width: Math.abs((inner?.x ?? 0) - (lip?.x ?? 0)) };
}

describe('recordTrack', () => {
  it('drops a sample each time the board has moved one spacing', () => {
    const track = createTrack();
    for (let z = 0; z <= 1.0001; z += 0.05) recordTrack(track, at(z), z, SECONDS);
    expect(track.samples).toHaveLength(Math.round(1 / TRACK_SPACING) + 1);
  });

  it('forgets samples older than the track lasts on this tier', () => {
    for (const seconds of [4, 8]) {
      const track = createTrack();
      recordTrack(track, at(0), 0, seconds);
      recordTrack(track, at(1), seconds - 0.5, seconds);
      expect(track.samples).toHaveLength(2);
      recordTrack(track, at(2), seconds + 1, seconds);
      expect(track.samples).toHaveLength(2);
    }
  });
});

describe('trackStrip', () => {
  it('lays a board-wide groove across the direction of travel, three points across', () => {
    const { inner, groove, lip, width } = oneSample(at(0));
    expect(width).toBeCloseTo(BOARD_WIDTH, 5);
    expect(Math.abs((groove?.x ?? 0) - (inner?.x ?? 0))).toBeGreaterThan(width / 2);
    expect(lip?.shade).toBe(0);
  });

  it('lies on the snow even when she counts as grounded a little above it', () => {
    const z = 40;
    const { inner } = oneSample({ ...at(z), position: { x: 1, y: groundHeight(1, z) + 0.12, z } });
    expect(inner?.y).toBeCloseTo(groundHeight(1, z), 1);
  });

  it('cuts a narrower, darker groove with a lit lip on the outside of the turn when on edge', () => {
    const flat = oneSample(at(0));
    for (const edge of [1, -1]) {
      const carve = oneSample(at(0, true, edge));
      expect(carve.width).toBeLessThan(flat.width);
      expect(carve.groove?.alpha).toBeGreaterThan(flat.groove?.alpha ?? 0);
      expect(carve.lip?.shade).toBe(1);
      expect(carve.inner?.shade).toBe(0);
      const outsideOfTurn = Math.sign(edge);
      expect(Math.sign((carve.lip?.x ?? 0) - (carve.inner?.x ?? 0))).toBe(outsideOfTurn);
    }
  });

  it('leaves a wide, faint smear with no lip while skidding', () => {
    const flat = oneSample(at(0));
    const skid = oneSample(at(0, true, 1, 0, true));
    expect(skid.width).toBeGreaterThan(flat.width);
    expect(skid.groove?.alpha).toBeLessThan(flat.groove?.alpha ?? 0);
    expect(skid.lip?.shade).toBe(0);
  });

  it('faces every triangle up out of the snow, whichever way she carves', () => {
    for (const heading of [0, 0.7, -2]) {
      for (const edge of [-1, 0, 1]) {
        const track = createTrack();
        for (let i = 0; i < 4; i++) {
          const z = i * Math.cos(heading);
          const x = i * Math.sin(heading);
          recordTrack(
            track,
            { ...at(z, true, edge), position: { x, y: 0, z }, heading },
            i,
            SECONDS,
          );
        }
        const strip = trackStrip(track, 4, SECONDS);
        const indices = strip.indices;
        expect(indices.length).toBe(3 * 4 * 3);
        const p = (v: number) => [0, 1, 2].map((k) => strip.positions[v * 3 + k] ?? 0);
        for (let t = 0; t < indices.length; t += 3) {
          const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]].map((v) => p(v ?? 0));
          const u = [0, 1, 2].map((k) => (b?.[k] ?? 0) - (a?.[k] ?? 0));
          const w = [0, 1, 2].map((k) => (c?.[k] ?? 0) - (a?.[k] ?? 0));
          const up = (u[2] ?? 0) * (w[0] ?? 0) - (u[0] ?? 0) * (w[2] ?? 0);
          expect(up).toBeGreaterThan(0);
        }
      }
    }
  });

  it('fades the oldest part of the track', () => {
    const track = createTrack();
    recordTrack(track, at(0), 0, SECONDS);
    recordTrack(track, at(1), 1, SECONDS);
    const strip = trackStrip(track, 1, SECONDS);
    expect(strip.alphas[0]).toBeLessThan(strip.alphas[3] ?? 0);
  });

  it('joins only grounded samples, so there is no strip up into a jump', () => {
    const track = createTrack();
    recordTrack(track, at(0), 0, SECONDS);
    recordTrack(track, at(1), 0.1, SECONDS);
    recordTrack(track, at(2, false), 0.2, SECONDS);
    recordTrack(track, at(3), 0.3, SECONDS);
    recordTrack(track, at(4), 0.4, SECONDS);
    expect(Array.from(trackStrip(track, 0.4, SECONDS).joins)).toEqual([0, 3]);
  });

  it('leaves no strip between where she fell and where she was put back', () => {
    const track = createTrack();
    recordTrack(track, at(0), 0, SECONDS);
    recordTrack(track, at(1), 0.1, SECONDS);
    recordTrack(track, at(30, true, 0, 1), 0.2, SECONDS);
    recordTrack(track, at(31, true, 0, 1), 0.3, SECONDS);
    expect(Array.from(trackStrip(track, 0.3, SECONDS).joins)).toEqual([0, 2]);
  });

  it('draws only the newest samples it has room for', () => {
    const track = createSizedTrack(4);
    for (let i = 0; i < 6; i++) recordTrack(track, at(i), i * 0.1, SECONDS);
    const strip = trackStrip(track, 0.6, SECONDS);
    expect(strip.alphas).toHaveLength(4 * TRACK_POINTS);
    expect(strip.positions[2]).toBeCloseTo(2);
    expect(Array.from(strip.joins)).toEqual([0, 1, 2]);
    expect(strip.indices).toHaveLength(3 * (TRACK_POINTS - 1) * 6);
  });

  it('writes every frame into the same buffers instead of making new ones', () => {
    const track = createTrack();
    recordTrack(track, at(0), 0, SECONDS);
    const samples = track.samples;
    const first = trackStrip(track, 0, SECONDS);
    recordTrack(track, at(1), 1, SECONDS);
    recordTrack(track, at(2), SECONDS + 0.5, SECONDS);
    const second = trackStrip(track, SECONDS + 0.5, SECONDS);
    expect(track.samples).toBe(samples);
    expect(track.samples).toHaveLength(2);
    for (const key of ['positions', 'alphas', 'shades', 'joins', 'indices'] as const) {
      expect(second[key].buffer).toBe(first[key].buffer);
    }
  });
});
