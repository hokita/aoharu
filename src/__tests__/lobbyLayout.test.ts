import { describe, expect, it } from 'vitest';
import { HEIGHT } from '../gameConfig';
import {
  LIST_ROWS,
  LOBBY_LAYOUT,
  listWindow,
  lobbyLines,
  scrollAfterDrag,
  scrollWithin,
} from '../ui/life/lobbyLayout';
import { BUTTON_HEIGHT } from '../ui/sheet/controls';
import { DRAG_SLOP } from '../ui/sheet/listWindow';

const { listTop, listBottom, rowHeight, hintY, createY, codeY, tabsY, tabsHeight } = LOBBY_LAYOUT;

describe('lobby layout', () => {
  it('keeps the list between the tabs and the pinned buttons', () => {
    expect(listTop).toBeGreaterThanOrEqual(tabsY + tabsHeight);
    expect(listBottom).toBe(listTop + LIST_ROWS * rowHeight);
    expect(hintY).toBeGreaterThan(listBottom);
    expect(hintY).toBeLessThan(createY);
  });

  it('pins へやをつくる above コードではいる, clear of the bottom edge', () => {
    expect(createY + BUTTON_HEIGHT).toBeLessThan(codeY);
    expect(codeY + BUTTON_HEIGHT).toBeLessThanOrEqual(HEIGHT - 24);
  });

  it('shows at least six rooms at once', () => {
    expect(LIST_ROWS).toBeGreaterThanOrEqual(6);
  });
});

describe('listWindow', () => {
  it('places every room when they all fit', () => {
    const window = listWindow(3, 0);

    expect(window.rows).toEqual([
      { index: 0, top: listTop },
      { index: 1, top: listTop + rowHeight },
      { index: 2, top: listTop + 2 * rowHeight },
    ]);
    expect([window.above, window.below]).toEqual([0, 0]);
  });

  it('draws only the rooms inside the list, so scrolled-out rows take no taps', () => {
    const window = listWindow(LIST_ROWS + 4, 3);

    expect(window.rows).toHaveLength(LIST_ROWS);
    expect(window.rows[0]).toEqual({ index: 3, top: listTop });
    expect(window.rows.at(-1)?.top).toBe(listBottom - rowHeight);
    expect([window.above, window.below]).toEqual([3, 1]);
  });
});

describe('scrollWithin', () => {
  it('stops at the first room and at the last full page', () => {
    expect(scrollWithin(-2, LIST_ROWS + 4)).toBe(0);
    expect(scrollWithin(9, LIST_ROWS + 4)).toBe(4);
    expect(scrollWithin(2, 3)).toBe(0);
  });
});

describe('scrollAfterDrag', () => {
  it('moves one room per row height dragged, upward drags going down the list', () => {
    expect(scrollAfterDrag({ scroll: 1, fromY: 500 }, 500 - 2 * rowHeight)).toBe(3);
    expect(scrollAfterDrag({ scroll: 3, fromY: 500 }, 500 + rowHeight)).toBe(2);
  });

  it('ignores a wobble smaller than the slop, so a tap stays a tap', () => {
    expect(scrollAfterDrag({ scroll: 2, fromY: 500 }, 500 - DRAG_SLOP + 1)).toBe(2);
  });
});

describe('lobbyLines', () => {
  const none = { rows: [], above: 0, below: 0 };
  const scrolled = { rows: [{ index: 2, top: listTop }], above: 2, below: 3 };

  it('puts the status in the empty list', () => {
    expect(lobbyLines('ともだちのへやはありません', none)).toEqual({
      list: 'ともだちのへやはありません',
      foot: '',
    });
  });

  it('says how many rooms are scrolled out below the list, then above it', () => {
    expect(lobbyLines('', scrolled)).toEqual({ list: '', foot: 'したに あと 3へや' });
    expect(lobbyLines('', { ...scrolled, below: 0 })).toEqual({ list: '', foot: 'うえに 2へや' });
    expect(lobbyLines('', { ...scrolled, above: 0, below: 0 })).toEqual({ list: '', foot: '' });
  });

  it('lets a notice take the line under a full list', () => {
    expect(lobbyLines('コードがちがいます', scrolled)).toEqual({
      list: '',
      foot: 'コードがちがいます',
    });
  });
});
