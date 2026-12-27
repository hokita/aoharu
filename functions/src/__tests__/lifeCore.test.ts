import { createLife, reduce } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';

describe('the life core the functions share with the client', () => {
  it('moves the spinning player forward by the roll', () => {
    const start = createLife(['あお', 'みどり']);

    const next = reduce(start, { type: 'spin', roll: 3, draw: 0.5 });

    expect(next.players[0].position).toBeGreaterThan(start.players[0].position);
  });
});
