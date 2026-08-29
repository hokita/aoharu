import { describe, expect, it } from 'vitest';

import { shouldDisableBilling } from '../billing';

/** A Cloud Billing budget notification, as published to the Pub/Sub topic. */
const notification = (costAmount: number, budgetAmount: number) => ({
  budgetDisplayName: 'aoharu',
  costAmount,
  budgetAmount,
  currencyCode: 'JPY',
});

describe('shouldDisableBilling', () => {
  it('disables once cost passes the budget', () => {
    expect(shouldDisableBilling(notification(100.01, 100))).toBe(true);
  });

  it('leaves billing on below the budget', () => {
    expect(shouldDisableBilling(notification(12, 100))).toBe(false);
  });

  it('leaves billing on at exactly the budget', () => {
    expect(shouldDisableBilling(notification(100, 100))).toBe(false);
  });

  it('leaves billing on when the budget is zero, which every cost exceeds', () => {
    // A ¥0 budget would disable the project on the first notification of any
    // spend at all — including the routine ¥0 one. Treated as unusable.
    expect(shouldDisableBilling(notification(0, 0))).toBe(false);
  });

  it('leaves billing on for a payload it cannot read', () => {
    expect(shouldDisableBilling({ costAmount: 'lots', budgetAmount: 100 })).toBe(false);
    expect(shouldDisableBilling({})).toBe(false);
    expect(shouldDisableBilling(null)).toBe(false);
  });
});
