import { describe, expect, it } from 'vitest';

import { buildStamp, commitSha } from '../buildStamp.ts';

const FULL_SHA = 'c2b1d01f3a4e5b6c7d8e9f00112233445566778a';
const neverAsked = () => {
  throw new Error('git was asked although CI named the commit');
};

describe('commitSha', () => {
  it('takes the commit CI is building', () => {
    expect(commitSha({ GITHUB_SHA: FULL_SHA }, neverAsked)).toBe(FULL_SHA);
  });

  it('asks git for HEAD outside CI', () => {
    expect(commitSha({}, () => `${FULL_SHA}\n`)).toBe(FULL_SHA);
  });

  it('refuses anything that is not a commit hash', () => {
    expect(() => commitSha({ GITHUB_SHA: 'main' }, neverAsked)).toThrow(/commit/);
    expect(() => commitSha({}, () => '')).toThrow(/commit/);
  });
});

describe('buildStamp', () => {
  it('keeps the short hash and the UTC day of the build', () => {
    expect(buildStamp(FULL_SHA, new Date('2026-12-31T23:30:00-05:00'))).toEqual({
      sha: 'c2b1d01',
      date: '2027-01-01',
    });
  });
});
