import { HEIGHT, WIDTH } from '../gameConfig';
import type { Rect } from './sheet/shapes';
import type { Target } from './target';

export const GAME_PLATE_HEIGHT = 80;
export const LINK_PLATE_HEIGHT = 64;
export const PLATE_GAP = 12;
export const PLATE_MARGIN = 20;
export const PLATE_BOTTOM = 28;

export interface MenuLink {
  label: string;
  icon: string;
  target: Target;
}

export const MENU_LINKS: MenuLink[] = [
  { label: 'ランキング', icon: 'award', target: { scene: 'Ranking' } },
  { label: 'ともだち', icon: 'heart', target: { scene: 'Friends' } },
  { label: 'アイデアをおくる', icon: 'card-pickup', target: { href: '/survey.html' } },
];

export function menuPlateLayout(
  gameCount: number,
  linkCount: number,
): { games: Rect[]; links: Rect[] } {
  const inner = WIDTH - 2 * PLATE_MARGIN;
  const linkWidth = (inner - (linkCount - 1) * PLATE_GAP) / linkCount;
  const linkY = HEIGHT - PLATE_BOTTOM - LINK_PLATE_HEIGHT;
  const links = Array.from({ length: linkCount }, (_, i) => ({
    x: PLATE_MARGIN + i * (linkWidth + PLATE_GAP),
    y: linkY,
    width: linkWidth,
    height: LINK_PLATE_HEIGHT,
  }));
  const firstGameY = linkY - gameCount * (GAME_PLATE_HEIGHT + PLATE_GAP);
  const games = Array.from({ length: gameCount }, (_, i) => ({
    x: PLATE_MARGIN,
    y: firstGameY + i * (GAME_PLATE_HEIGHT + PLATE_GAP),
    width: inner,
    height: GAME_PLATE_HEIGHT,
  }));
  return { games, links };
}
