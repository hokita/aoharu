import { SEAT_COUNT } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { BADGE_SIZE } from '../ui/life/badgeStrip';
import { STATUS_ROWS_BOTTOM, statusRowLines } from '../ui/life/panels/status';
import { TYPE } from '../ui/typeScale';

const LINE_GAP = 4;
const DIVIDER_ABOVE_ROW = 4;

function stack(row: number) {
  const lines = statusRowLines(row);
  return [
    { name: 'name', y: lines.name, size: TYPE.label },
    { name: 'stats 1', y: lines.stats[0], size: TYPE.body },
    { name: 'stats 2', y: lines.stats[1], size: TYPE.body },
    { name: 'family', y: lines.family, size: BADGE_SIZE },
    { name: 'job', y: lines.job, size: TYPE.caption },
  ];
}

describe('statusRowLines', () => {
  it.each(Array.from({ length: SEAT_COUNT }, (_, row) => row))(
    'stacks row %i as name, two stat lines, family, job, each clear of the next',
    (row) => {
      const lines = stack(row);

      for (const [above, below] of lines.slice(0, -1).map((line, i) => [line, lines[i + 1]])) {
        expect(below.y - above.y, `${above.name} → ${below.name}`).toBeGreaterThanOrEqual(
          (above.size + below.size) / 2 + LINE_GAP,
        );
      }
    },
  );

  it.each(Array.from({ length: SEAT_COUNT }, (_, row) => row))(
    'keeps row %i inside its own band, above the divider before the next row',
    (row) => {
      const { top, bottom } = statusRowLines(row);
      const lines = stack(row);

      expect(lines[0].y - lines[0].size / 2).toBeGreaterThanOrEqual(top);
      expect(lines[4].y + lines[4].size / 2 + LINE_GAP).toBeLessThanOrEqual(
        bottom - DIVIDER_ABOVE_ROW,
      );
      if (row > 0) expect(top).toBe(statusRowLines(row - 1).bottom);
    },
  );

  it('keeps the job clear of the stats when it moves up into an empty family line', () => {
    const { stats, family } = statusRowLines(0);

    expect(family - stats[1]).toBeGreaterThanOrEqual((TYPE.body + TYPE.caption) / 2 + LINE_GAP);
  });

  it('ends the fourth row by y 720', () => {
    expect(statusRowLines(SEAT_COUNT - 1).bottom).toBe(STATUS_ROWS_BOTTOM);
    expect(STATUS_ROWS_BOTTOM).toBeLessThanOrEqual(720);
  });
});
