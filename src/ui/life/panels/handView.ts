import type { CardKind } from '@aoharu/life-core';
import { type LifeState, ROULETTE_MAX } from '@aoharu/life-core';
import { handPanel, targetOptions } from '../../lifeCards';
import { TYPE, type TypeStep } from '../../typeScale';

export type HandMode = 'hand' | 'target' | 'face';

export type HandAction =
  | { type: 'card'; id: string; kind: CardKind }
  | { type: 'buy' }
  | { type: 'target'; index: number }
  | { type: 'face'; face: number };

export interface HandButton {
  type: 'button';
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: TypeStep;
  live: boolean;
  seat?: number;
  action: HandAction;
}

export type HandItem =
  | { type: 'text'; x: number; y: number; text: string; alpha: number }
  | { type: 'coin'; x: number; y: number }
  | HandButton;

export interface HandView {
  title: string;
  back: string;
  items: HandItem[];
}

const ROW_TOP = -100;
const ROW_HEIGHT = 60;
const SHOP_Y = 100;
const LABEL_X = -140;
const PRICE_X = -114;
const USE_X = 105;
const FACE_COLUMNS = 3;
const TITLES: Record<HandMode, string> = { hand: 'カード', target: 'だれに？', face: 'どの目？' };

function smallButton(y: number, text: string, live: boolean, action: HandAction): HandButton {
  return {
    type: 'button',
    x: USE_X,
    y,
    width: 110,
    height: 44,
    text,
    fontSize: TYPE.label,
    live,
    action,
  };
}

function handList(state: LifeState): HandItem[] {
  const { rows, price, canBuyNow } = handPanel(state);
  return [
    ...rows.flatMap((row, index): HandItem[] => {
      const y = ROW_TOP + index * ROW_HEIGHT;
      return [
        { type: 'text', x: LABEL_X, y, text: row.label, alpha: row.live ? 1 : 0.5 },
        smallButton(y, 'つかう', row.live, { type: 'card', id: row.id, kind: row.kind }),
      ];
    }),
    { type: 'coin', x: LABEL_X, y: SHOP_Y },
    { type: 'text', x: PRICE_X, y: SHOP_Y, text: String(price), alpha: 1 },
    smallButton(SHOP_Y, 'かう', canBuyNow, { type: 'buy' }),
  ];
}

function targetPicker(state: LifeState, seatOf: (player: number) => number): HandItem[] {
  return targetOptions(state).map((option, index) => ({
    type: 'button',
    x: 0,
    y: ROW_TOP + index * ROW_HEIGHT,
    width: 300,
    height: 48,
    text: option.name,
    fontSize: TYPE.label,
    live: true,
    seat: seatOf(option.index),
    action: { type: 'target', index: option.index },
  }));
}

function facePicker(): HandItem[] {
  return Array.from({ length: ROULETTE_MAX }, (_, cell) => ({
    type: 'button',
    x: -100 + (cell % FACE_COLUMNS) * 100,
    y: -80 + Math.floor(cell / FACE_COLUMNS) * 76,
    width: 84,
    height: 60,
    text: String(cell + 1),
    fontSize: TYPE.title,
    live: true,
    action: { type: 'face', face: cell + 1 },
  }));
}

function itemsFor(mode: HandMode, state: LifeState | null, seatOf: (player: number) => number) {
  if (mode === 'face') return facePicker();
  if (state === null) return [];
  return mode === 'target' ? targetPicker(state, seatOf) : handList(state);
}

export function handView(
  mode: HandMode,
  state: LifeState | null,
  seatOf: (player: number) => number,
): HandView {
  return {
    title: TITLES[mode],
    back: mode === 'hand' ? 'とじる' : 'もどる',
    items: itemsFor(mode, state, seatOf),
  };
}
