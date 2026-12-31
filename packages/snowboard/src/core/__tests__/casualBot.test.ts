import { expect, it } from 'vitest';

import { casualRun } from './casualBot.ts';

it('lets a casual player land almost every jump, some of them sketchy', () => {
  const tally = casualRun(7, 200);
  expect(tally.jumps).toBe(200);
  expect(tally.falls / tally.jumps).toBeLessThan(0.05);
  expect(tally.sketchy).toBeGreaterThan(0);
  expect(tally.clean).toBeGreaterThan(tally.sketchy);
});
