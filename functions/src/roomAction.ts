import { SEAT_COUNT } from '@aoharu/life-core';

import { sanitizeName } from './core';
import { isRecord } from './stored';

export type RoomAction =
  | { type: 'create' }
  | { type: 'join'; code: string; seat: number; name: string }
  | { type: 'leave' }
  | { type: 'start' }
  | { type: 'spin' }
  | { type: 'advance' }
  | { type: 'choose'; job: string }
  | { type: 'exam' }
  | { type: 'buy' }
  | { type: 'play'; card: string; target?: number; face?: number }
  | { type: 'rest' }
  | { type: 'skip' }
  | { type: 'reset' };

const BARE: Readonly<Record<string, RoomAction>> = {
  create: { type: 'create' },
  leave: { type: 'leave' },
  start: { type: 'start' },
  spin: { type: 'spin' },
  advance: { type: 'advance' },
  exam: { type: 'exam' },
  buy: { type: 'buy' },
  rest: { type: 'rest' },
  skip: { type: 'skip' },
  reset: { type: 'reset' },
};
const SHORT_TEXT = /^[^/]{1,40}$/;

const isSeat = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) < SEAT_COUNT;
const optionalInt = (value: unknown): value is number | undefined =>
  value === undefined || Number.isInteger(value);
const isShortText = (value: unknown): value is string =>
  typeof value === 'string' && SHORT_TEXT.test(value);

function parseJoin(data: Record<string, unknown>): RoomAction | null {
  const name = sanitizeName(data.name);
  if (!isShortText(data.code) || !isSeat(data.seat) || name === null) return null;
  return { type: 'join', code: data.code, seat: data.seat, name };
}

function parsePlay(data: Record<string, unknown>): RoomAction | null {
  const { card, target, face } = data;
  if (!isShortText(card) || !optionalInt(target) || !optionalInt(face)) return null;
  return {
    type: 'play',
    card,
    ...(target === undefined ? {} : { target }),
    ...(face === undefined ? {} : { face }),
  };
}

export function parseRoomAction(data: unknown): RoomAction | null {
  if (!isRecord(data) || typeof data.type !== 'string') return null;
  if (Object.hasOwn(BARE, data.type)) return BARE[data.type];
  if (data.type === 'join') return parseJoin(data);
  if (data.type === 'play') return parsePlay(data);
  if (data.type === 'choose' && isShortText(data.job)) return { type: 'choose', job: data.job };
  return null;
}
