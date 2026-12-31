import { describe, expect, it } from 'vitest';

import { createFrameJournal } from '../frameJournal.ts';

describe('createFrameJournal', () => {
  it('sums the physics time and gathers the notes stamped inside a frame', () => {
    const journal = createFrameJournal();
    journal.physics(1.5, 100);
    journal.note('segment', 104);
    journal.physics(2, 110);
    journal.note('landed', 117);
    expect(journal.between(100, 116)).toEqual({ physics: 3.5, notes: ['segment'] });
    expect(journal.between(116, 133)).toEqual({ physics: 0, notes: ['landed'] });
  });

  it('drops what was stamped before the frame, so a skipped gap is not charged to the next frame', () => {
    const journal = createFrameJournal();
    journal.physics(4, 10);
    journal.note('segment', 12);
    expect(journal.between(50, 66)).toEqual({ physics: 0, notes: [] });
  });

  it('lists a note once per frame', () => {
    const journal = createFrameJournal();
    journal.note('new program', 1);
    journal.note('new program', 2);
    expect(journal.between(0, 16).notes).toEqual(['new program']);
  });
});
