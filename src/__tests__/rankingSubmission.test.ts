import { describe, expect, it } from 'vitest';

import { type Entry, submissionFor } from '../core/leaderboard';

const board = (scores: number[]): Entry[] =>
  scores.map((score, i) => ({ name: `p${i}`, score, at: 0 }));
const full = board([80, 70, 60, 50, 40]);

describe('submissionFor', () => {
  it('saves quietly when the run beats the cut but not my own best on the board', () => {
    const held = [{ name: 'とり', score: 80, at: 0, uid: 'me' }, ...full.slice(1)];
    expect(submissionFor(held, 'me', 50, 'とり')).toBe('silent');
  });

  it('submits a run below the top five quietly under the stored name', () => {
    expect(submissionFor(full, 'me', 25, 'とり')).toBe('silent');
  });

  it('announces the ranking when a run reaches the top five', () => {
    expect(submissionFor(full, 'me', 90, 'とり')).toBe('ranked');
    expect(submissionFor(full, 'me', 90, '')).toBe('ranked');
  });

  it('asks for a plain name when none is stored yet and the run is below the top five', () => {
    expect(submissionFor(full, 'me', 25, '')).toBe('name');
  });

  it('asks again when the stored name would be rejected', () => {
    expect(submissionFor(full, 'me', 25, 'x'.repeat(11))).toBe('name');
  });

  it('skips a score the server would reject', () => {
    expect(submissionFor(full, 'me', 0, 'とり')).toBe('skip');
    expect(submissionFor(full, 'me', 1000, 'とり')).toBe('skip');
  });
});
