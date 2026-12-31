import { describe, expect, it } from 'vitest';
import {
  FOG_FAR,
  featurePoint,
  groundHeight,
  KICKER,
  kickerHeight,
  NET_SECTION_LENGTH,
  nearBandStart,
  PISTE_HALF_WIDTH,
  POLE_SPACING,
  pinesAround,
  rollerHeight,
  SEGMENT_LENGTH,
  segmentItems,
  segmentWindow,
  spruceDetail,
} from '../course.ts';
import { crownSpot } from '../forest.ts';
import { bankRun, KICKER_HALF_FOOTPRINT } from '../kickerShape.ts';
import { RAILS } from '../railShape.ts';
import { centreHeading, centreX } from '../terrain.ts';

const kickerSegment = Array.from({ length: 12 }, (_, i) => i).find(
  (i) => segmentItems(i).kickers.length > 0,
);

describe('segmentWindow', () => {
  it('reaches past the fog whichever way the rider faces', () => {
    expect(segmentWindow(0)).toEqual({ first: -3, last: 3 });
    expect(segmentWindow(SEGMENT_LENGTH * 2.5)).toEqual({ first: -1, last: 5 });
    for (const z of [0, 39.9, 100]) {
      const { first, last } = segmentWindow(z);
      expect(z - first * SEGMENT_LENGTH).toBeGreaterThanOrEqual(FOG_FAR);
      expect((last + 1) * SEGMENT_LENGTH - z).toBeGreaterThanOrEqual(FOG_FAR);
    }
  });
});

describe('segmentItems', () => {
  it('places the same things every time a segment comes back into view', () => {
    expect(segmentItems(7)).toEqual(segmentItems(7));
    expect(segmentItems(7)).not.toEqual(segmentItems(8));
  });

  it('keeps every pine off the piste and inside its segment', () => {
    for (let i = -1; i < 10; i++) {
      for (const pine of segmentItems(i).pines) {
        expect(Math.abs(pine.x - centreX(pine.z))).toBeGreaterThan(PISTE_HALF_WIDTH + 2);
        expect(pine.z).toBeGreaterThanOrEqual(i * SEGMENT_LENGTH);
        expect(pine.z).toBeLessThan((i + 1) * SEGMENT_LENGTH);
      }
    }
  });

  it('lines one edge of the curving piste with poles and the other with net sections end to end', () => {
    const { poles, nets } = segmentItems(5);
    expect(poles).toHaveLength(SEGMENT_LENGTH / POLE_SPACING);
    for (const pole of poles) {
      expect(pole.x - centreX(pole.z)).toBeCloseTo(-(PISTE_HALF_WIDTH + 0.5));
    }
    expect(nets).toHaveLength(SEGMENT_LENGTH / NET_SECTION_LENGTH);
    for (const net of nets) {
      expect(net.x - centreX(net.z)).toBeCloseTo(PISTE_HALF_WIDTH + 0.5, 1);
    }
  });

  it('joins the net sections end to end along the bends, across segment boundaries too', () => {
    const nets = [40, 41, 42, 43].flatMap((i) => segmentItems(i).nets);
    const end = (net: (typeof nets)[number], side: 1 | -1) => ({
      x: net.x + side * (net.length / 2) * Math.sin(net.yaw),
      z: net.z + side * (net.length / 2) * Math.cos(net.yaw),
    });
    expect(nets[0] && end(nets[0], -1).z).toBeCloseTo(40 * SEGMENT_LENGTH);
    expect(nets.some((net) => Math.abs(net.yaw) > 0.05)).toBe(true);
    for (let i = 1; i < nets.length; i++) {
      const previous = nets[i - 1];
      const next = nets[i];
      if (!previous || !next) continue;
      expect(end(next, -1).x).toBeCloseTo(end(previous, 1).x, 6);
      expect(end(next, -1).z).toBeCloseTo(end(previous, 1).z, 6);
      expect(end(next, -1).x - centreX(end(next, -1).z)).toBeCloseTo(PISTE_HALF_WIDTH + 0.5, 6);
    }
  });

  it('keeps the start clear and puts kickers on the piste further down', () => {
    expect(segmentItems(-1).kickers).toEqual([]);
    expect(segmentItems(0).kickers).toEqual([]);
    expect(segmentItems(1).kickers).toEqual([]);
    expect(kickerSegment).toBeDefined();
    for (let i = 2; i < 30; i++) {
      for (const kicker of segmentItems(i).kickers) {
        const middle = featurePoint(kicker, 0, KICKER.length / 2);
        expect(Math.abs(middle.x - centreX(middle.z)) + KICKER_HALF_FOOTPRINT).toBeLessThan(
          PISTE_HALF_WIDTH,
        );
        expect(kicker.yaw).toBeCloseTo(centreHeading(middle.z));
      }
    }
  });
});

describe('rails and boxes', () => {
  it('puts a box or a rail on each odd segment from the third, alternating', () => {
    expect([0, 1, 2, 4, 6].map((i) => segmentItems(i).rails)).toEqual([[], [], [], [], []]);
    expect([3, 5, 7, 9].map((i) => segmentItems(i).rails.map((rail) => rail.kind))).toEqual([
      ['box'],
      ['rail'],
      ['box'],
      ['rail'],
    ]);
  });

  it('lays each one along the piste, inside its edges and inside its segment', () => {
    for (let i = 3; i < 40; i += 2) {
      for (const rail of segmentItems(i).rails) {
        const { length } = RAILS[rail.kind];
        const end = featurePoint(rail, 0, length);
        const middle = featurePoint(rail, 0, length / 2);
        expect(rail.yaw).toBeCloseTo(centreHeading(middle.z));
        expect(Math.abs(middle.x - centreX(middle.z))).toBeLessThan(PISTE_HALF_WIDTH - 2);
        expect(rail.z).toBeGreaterThanOrEqual(i * SEGMENT_LENGTH);
        expect(end.z).toBeLessThan((i + 1) * SEGMENT_LENGTH);
      }
    }
  });

  it('runs the box 14 m and the rail 16 m', () => {
    expect(RAILS.box.length).toBe(14);
    expect(RAILS.rail.length).toBe(16);
  });

  it('levels the rollers from before each one to past its end', () => {
    for (let i = 3; i < 40; i += 2) {
      const [rail] = segmentItems(i).rails;
      if (!rail) throw new Error(`segment ${i} has no rail`);
      for (const along of [-4, 0, RAILS[rail.kind].length, RAILS[rail.kind].length + 4]) {
        expect(rollerHeight(featurePoint(rail, 0, along).z)).toBeCloseTo(0, 6);
      }
    }
  });
});

describe('groundHeight', () => {
  const kicker = segmentItems(6).kickers[0] ?? { x: 0, z: 0, yaw: 0 };
  const at = (across: number, along: number) => {
    const point = featurePoint(kicker, across, along);
    return groundHeight(point.x, point.z);
  };

  it('is the slope itself, rolling gently, away from kickers', () => {
    const z = 6 * SEGMENT_LENGTH - 30;
    expect(groundHeight(centreX(z), z)).toBeCloseTo(rollerHeight(z));
    const rolls = Array.from({ length: 200 }, (_, i) => rollerHeight(100 + i));
    expect(Math.max(...rolls) - Math.min(...rolls)).toBeGreaterThan(0.3);
  });

  it('is flat around a kicker, from its run-in to past its landing', () => {
    for (const along of [-6, -2, 0, KICKER.length, KICKER.length + 10, KICKER.length + 18]) {
      expect(rollerHeight(featurePoint(kicker, 0, along).z)).toBeCloseTo(0, 6);
    }
    expect(at(0, -2)).toBeCloseTo(0, 6);
    expect(at(KICKER.width, 3)).toBeCloseTo(0, 6);
  });

  it('measures how far a kicker raises the snow, apart from the rollers', () => {
    const lip = featurePoint(kicker, 0, KICKER.length - 0.01);
    expect(kickerHeight(lip.x, lip.z)).toBeCloseTo(KICKER.height, 1);
    const z = 6 * SEGMENT_LENGTH - 30;
    expect(kickerHeight(centreX(z), z)).toBe(0);
  });

  it("rides up the side banks into the snow, in the kicker's own frame", () => {
    const along = KICKER.length / 2;
    const run = bankRun(along);
    const edge = KICKER.width / 2;
    expect(at(edge + run / 2, along)).toBeCloseTo(KICKER.height / 8, 2);
    expect(at(edge + run + 0.05, along)).toBeCloseTo(0, 6);
  });

  it('follows the kicker ramp up to its lip', () => {
    expect(at(0, KICKER.length / 2)).toBeCloseTo(KICKER.height / 4, 2);
    expect(at(0, KICKER.length - 1e-3)).toBeCloseTo(KICKER.height, 2);
  });
});

describe('spruceDetail', () => {
  it('draws full spruces in the camera segment and the next one', () => {
    expect(spruceDetail(5, 5, true)).toBe('near');
    expect(spruceDetail(6, 5, true)).toBe('near');
  });

  it('draws light spruces just behind the camera and further ahead', () => {
    expect(spruceDetail(4, 5, true)).toBe('far');
    expect(spruceDetail(7, 5, true)).toBe('far');
    expect(spruceDetail(8, 5, true)).toBe('far');
  });

  it('skips spruces two or more segments behind the camera, out of view', () => {
    expect(spruceDetail(3, 5, true)).toBe('none');
    expect(spruceDetail(2, 5, true)).toBe('none');
  });

  it('keeps light spruces uphill when the camera turns to look up the slope', () => {
    expect(spruceDetail(3, 5, false)).toBe('far');
    expect(spruceDetail(2, 5, false)).toBe('far');
    expect(spruceDetail(5, 5, false)).toBe('near');
  });
});

describe('pinesAround', () => {
  it('gathers the crowns of the pines in the segment around a point and its two neighbours', () => {
    const z = 5 * SEGMENT_LENGTH + 3;
    const expected = [4, 5, 6].flatMap((i) => segmentItems(i).pines.map(crownSpot));
    expect(pinesAround(z)).toEqual(expected);
  });
});

describe('nearBandStart', () => {
  it('starts at the camera segment when the camera is behind the rider', () => {
    expect(nearBandStart(81, 84)).toBe(2);
  });

  it('starts at the rider segment when a dodge puts the camera ahead of it', () => {
    expect(nearBandStart(82.5, 77.5)).toBe(1);
  });
});
