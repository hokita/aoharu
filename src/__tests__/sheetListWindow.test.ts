import { describe, expect, it } from 'vitest';
import { clampScroll, dragScroll, listLines, scrollHint, windowOf } from '../ui/sheet/listWindow';

const LIST = { top: 600, rowHeight: 48, rows: 3 };

describe('windowOf', () => {
  it('places the visible rows from the list top and counts what is hidden', () => {
    expect(windowOf(LIST, 5, 1)).toEqual({
      rows: [
        { index: 1, top: 600 },
        { index: 2, top: 648 },
        { index: 3, top: 696 },
      ],
      above: 1,
      below: 1,
    });
  });

  it('shows a short list whole', () => {
    expect(windowOf(LIST, 2, 4)).toEqual({
      rows: [
        { index: 0, top: 600 },
        { index: 1, top: 648 },
      ],
      above: 0,
      below: 0,
    });
  });
});

describe('clampScroll', () => {
  it('stops at the last full window and at the top', () => {
    expect(clampScroll(LIST, 9, 5)).toBe(2);
    expect(clampScroll(LIST, -3, 5)).toBe(0);
  });
});

describe('dragScroll', () => {
  it('ignores a wobble, then moves one row per row height dragged', () => {
    expect(dragScroll(LIST, { scroll: 2, fromY: 700 }, 695)).toBe(2);
    expect(dragScroll(LIST, { scroll: 2, fromY: 700 }, 604)).toBe(4);
    expect(dragScroll(LIST, { scroll: 2, fromY: 700 }, 748)).toBe(1);
  });
});

describe('scrollHint', () => {
  it('counts what is below first, then what is above, in the list’s unit', () => {
    expect(scrollHint(windowOf(LIST, 5, 0), 'にん')).toBe('したに あと 2にん');
    expect(scrollHint(windowOf(LIST, 5, 2), 'にん')).toBe('うえに 2にん');
    expect(scrollHint(windowOf(LIST, 2, 0), 'にん')).toBe('');
  });
});

describe('listLines', () => {
  it('puts the status in the empty list and leaves the foot blank', () => {
    expect(listLines('だれもいません', windowOf(LIST, 0, 0), 'にん')).toEqual({
      list: 'だれもいません',
      foot: '',
    });
  });

  it('moves the status to the foot once rows show, else hints at hidden rows', () => {
    expect(listLines('よみこみちゅう…', windowOf(LIST, 5, 0), 'にん')).toEqual({
      list: '',
      foot: 'よみこみちゅう…',
    });
    expect(listLines('', windowOf(LIST, 5, 0), 'にん')).toEqual({
      list: '',
      foot: 'したに あと 2にん',
    });
  });
});
