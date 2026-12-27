import type { Square } from '../../../core/life/board';
import { badgeTexture, tileTexture } from '../../lifeTextures';
import { CARD_THEME, HEART_THEME, PAYDAY_THEME, TIER_THEME } from '../../lifeTheme';

type Dressed = 'card' | 'heart' | 'payday';

export interface TileLook {
  chip: string;
  dress: { badge: string; icon: string; iconTint: number } | null;
}

function firstOf(square: Square, order: Dressed[]): Dressed | null {
  return order.find((kind) => square[kind] === true) ?? null;
}

const SPECIAL_THEME = { card: CARD_THEME, heart: HEART_THEME, payday: PAYDAY_THEME };

export function tileLook(square: Square, index: number): TileLook {
  const chipKind = firstOf(square, ['card', 'heart', 'payday']);
  const chip = tileTexture(chipKind ?? square.tier ?? (index === 0 ? 'start' : 'goal'));
  if (square.tier) {
    const { icon, iconTint } = TIER_THEME[square.tier];
    return { chip, dress: { badge: badgeTexture(square.tier), icon, iconTint } };
  }
  const kind = firstOf(square, ['heart', 'card', 'payday']);
  if (kind === null) return { chip, dress: null };
  const { icon, iconTint } = SPECIAL_THEME[kind];
  return { chip, dress: { badge: badgeTexture(kind), icon, iconTint } };
}
