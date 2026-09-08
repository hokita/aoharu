// The cards a player can hold, and everything about them that needs no
// game state. Balance edits live here, the way event balance lives in
// board.ts.

export type CardKind = 'self' | 'attack';

export interface Card {
  id: string;
  label: string;
  kind: CardKind;
}

/** The whole deck — a draw picks uniformly, like an event pool. */
export const CARDS: Card[] = [
  { id: 'boots', label: 'スピードくつ', kind: 'self' },
  { id: 'charm', label: 'おまもり', kind: 'self' },
  { id: 'aim', label: 'ねらいうち', kind: 'self' },
  { id: 'mischief', label: 'いじわる', kind: 'attack' },
  { id: 'bill', label: 'せいきゅう書', kind: 'attack' },
  { id: 'stressball', label: 'ストレスだま', kind: 'attack' },
];

/** The card `id` names, or null — total over garbage off the network. */
export function cardById(id: unknown): Card | null {
  if (typeof id !== 'string') return null;
  return CARDS.find((card) => card.id === id) ?? null;
}

/** Attack cards need a target; a solo table has nobody to hit. Total over
 * garbage — anything short of a real 2+ count reads as solo, the same way
 * `handOf` reads a malformed hand as empty. */
export function deckFor(playerCount: number): Card[] {
  if (typeof playerCount === 'number' && Number.isFinite(playerCount) && playerCount >= 2) {
    return CARDS;
  }
  return CARDS.filter((card) => card.kind === 'self');
}

/** A draw in [0,1] → a card from the table-sized deck; clamped like
 * drawEvent, for the same reason. */
export function drawCard(draw: number, playerCount: number): Card {
  const deck = deckFor(playerCount);
  return deck[Math.min(deck.length - 1, Math.floor(draw * deck.length))];
}

/** A hand never holds more than this; a draw over it deals nothing. */
export const HAND_CAP = 3;

/** What a card costs at the shop, escalating with the stage's stakes. */
export function buyPrice(stage: number): number {
  return 100 * (stage + 1);
}

/** What せいきゅう書 moves — the same stage money as the shop. */
export function billAmount(stage: number): number {
  return buyPrice(stage);
}

/** What ストレスだま inflicts. */
export function stressAmount(stage: number): number {
  return 20 * (stage + 1);
}

// The readers below are the `partnerOf` pattern (see romance.ts): a
// document from before cards existed has none of these keys, and garbage
// off the network must read as the empty value, never throw.

/** The player's hand: known-shaped entries only; absent reads as empty. */
export function handOf(player: { cards?: unknown }): string[] {
  const cards = player?.cards;
  if (!Array.isArray(cards)) return [];
  return cards.filter((id): id is string => typeof id === 'string');
}

// Ceiling for rollDelta: legitimate play never exceeds +9 — スピードくつ adds
// +3 per play and a hand never holds more than HAND_CAP (3) of them, so
// three plays in a row is the most a real match could ever mint. A bound
// in the low hundreds leaves generous headroom above that while still
// closing under playCard's own `+ 3` — an accepted rollDelta must stay one
// the reducer can add 3 to and still accept, the same invariant isRenderable
// already holds for seq.
export const MAX_ROLL_DELTA = 100;

/** Pending spin bonus; absent or out of [-MAX_ROLL_DELTA, MAX_ROLL_DELTA]
 * reads as 0, the same way a non-integer does. */
export function rollDeltaOf(player: { rollDelta?: unknown }): number {
  const delta = player?.rollDelta;
  return typeof delta === 'number' && Number.isInteger(delta) && Math.abs(delta) <= MAX_ROLL_DELTA
    ? delta
    : 0;
}

/** Pending forced face; only a real face 1..6 counts. */
export function forcedRollOf(player: { forcedRoll?: unknown }): number | null {
  const face = player?.forcedRoll;
  return typeof face === 'number' && Number.isInteger(face) && face >= 1 && face <= 6 ? face : null;
}

/** Whether おまもり is armed; absent or garbage reads as unarmed. */
export function shieldOf(player: { shield?: unknown }): boolean {
  return player?.shield === true;
}
