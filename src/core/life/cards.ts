export type CardKind = 'self' | 'attack';

export interface Card {
  id: string;
  label: string;
  kind: CardKind;
}

export const CARDS: Card[] = [
  { id: 'boots', label: 'スピードくつ', kind: 'self' },
  { id: 'charm', label: 'おまもり', kind: 'self' },
  { id: 'aim', label: 'ねらいうち', kind: 'self' },
  { id: 'mischief', label: 'いじわる', kind: 'attack' },
  { id: 'bill', label: 'せいきゅう書', kind: 'attack' },
  { id: 'stressball', label: 'ストレスだま', kind: 'attack' },
];

export function cardById(id: unknown): Card | null {
  if (typeof id !== 'string') return null;
  return CARDS.find((card) => card.id === id) ?? null;
}

export function deckFor(playerCount: number): Card[] {
  if (typeof playerCount === 'number' && Number.isFinite(playerCount) && playerCount >= 2) {
    return CARDS;
  }
  return CARDS.filter((card) => card.kind === 'self');
}

export function drawCard(draw: number, playerCount: number): Card {
  const deck = deckFor(playerCount);
  return deck[Math.min(deck.length - 1, Math.floor(draw * deck.length))];
}

export const HAND_CAP = 3;

export function buyPrice(stage: number): number {
  return 100 * (stage + 1);
}

export function billAmount(stage: number): number {
  return buyPrice(stage);
}

export function stressAmount(stage: number): number {
  return 20 * (stage + 1);
}

export function handOf(player: { cards?: unknown }): string[] {
  const cards = player?.cards;
  if (!Array.isArray(cards)) return [];
  return cards.filter((id): id is string => typeof id === 'string');
}

export const MAX_ROLL_DELTA = 100;

export function rollDeltaOf(player: { rollDelta?: unknown }): number {
  const delta = player?.rollDelta;
  return typeof delta === 'number' && Number.isInteger(delta) && Math.abs(delta) <= MAX_ROLL_DELTA
    ? delta
    : 0;
}

export function forcedRollOf(player: { forcedRoll?: unknown }): number | null {
  const face = player?.forcedRoll;
  return typeof face === 'number' && Number.isInteger(face) && face >= 1 && face <= 6 ? face : null;
}

export function shieldOf(player: { shield?: unknown }): boolean {
  return player?.shield === true;
}
