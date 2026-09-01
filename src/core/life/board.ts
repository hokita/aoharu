// The board 人生ゲーム is played on, and the events it can deal out.
// Rebalancing the game is edits to this file and nothing else.
//
// A square does not carry an event — it carries a *tier*, drawn on the board
// as one emoji. Landing on it draws a random event from that tier's pool, so
// the board tells you how lucky you are about to be and nothing more.

import { type Effects, STAT_KEYS, STAT_LABELS } from './stats';

export const TIERS = ['great', 'good', 'bad', 'terrible'] as const;

export type Tier = (typeof TIERS)[number];

export interface Square {
  /** Drawn on the tile. Only the two endpoints have one. */
  label: string;
  /** Which pool this square draws from; null on the endpoints, which deal nothing. */
  tier: Tier | null;
}

export interface LifeEvent {
  label: string;
  effects: Effects;
}

const tile = (tier: Tier): Square => ({ label: '', tier });

export const BOARD: Square[] = [
  { label: 'スタート', tier: null },
  tile('good'),
  tile('great'),
  tile('bad'),
  tile('good'),
  tile('terrible'),
  tile('good'),
  tile('great'),
  tile('bad'),
  tile('good'),
  tile('bad'),
  tile('great'),
  tile('good'),
  tile('terrible'),
  tile('good'),
  tile('bad'),
  tile('great'),
  tile('bad'),
  tile('good'),
  tile('terrible'),
  tile('great'),
  tile('bad'),
  tile('good'),
  { label: 'ゴール', tier: null },
];

export const GOAL_INDEX = BOARD.length - 1;

/**
 * What each tier can deal.
 *
 * The invariant the tests hold this to: every star and thumb-up event
 * improves the score and every thumb-down and skull event worsens it. The
 * icon is the only warning a
 * player gets, so a pool that can contradict it makes the board a liar.
 */
export const EVENTS: Record<Tier, LifeEvent[]> = {
  great: [
    { label: '宝くじ当選', effects: { money: 300, stress: -10 } },
    { label: '大企業に内定', effects: { money: 150, smart: 20, stress: -10 } },
    { label: '個展が大成功', effects: { art: 65, money: 40 } },
    { label: '世界大会で優勝', effects: { sport: 60, smart: 10, stress: -20 } },
    { label: '天才とよばれる', effects: { smart: 70, beauty: 10 } },
    { label: '運命の出会い', effects: { beauty: 50, stress: -30 } },
  ],
  good: [
    { label: 'おこづかい', effects: { money: 30 } },
    { label: 'テストで満点', effects: { smart: 25 } },
    { label: '部活で活やく', effects: { sport: 25, stress: 5 } },
    { label: '絵をほめられる', effects: { art: 20 } },
    { label: '新しい髪がた', effects: { beauty: 20, money: -5 } },
    { label: '温泉りょこう', effects: { stress: -25, money: -15 } },
  ],
  bad: [
    { label: 'さいふを落とす', effects: { money: -40 } },
    { label: '足をくじく', effects: { sport: -25, stress: 10 } },
    { label: 'スランプ', effects: { art: -20, stress: 15 } },
    { label: '友だちとけんか', effects: { beauty: -5, stress: 30 } },
    { label: '寝ぐせがひどい', effects: { beauty: -20 } },
    { label: '徹夜で勉強', effects: { smart: 10, stress: 25 } },
  ],
  terrible: [
    { label: '全財産をなくす', effects: { money: -250, stress: 50 } },
    { label: '大病をわずらう', effects: { money: -120, sport: -40, stress: 30 } },
    { label: '大事故にあう', effects: { money: -80, sport: -60, stress: 40 } },
    { label: '大失恋', effects: { beauty: -40, stress: 60 } },
    { label: '受験に失敗', effects: { smart: -50, stress: 45 } },
    { label: '作品を酷評される', effects: { art: -55, stress: 35 } },
  ],
};

/**
 * The event a landing deals, given a draw in [0, 1).
 *
 * Takes the draw rather than making one: like `rollRoulette`, randomness
 * belongs to whoever mints the action, never to whoever applies it. Clamped
 * because a draw of exactly 1 — impossible from Math.random, possible off the
 * network — would otherwise index past the pool.
 */
export function drawEvent(tier: Tier, draw: number): LifeEvent {
  const pool = EVENTS[tier];
  return pool[Math.min(pool.length - 1, Math.floor(draw * pool.length))];
}

/** Every fixed string the game and its menu card draw, outside the events. */
const UI_TEXT =
  '人生ゲームルーレットをまわして、ゴールへ' +
  'つぎへ総合ベストもう一度メニューへ開発中あなたゴール！' +
  // The multiplayer lobby, turn banner and result ranking.
  'プレイヤーをえらぶスタートリセット空使用中のばんかんせん中位せつぞくできません（）' +
  // The spin button's throw phase.
  'なげる！' +
  // The lobby's line for a finished match nobody has cleared yet.
  'まえのゲームをリセットしてください' +
  // The status panel.
  'ステータスとじる▶' +
  // The event popup's whose-event header.
  'のイベント' +
  // The board's own error state: a malformed room the rules could not catch.
  'エラー' +
  STAT_KEYS.map((key) => STAT_LABELS[key]).join('') +
  'P+-0123456789';

/**
 * Every character the game can draw, for main.ts's font preload.
 *
 * Derived from the pools rather than written out by hand: Phaser paints text
 * onto canvas, and canvas never reflows when a webfont arrives late, so a
 * label whose DotGothic16 subset was not preloaded keeps the fallback font for
 * the whole session. A hand-written sample would rot the first time anyone
 * edited an event.
 *
 * The tier emoji are deliberately absent: they come from the OS emoji font,
 * which DotGothic16 has nothing to say about.
 */
export const LIFE_GLYPHS =
  BOARD.map((square) => square.label).join('') +
  TIERS.flatMap((tier) => EVENTS[tier].map((event) => event.label)).join('') +
  UI_TEXT;
