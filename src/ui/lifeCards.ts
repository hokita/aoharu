// What the カード panel shows. Pure like lifeEvent: the scene asks what to
// draw and draws it, and the answer is testable without a canvas.

import { buyPrice, type CardKind, cardById, handOf } from '../core/life/cards';
import { canBuy, type LifeState } from '../core/life/state';

export interface HandRow {
  id: string;
  label: string;
  kind: CardKind;
}

/**
 * The turn player's hand as rows, the shop price, and whether the shop is
 * open to them right now. Junk hand entries are skipped, not drawn.
 */
export function handPanel(state: LifeState): {
  rows: HandRow[];
  price: number;
  canBuyNow: boolean;
} {
  const player = state.players[state.turn];
  const rows = player
    ? handOf(player).flatMap((id): HandRow[] => {
        const card = cardById(id);
        return card ? [{ id: card.id, label: card.label, kind: card.kind }] : [];
      })
    : [];
  return { rows, price: buyPrice(state.stage), canBuyNow: canBuy(state) };
}

/** Whom an attack card may hit: everyone at the table but the player. */
export function targetOptions(state: LifeState): { index: number; name: string }[] {
  return state.players.flatMap((player, index) =>
    index === state.turn ? [] : [{ index, name: player.name }],
  );
}
