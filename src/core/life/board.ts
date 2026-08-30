// The board 人生ゲーム is played on: one fixed path, no branches. Rebalancing
// the game is edits to this file and nothing else.

export interface Square {
  label: string;
  /** Change to the player's money on landing, in 万円. 0 just passes time. */
  money: number;
}

/** What every player starts with, in 万円. */
export const START_MONEY = 100;

export const BOARD: Square[] = [
  { label: 'スタート', money: 0 },
  { label: '入学', money: -30 },
  { label: 'かけっこ1位', money: 20 },
  { label: 'おこづかい', money: 10 },
  { label: 'いたずら', money: -20 },
  { label: '部活入部', money: -15 },
  { label: 'テスト満点', money: 30 },
  { label: '文化祭', money: -10 },
  { label: 'アルバイト', money: 40 },
  { label: '大学合格', money: -60 },
  { label: '一人暮らし', money: -25 },
  { label: '資格取得', money: 35 },
  { label: '就職', money: 80 },
  { label: '初任給', money: 50 },
  { label: '引っ越し', money: -40 },
  { label: '昇進', money: 70 },
  { label: '結婚', money: -80 },
  { label: 'マイホーム', money: -120 },
  { label: '子ども誕生', money: -60 },
  { label: '宝くじ当選', money: 300 },
  { label: '転職', money: 90 },
  { label: '世界一周旅行', money: -80 },
  { label: 'ひとやすみ', money: 0 },
  { label: 'ゴール', money: 100 },
];

export const GOAL_INDEX = BOARD.length - 1;

/** Every fixed string the game and its menu card draw, outside the board. */
const UI_TEXT =
  '人生ゲームルーレットをまわして、ゴールへ所持金万円ベスト' +
  'もう一度メニューへ開発中あなたゴール！+-0123456789';

/**
 * Every character the game can draw, for main.ts's font preload.
 *
 * Derived from BOARD rather than written out by hand: Phaser paints text onto
 * canvas, and canvas never reflows when a webfont arrives late, so a label
 * whose DotGothic16 subset was not preloaded keeps the fallback font for the
 * whole session. A hand-written sample would rot the first time anyone edited
 * a square.
 */
export const LIFE_GLYPHS = BOARD.map((square) => square.label).join('') + UI_TEXT;
