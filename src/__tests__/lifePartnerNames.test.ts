import { drawPartnerName, isPartnerName, PARTNER_NAMES } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';

const LAST = PARTNER_NAMES.length - 1;

describe('PARTNER_NAMES', () => {
  it('holds 32 different names', () => {
    expect(new Set(PARTNER_NAMES).size).toBe(32);
  });

  it('writes every name as 2 or 3 hiragana', () => {
    for (const name of PARTNER_NAMES) expect(name).toMatch(/^[ぁ-ゖ]{2,3}$/);
  });
});

describe('drawPartnerName', () => {
  it('reaches both ends of the pool', () => {
    expect(drawPartnerName(0, [])).toBe(PARTNER_NAMES[0]);
    expect(drawPartnerName(0.999999, [])).toBe(PARTNER_NAMES[LAST]);
  });

  it('skips names that are taken', () => {
    expect(drawPartnerName(0, [PARTNER_NAMES[0]])).toBe(PARTNER_NAMES[1]);
  });

  it('spreads the draw over the names that are left', () => {
    const taken = PARTNER_NAMES.slice(0, LAST);
    expect(drawPartnerName(0, taken)).toBe(PARTNER_NAMES[LAST]);
    expect(drawPartnerName(0.999999, taken)).toBe(PARTNER_NAMES[LAST]);
  });

  it('falls back to the whole pool when every name is taken', () => {
    expect(drawPartnerName(0, PARTNER_NAMES)).toBe(PARTNER_NAMES[0]);
  });
});

describe('isPartnerName', () => {
  it('accepts hiragana of 1 to 6 characters', () => {
    expect(isPartnerName('み')).toBe(true);
    expect(isPartnerName('みずき')).toBe(true);
    expect(isPartnerName('あいうえおか')).toBe(true);
  });

  it.each([
    '',
    'Mizuki',
    '美月',
    'ミズキ',
    'あいうえおかき',
    3,
    null,
    undefined,
  ])('rejects %j', (value) => {
    expect(isPartnerName(value)).toBe(false);
  });
});
