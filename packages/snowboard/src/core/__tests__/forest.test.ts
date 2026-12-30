import { describe, expect, it } from 'vitest';

import { PISTE_HALF_WIDTH, segmentItems } from '../course.ts';
import { PINE_KINDS, pineSize } from '../forest.ts';
import { centreX } from '../terrain.ts';

const segments = Array.from({ length: 40 }, (_, i) => segmentItems(i));
const pines = segments.flatMap((items) => items.pines);
const rocks = segments.flatMap((items) => items.rocks);
const share = (kind: string) => pines.filter((pine) => pine.kind === kind).length / pines.length;

describe('forest', () => {
  it('keeps every tree where it stood across the piste before kinds existed', () => {
    const [first, eighth, last] = [0, 7, 31].map((i) => segmentItems(3).pines[i]);
    const across = (pine: typeof first) => (pine ? pine.x - centreX(pine.z) : Number.NaN);
    expect(across(first)).toBeCloseTo(34.08254816941917, 9);
    expect(first?.z).toBe(155.0433638319373);
    expect(first?.scale).toBeCloseTo(1.1625217971857638, 12);
    expect(across(eighth)).toBeCloseTo(-32.27390455082059, 9);
    expect(eighth?.z).toBe(145.3256670664996);
    expect(last?.yaw).toBeCloseTo(5.775602867876458, 12);
  });

  it('mixes plain, tall, broad and snow-laden spruces with some bare larches', () => {
    expect(new Set(pines.map((pine) => pine.kind))).toEqual(new Set(PINE_KINDS));
    expect(share('larch')).toBeGreaterThan(0.08);
    expect(share('larch')).toBeLessThan(0.2);
    for (const kind of ['tall', 'broad', 'laden'] as const) {
      expect(share(kind)).toBeGreaterThan(0.12);
      expect(share(kind)).toBeLessThan(0.28);
    }
  });

  it('makes tall spruces narrower and broad ones wider than plain ones, keeping a plain one as is', () => {
    expect(pineSize('spruce')).toEqual([1, 1, 1]);
    const [tallWidth, tallHeight] = pineSize('tall');
    const [broadWidth, broadHeight] = pineSize('broad');
    expect(tallHeight).toBeGreaterThan(1);
    expect(tallWidth).toBeLessThan(1);
    expect(broadWidth).toBeGreaterThan(1);
    expect(broadHeight).toBeLessThan(1);
  });

  it('scatters a few boulders off the piste, clear of the poles, nets and tree trunks', () => {
    expect(rocks.length / segments.length).toBeGreaterThanOrEqual(3);
    expect(rocks.length / segments.length).toBeLessThanOrEqual(6);
    for (const [index, items] of segments.entries()) {
      for (const rock of items.rocks) {
        expect(Math.abs(rock.x - centreX(rock.z))).toBeGreaterThan(PISTE_HALF_WIDTH + 1.5);
        expect(rock.z).toBeGreaterThanOrEqual(index * 40);
        expect(rock.z).toBeLessThan((index + 1) * 40);
        for (const pine of items.pines) {
          const apart = Math.hypot(
            rock.x - centreX(rock.z) - (pine.x - centreX(pine.z)),
            rock.z - pine.z,
          );
          expect(apart).toBeGreaterThan(1.2 * rock.scale);
        }
      }
    }
  });
});
