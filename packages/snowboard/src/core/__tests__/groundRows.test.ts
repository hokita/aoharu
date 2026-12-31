import { describe, expect, it } from 'vitest';

import { rollerHeight } from '../course.ts';
import { FINE_REACH, groundRow, LONGEST_ROW, rowPlanner } from '../groundRows.ts';
import { centreX } from '../terrain.ts';

const groundRows = (start: number, end: number, eye: number) =>
  rowPlanner(start, end)
    .rows(eye)
    .map((row) => row.z);

const HIGH_TIER_PIXEL_RADIANS = 1e-3;
const TRACK_CLEARANCE = 0.005;
const EYES = Array.from({ length: 60 }, (_, i) => 30 + i * 13.37);

function worstGap(rows: number[], eye: number, shape: (z: number) => number) {
  let worst = 0;
  rows.slice(1).forEach((end, i) => {
    const start = rows[i] ?? end;
    for (let t = 0.05; t < 1; t += 0.05) {
      const z = start + (end - start) * t;
      const drawn = shape(start) + (shape(end) - shape(start)) * t;
      const distance = Math.max(Math.abs(z - eye), 1);
      const allowed = Math.max(TRACK_CLEARANCE, distance * HIGH_TIER_PIXEL_RADIANS);
      worst = Math.max(worst, Math.abs(drawn - shape(z)) / allowed);
    }
  });
  return worst;
}

describe('ground rows', () => {
  it('run from the window start to its end in increasing whole metres', () => {
    const rows = groundRows(-120, 160, 7.3);
    expect(rows[0]).toBe(-120);
    expect(rows.at(-1)).toBe(160);
    rows.slice(1).forEach((z, i) => {
      expect(z).toBeGreaterThan(rows[i] ?? Number.NEGATIVE_INFINITY);
      expect(Number.isInteger(z)).toBe(true);
    });
  });

  it('keep a row every metre near the camera, where the rider and her tracks are', () => {
    const eye = 212.6;
    const rows = groundRows(80, 360, eye);
    for (let z = Math.ceil(eye - FINE_REACH); z <= eye + FINE_REACH; z++) {
      expect(rows).toContain(z);
    }
  });

  it('spread out with distance, so far fewer rows cross the screen', () => {
    const rows = groundRows(80, 360, 212.6);
    expect(rows.length).toBeLessThan(281 / 2);
    rows.slice(1).forEach((z, i) => {
      expect(z - (rows[i] ?? z)).toBeLessThanOrEqual(LONGEST_ROW);
    });
  });

  it('stay within a pixel of the rollers and the bends at every distance', () => {
    for (const eye of EYES) {
      const first = Math.floor(eye / 40) * 40 - 120;
      const rows = groundRows(first, first + 280, eye);
      expect(worstGap(rows, eye, rollerHeight)).toBeLessThanOrEqual(1);
      expect(worstGap(rows, eye, centreX)).toBeLessThanOrEqual(1);
    }
  });

  it('carry the height, slope and centre line of the snow at their distance', () => {
    const rows = rowPlanner(80, 360).rows(203.4);
    for (const row of rows) expect(row).toEqual(groundRow(row.z));
    const crest = groundRow(203);
    expect(crest.height).toBe(rollerHeight(203));
    expect(crest.centre).toBe(centreX(203));
    expect(crest.rise).toBeCloseTo((rollerHeight(203.01) - rollerHeight(202.99)) / 0.02, 6);
  });

  it('sit on a fixed lattice, so a row does not slide as the camera moves', () => {
    const rows = groundRows(80, 360, 203.4);
    rows.slice(1, -1).forEach((z, i) => {
      const before = z - (rows[i] ?? z);
      const after = (rows[i + 2] ?? z) - z;
      expect(z % Math.min(before, after)).toBe(0);
    });
  });

  it('reuse the rows a moved window shares with the last one, so only the new metres are worked out', () => {
    const last = rowPlanner(80, 360);
    const before = last.rows(100);
    const after = rowPlanner(120, 400, last).rows(140);
    const shared = after.find((row) => row.z === 200);
    expect(shared).toBeDefined();
    expect(before.find((row) => row.z === 200)).toBe(shared);
    expect(
      rowPlanner(120, 400)
        .rows(140)
        .find((row) => row.z === 200),
    ).not.toBe(shared);
  });
});
