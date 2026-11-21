import { buyPrice, type CardKind, cardById, handOf } from '../core/life/cards';
import { canBuy, cardPlayable, type LifeState } from '../core/life/state';

export interface HandRow {
  id: string;
  label: string;
  kind: CardKind;
  live: boolean;
}

export function handPanel(state: LifeState): {
  rows: HandRow[];
  price: number;
  canBuyNow: boolean;
} {
  const player = state.players[state.turn];
  const rows = player
    ? handOf(player).flatMap((id): HandRow[] => {
        const card = cardById(id);
        return card
          ? [
              {
                id: card.id,
                label: card.label,
                kind: card.kind,
                live: cardPlayable(state, player, card),
              },
            ]
          : [];
      })
    : [];
  return { rows, price: buyPrice(state.stage), canBuyNow: canBuy(state) };
}

export function targetOptions(state: LifeState): { index: number; name: string }[] {
  return state.players.flatMap((player, index) =>
    index === state.turn ? [] : [{ index, name: player.name }],
  );
}
