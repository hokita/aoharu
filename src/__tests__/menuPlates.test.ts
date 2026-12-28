import { describe, expect, it } from 'vitest';
import { HEIGHT, WIDTH } from '../gameConfig';
import {
  GAME_PLATE_HEIGHT,
  LINK_PLATE_HEIGHT,
  MENU_LINKS,
  menuPlateLayout,
  PLATE_BOTTOM,
  PLATE_GAP,
  PLATE_MARGIN,
} from '../ui/menuPlates';
import { TYPE } from '../ui/typeScale';

describe('menuPlateLayout', () => {
  it('rests the link row on the bottom margin', () => {
    const { links } = menuPlateLayout(1, 2);

    for (const link of links) expect(link.y + link.height).toBe(HEIGHT - PLATE_BOTTOM);
  });

  it('stacks one game plate above the links when 人生ゲーム is hidden', () => {
    const { games, links } = menuPlateLayout(1, 2);

    expect(games).toHaveLength(1);
    expect(games[0].height).toBe(GAME_PLATE_HEIGHT);
    expect(games[0].y + games[0].height + PLATE_GAP).toBe(links[0].y);
  });

  it('stacks two game plates in debug, first game on top', () => {
    const { games } = menuPlateLayout(2, 2);

    expect(games[1].y - games[0].y).toBe(GAME_PLATE_HEIGHT + PLATE_GAP);
  });

  it('spans game plates across the canvas inside the side margins', () => {
    const { games } = menuPlateLayout(1, 2);

    expect(games[0].x).toBe(PLATE_MARGIN);
    expect(games[0].width).toBe(WIDTH - 2 * PLATE_MARGIN);
  });

  it('shares one row between the links in equal widths', () => {
    const { links } = menuPlateLayout(1, 3);

    for (const link of links) expect(link.width).toBeCloseTo(links[0].width);
    expect(links[0].x).toBe(PLATE_MARGIN);
    expect(links[2].x + links[2].width).toBeCloseTo(WIDTH - PLATE_MARGIN);
    expect(links[1].x - (links[0].x + links[0].width)).toBeCloseTo(PLATE_GAP);
    expect(links[0].height).toBe(LINK_PLATE_HEIGHT);
  });

  it('keeps the link row clear of the home indicator on the phones the canvas is sized for', () => {
    for (const viewportHeight of [852, 844, 812, 800]) {
      expect(PLATE_BOTTOM * (viewportHeight / HEIGHT)).toBeGreaterThan(24);
    }
  });
});

describe('MENU_LINKS', () => {
  it('opens the ranking, the friends sheet and the idea page, in that order', () => {
    expect(MENU_LINKS.map((link) => link.label)).toEqual([
      'ランキング',
      'ともだち',
      'アイデアをおくる',
    ]);
    expect(MENU_LINKS.map((link) => link.target)).toEqual([
      { scene: 'Ranking' },
      { scene: 'Friends' },
      { href: '/survey.html' },
    ]);
  });

  it('fits every label in a third of the row, one full-width glyph per character', () => {
    const third = (WIDTH - 2 * PLATE_MARGIN - 2 * PLATE_GAP) / 3;
    for (const link of MENU_LINKS) {
      expect([...link.label].length * TYPE.caption).toBeLessThanOrEqual(third - 12);
    }
  });
});
