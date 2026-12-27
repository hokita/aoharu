import { describe, expect, it, vi } from 'vitest';

import { walkPath, walkToken } from '../ui/life/walk';
import { tokenCenter } from '../ui/lifeLayout';
import { FakeSprite, fakeFxScene } from './support/fakeFxScene';

describe('walkPath', () => {
  it('visits every square after the start, ending on the destination', () => {
    const path = walkPath(3, 6, 0);

    expect(path.map((step) => step.at)).toEqual([4, 5, 6]);
    expect(path[2]).toEqual({ at: 6, ...tokenCenter(6, 0) });
  });

  it('places the steps for the walking seat', () => {
    expect(walkPath(0, 1, 2)[0]).toEqual({ at: 1, ...tokenCenter(1, 2) });
  });

  it('is empty for a walk that goes nowhere', () => {
    expect(walkPath(4, 4, 1)).toEqual([]);
  });
});

function setup() {
  const fx = fakeFxScene();
  const start = tokenCenter(3, 0);
  const token = new FakeSprite(start.x, start.y);
  const hooks = { hop: vi.fn(), reached: vi.fn(), land: vi.fn() };
  return { fx, token, hooks };
}

describe('walkToken', () => {
  it('hops square by square and lands on the last one', () => {
    const { fx, token, hooks } = setup();
    const done = vi.fn();

    walkToken(fx.scene, token, walkPath(3, 6, 0), hooks, done);
    fx.finishTweens();

    expect(hooks.hop).toHaveBeenCalledTimes(3);
    expect(hooks.reached.mock.calls.map(([at]) => at)).toEqual([4, 5, 6]);
    expect(hooks.land).toHaveBeenCalledTimes(1);
    expect({ x: token.x, y: token.y }).toEqual(tokenCenter(6, 0));
    expect(token.scale).toBe(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('arcs above the line between squares mid-hop', () => {
    const { fx, token, hooks } = setup();
    walkToken(fx.scene, token, walkPath(3, 4, 0), hooks, vi.fn());
    const from = tokenCenter(3, 0);
    const to = tokenCenter(4, 0);

    fx.counters[0].config.onUpdate({ getValue: () => 0.5 });

    expect(token.y).toBeCloseTo((from.y + to.y) / 2 - 14);
  });

  it('finishes at once on an empty path', () => {
    const { fx, token, hooks } = setup();
    const done = vi.fn();

    walkToken(fx.scene, token, [], hooks, done);

    expect(done).toHaveBeenCalledTimes(1);
    expect(hooks.land).not.toHaveBeenCalled();
    expect(fx.counters).toHaveLength(0);
  });
});
