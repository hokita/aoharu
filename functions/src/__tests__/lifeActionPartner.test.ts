import { PARTNER_NAMES } from '@aoharu/life-core';
import { beforeEach, describe, expect, it } from 'vitest';

import { resetHarness, rollDraw, run, stored, uidA } from './lifeActionHarness';

beforeEach(resetHarness);

const FIRST_LOVE_ROLL = 2;
const FIRST_LOVE_DRAW = 0.99;

describe('naming a partner on the server', () => {
  it('names the partner from the third server fraction and stores it', async () => {
    await run(
      uidA,
      { type: 'spin' },
      { fractions: [rollDraw(FIRST_LOVE_ROLL), FIRST_LOVE_DRAW, 0.5] },
    );

    const state = stored().state;
    expect(state?.last?.event?.label).toBe('初めての恋人');
    expect(state?.players[0].partnerName).toBe(PARTNER_NAMES[16]);
    expect(state?.last?.partnerName).toBe(PARTNER_NAMES[16]);
  });

  it('ignores a partner name the client sends', async () => {
    await run(
      uidA,
      { type: 'spin', partnerName: 'Mallory', nameDraw: 0 },
      { fractions: [rollDraw(FIRST_LOVE_ROLL), FIRST_LOVE_DRAW, 0.5] },
    );

    expect(stored().state?.players[0].partnerName).toBe(PARTNER_NAMES[16]);
  });
});
