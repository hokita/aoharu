import { HEIGHT } from '../../gameConfig';
import type { LobbyRow } from './lobbyRows';

export const LOBBY_LAYOUT = {
  listTop: 384,
  headerHeight: 34,
  rowHeight: 58,
  rowGap: 8,
  pagerHeight: 44,
  pagerGap: 10,
  statusY: HEIGHT - 150,
  menuY: HEIGHT - 92,
  menuHeight: 52,
};

const { listTop, headerHeight, rowHeight, rowGap, pagerHeight, pagerGap, statusY } = LOBBY_LAYOUT;

export const PAGER_Y = statusY - pagerGap - pagerHeight;
export const FOOTER_TOP = PAGER_Y - pagerHeight / 2 - pagerGap;
export const MENU_BOUNDS = {
  top: LOBBY_LAYOUT.menuY - LOBBY_LAYOUT.menuHeight / 2,
  bottom: LOBBY_LAYOUT.menuY + LOBBY_LAYOUT.menuHeight / 2,
};

export interface PlacedRow {
  row: LobbyRow;
  top: number;
  height: number;
}

type Header = Extract<LobbyRow, { kind: 'header' }>;

const slotOf = (row: LobbyRow) => (row.kind === 'header' ? headerHeight : rowHeight + rowGap);
const heightOf = (row: LobbyRow) => (row.kind === 'header' ? headerHeight : rowHeight);

class Pager {
  readonly pages: PlacedRow[][] = [];
  private page: PlacedRow[] = [];
  private y = listTop;

  fits(height: number): boolean {
    return this.y + height <= FOOTER_TOP;
  }

  place(row: LobbyRow): void {
    this.page.push({ row, top: this.y, height: heightOf(row) });
    this.y += slotOf(row);
  }

  turn(): void {
    if (this.page.length > 0) this.pages.push(this.page);
    this.page = [];
    this.y = listTop;
  }
}

export function lobbyPages(rows: readonly LobbyRow[]): PlacedRow[][] {
  const pager = new Pager();
  let section: Header | null = null;
  for (const row of rows) {
    if (row.kind === 'header') {
      section = row;
      if (!pager.fits(headerHeight + rowHeight)) pager.turn();
      pager.place(row);
      continue;
    }
    if (!pager.fits(rowHeight)) {
      pager.turn();
      if (section !== null) pager.place(section);
    }
    pager.place(row);
  }
  pager.turn();
  return pager.pages;
}

export function pageWithin(page: number, count: number): number {
  return Math.max(0, Math.min(page, count - 1));
}
