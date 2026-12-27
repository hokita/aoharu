import { describe, expect, it } from 'vitest';
import {
  FOOTER_TOP,
  LOBBY_LAYOUT,
  lobbyPages,
  MENU_BOUNDS,
  pageWithin,
} from '../ui/life/lobbyLayout';
import type { LobbyRow } from '../ui/life/lobbyRows';

const header = (text: string): LobbyRow => ({ kind: 'header', text });
const room = (roomId: string): LobbyRow => ({ kind: 'room', roomId, detail: '1/4にん' });

function sections(...counts: number[]): LobbyRow[] {
  return counts.flatMap((count, section) => [
    header(`section-${section}`),
    ...Array.from({ length: count }, (_, i) => room(`S${section}R${i}`)),
  ]);
}

const roomsOf = (page: ReturnType<typeof lobbyPages>[number]) =>
  page.flatMap((placed) => (placed.row.kind === 'room' ? [placed.row.roomId] : []));

describe('lobbyPages', () => {
  it('keeps every row of six rooms in three sections clear of the footer and the menu', () => {
    const pages = lobbyPages(sections(1, 1, 4));

    for (const placed of pages.flat()) {
      const bottom = placed.top + placed.height;
      expect(placed.top).toBeGreaterThanOrEqual(LOBBY_LAYOUT.listTop);
      expect(bottom).toBeLessThanOrEqual(FOOTER_TOP);
      expect(bottom <= MENU_BOUNDS.top || placed.top >= MENU_BOUNDS.bottom).toBe(true);
    }
  });

  it('puts the footer above the menu, so the pager never covers it', () => {
    expect(FOOTER_TOP).toBeLessThan(MENU_BOUNDS.top);
  });

  it('shows every room exactly once, in order, across the pages', () => {
    const rows = sections(1, 1, 4);

    const shown = lobbyPages(rows).flatMap(roomsOf);

    expect(shown).toEqual(rows.flatMap((row) => (row.kind === 'room' ? [row.roomId] : [])));
  });

  it('repeats a section header on the page where the section continues', () => {
    const pages = lobbyPages(sections(1, 1, 4));

    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) expect(page[0]?.row.kind).toBe('header');
  });

  it('never leaves a header alone at the bottom of a page', () => {
    for (const page of lobbyPages(sections(3, 3, 3))) {
      expect(page.at(-1)?.row.kind).toBe('room');
    }
  });

  it('fits a short list on one page', () => {
    expect(lobbyPages(sections(1, 1))).toHaveLength(1);
  });

  it('has no pages for an empty list', () => {
    expect(lobbyPages([])).toEqual([]);
  });
});

describe('pageWithin', () => {
  it('keeps the page in range when the list shrinks or grows', () => {
    expect(pageWithin(3, 2)).toBe(1);
    expect(pageWithin(-1, 2)).toBe(0);
    expect(pageWithin(1, 3)).toBe(1);
    expect(pageWithin(2, 0)).toBe(0);
  });
});
