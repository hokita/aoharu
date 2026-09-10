// The board 人生ゲーム is played on, and the events it can deal out.
// Rebalancing the game is edits to this file and nothing else.
//
// A square does not carry an event — it carries a *tier*, drawn on the board
// as one emoji. Landing on it draws a random event from that tier's pool, so
// the board tells you how lucky you are about to be and nothing more.

import { CARDS } from './cards';
import { type Effects, STAT_KEYS, STAT_LABELS } from './stats';

export const TIERS = ['great', 'good', 'bad', 'terrible'] as const;

export type Tier = (typeof TIERS)[number];

/** Stress at or above this makes luck worse: see `downgradeTier`. */
export const STRESS_LIMIT = 100;

/**
 * Stress at or above this offers やすむ instead of a spin — half the bar
 * `STRESS_LIMIT` sets, so the way out shows up while stress is still on its
 * way to souring your luck rather than only once it already has.
 *
 * That it sits *below* every `restRelief` is what keeps the table moving. A
 * stage only turns over once everyone reaches ゴール, so a table that never
 * spins would never end one — but every legal rest sheds at least this much
 * stress (the relief is larger, and the floor only bites at a stress already
 * this high), and nothing but a *spin* — someone's landing, or a card bought
 * with a spin's winnings — puts stress back. Resting therefore runs a player
 * dry in a handful of turns and hands the button back to ルーレット.
 */
export const REST_STRESS_MIN = STRESS_LIMIT / 2;

/**
 * How much stress one やすむ sheds at `stage`.
 *
 * Scaled per stage for the same reason `stressAmount` (cards.ts) is: the
 * pools' own numbers grow with the years — 高校1年 deals at most +80, 受験 and
 * after deal +150 — so a flat relief would quietly stop being worth the turn
 * it costs. This keeps one rest worth roughly one bad landing throughout.
 */
export function restRelief(stage: number): number {
  return 60 * (stage + 1);
}

/**
 * One step down the TIERS ladder — what landing while stressed does to a
 * square. terrible is already the floor.
 */
export function downgradeTier(tier: Tier): Tier {
  return TIERS[Math.min(TIERS.length - 1, TIERS.indexOf(tier) + 1)];
}

export interface Square {
  /** Drawn on the tile. Only the endpoints have one. */
  label: string;
  /** Which pool this square draws from; null on the endpoints, カードマス, ハートマス and 給料マス. */
  tier: Tier | null;
  /** Landing here deals a card instead of an event. */
  card?: true;
  /** Landing here deals romance instead of an event. */
  heart?: true;
  /**
   * Crossing here pays the walker their job's salary.
   *
   * The one square that fires on *pass* rather than on landing, which is why
   * it is a flag on the square and not a tier: a walk pays for every payday
   * between where it left and where it stopped, and then the square it
   * actually stopped on deals its own event as usual. Only 社会人 carries
   * them — a salary needs a job — and `reduce` holds that rule.
   */
  payday?: true;
}

export interface LifeEvent {
  label: string;
  effects: Effects;
  /**
   * What the same landing does to every *other* player at the table, or
   * absent on the (many) events that touch only whoever landed. Kept in the
   * tier's direction — a lucky square takes from the crowd, an unlucky one
   * pays it back — so the board icon keeps its promise for everyone.
   */
  others?: Effects;
}

const tile = (tier: Tier): Square => ({ label: '', tier });

// カードマス wear an icon rather than a label, the way a tier's chip and
// ハートマス do, so they carry no text of their own.
const cardTile = (): Square => ({ label: '', tier: null, card: true });

// ハートマス wear an icon rather than a label, the way a tier's chip and
// カードマス do: an icon already says what kind of square it is, so a label
// would only repeat it. Only the endpoints still carry text, because they
// mark where a stage begins and ends rather than what a landing deals.
const heartTile = (): Square => ({ label: '', tier: null, heart: true });

// 給料マス wear the お金 icon, for the same reason ハートマス wear theirs: the
// square says what it pays out in, and the amount is the job's, not the
// board's, so no label could name it.
const paydayTile = (): Square => ({ label: '', tier: null, payday: true });

export const STAGE_NAMES = ['高校1年', '高校2年', '高校3年', '大学', '社会人'] as const;

/** Every stage board is exactly this long; lifeLayout's geometry assumes it. */
export const STAGE_LENGTH = 30;
export const GOAL_INDEX = STAGE_LENGTH - 1;

/**
 * One chapter of the life: its own tile layout and its own event pools.
 *
 * The pools escalate stage by stage — 高校1年 deals pocket money, 社会人
 * deals lottery wins and layoffs — which the tests hold as a strict
 * invariant: each stage's best `great` outswings the last's, and its worst
 * `terrible` undercuts it. That is what keeps the late game worth playing
 * when the early stats are already on the board.
 */
export interface Stage {
  name: string;
  board: Square[];
  events: Record<Tier, LifeEvent[]>;
}

const ends = (middle: Square[]): Square[] => [
  { label: 'スタート', tier: null },
  ...middle,
  { label: 'ゴール', tier: null },
];

export const STAGES: Stage[] = [
  {
    name: STAGE_NAMES[0],
    board: ends([
      tile('good'),
      tile('great'),
      tile('bad'),
      cardTile(),
      tile('good'),
      tile('terrible'),
      heartTile(),
      tile('great'),
      tile('bad'),
      tile('good'),
      tile('good'),
      tile('bad'),
      tile('great'),
      tile('good'),
      heartTile(),
      cardTile(),
      tile('terrible'),
      tile('good'),
      tile('bad'),
      tile('good'),
      tile('great'),
      tile('good'),
      heartTile(),
      tile('bad'),
      tile('good'),
      cardTile(),
      tile('good'),
      tile('great'),
    ]),
    events: {
      great: [
        { label: '入学祝いきん', effects: { money: 120, stress: -10 } },
        { label: '部活でレギュラー', effects: { sport: 60, stress: -10 } },
        { label: '初めての親友', effects: { beauty: 30, stress: -40 } },
        { label: '文化祭で大かっさい', effects: { art: 60, money: 10 } },
        { label: 'テストで学年1位', effects: { smart: 80, stress: 10 } },
        { label: 'お年玉が大当たり', effects: { money: 150, stress: -30 } },
        { label: '誕生日会をひらく', effects: { money: 80, stress: -20 }, others: { money: -20 } },
      ],
      good: [
        { label: 'おこづかい', effects: { money: 30 } },
        { label: 'テストで満点', effects: { smart: 25 } },
        { label: '部活で活やく', effects: { sport: 25, stress: 5 } },
        { label: '絵をほめられる', effects: { art: 20 } },
        { label: '新しい髪がた', effects: { beauty: 20, money: -5 } },
        { label: '友だちが増える', effects: { beauty: 10, stress: -10 } },
      ],
      bad: [
        { label: 'さいふを落とす', effects: { money: -40 } },
        { label: '足をくじく', effects: { sport: -25, stress: 10 } },
        { label: '寝ぐせがひどい', effects: { beauty: -20 } },
        { label: '宿題を忘れる', effects: { smart: -15, stress: 10 } },
        { label: '友だちとけんか', effects: { beauty: -5, stress: 30 } },
        { label: '徹夜でゲーム', effects: { smart: -10, stress: 20 } },
      ],
      terrible: [
        { label: '自転車で転ぶ', effects: { sport: -60, money: -50, stress: 30 } },
        { label: '赤点で追試', effects: { smart: -80, stress: 40 } },
        { label: 'インフルエンザ', effects: { sport: -50, smart: -30, stress: 40 } },
        { label: 'スマホをこわす', effects: { money: -120, stress: 40 } },
        { label: '部活で大ケガ', effects: { sport: -100, stress: 80 } },
        {
          label: 'ジュースをおごらされる',
          effects: { money: -60, stress: 20 },
          others: { money: 15, stress: -5 },
        },
      ],
    },
  },
  {
    name: STAGE_NAMES[1],
    board: ends([
      tile('good'),
      tile('great'),
      tile('bad'),
      cardTile(),
      tile('terrible'),
      tile('good'),
      tile('great'),
      tile('bad'),
      heartTile(),
      tile('bad'),
      tile('great'),
      tile('good'),
      tile('terrible'),
      cardTile(),
      tile('bad'),
      tile('great'),
      heartTile(),
      tile('good'),
      tile('terrible'),
      tile('good'),
      tile('great'),
      cardTile(),
      heartTile(),
      tile('bad'),
      tile('good'),
      tile('great'),
      tile('bad'),
      tile('good'),
    ]),
    events: {
      great: [
        { label: '宝くじ当選', effects: { money: 280, stress: -20 } },
        { label: '天才とよばれる', effects: { smart: 70, beauty: 10 } },
        { label: '県大会で優勝', effects: { sport: 90, stress: -20 } },
        { label: '個展が大成功', effects: { art: 65, money: 40 } },
        { label: '生徒会長に当選', effects: { smart: 50, beauty: 30, stress: 10 } },
        {
          label: 'お祝い会をひらいてもらう',
          effects: { money: 120, stress: -30 },
          others: { money: -30 },
        },
      ],
      good: [
        { label: 'アルバイト代', effects: { money: 45, stress: 5 } },
        { label: '実力テストで上位', effects: { smart: 35 } },
        { label: '大会で入賞', effects: { sport: 35, stress: 5 } },
        { label: 'コンクールで佳作', effects: { art: 30 } },
        { label: 'イメチェン成功', effects: { beauty: 30, money: -10 } },
        { label: '温泉りょこう', effects: { stress: -25, money: -15 } },
      ],
      bad: [
        { label: 'さいふを落とす', effects: { money: -60 } },
        { label: 'スランプ', effects: { art: -20, stress: 15 } },
        { label: '徹夜で勉強', effects: { smart: 10, stress: 25 } },
        { label: 'SNSで炎上', effects: { beauty: -30, stress: 30 } },
        { label: '成績が急降下', effects: { smart: -40, stress: 15 } },
        { label: '練習でねんざ', effects: { sport: -40, stress: 10 } },
      ],
      terrible: [
        { label: '全財産をなくす', effects: { money: -250, stress: 50 } },
        { label: '大病をわずらう', effects: { money: -120, sport: -40, stress: 30 } },
        { label: '作品を酷評される', effects: { art: -55, stress: 35 } },
        { label: '停学処分', effects: { smart: -60, beauty: -40, stress: 60 } },
        { label: '大事故にあう', effects: { money: -80, sport: -60, stress: 40 } },
        {
          label: '打ち上げでおごらされる',
          effects: { money: -150, stress: 30 },
          others: { money: 40, stress: -10 },
        },
      ],
    },
  },
  {
    name: STAGE_NAMES[2],
    board: ends([
      tile('bad'),
      tile('good'),
      tile('great'),
      tile('bad'),
      cardTile(),
      tile('terrible'),
      heartTile(),
      tile('great'),
      tile('bad'),
      tile('good'),
      tile('terrible'),
      tile('great'),
      tile('good'),
      tile('bad'),
      cardTile(),
      tile('great'),
      heartTile(),
      tile('good'),
      tile('terrible'),
      tile('good'),
      tile('great'),
      cardTile(),
      heartTile(),
      tile('bad'),
      tile('good'),
      tile('good'),
      tile('bad'),
      tile('great'),
    ]),
    events: {
      great: [
        { label: '難関大に合格', effects: { smart: 300, money: 50, stress: -100 } },
        { label: 'スポーツ推薦をつかむ', effects: { sport: 200, stress: -80 } },
        { label: '芸術コンクール大賞', effects: { art: 250, money: 60 } },
        { label: '模試で全国1位', effects: { smart: 250, stress: 20 } },
        { label: '奨学金を勝ちとる', effects: { money: 200, smart: 60 } },
        { label: '合格祝いをもらう', effects: { money: 180, stress: -40 }, others: { money: -45 } },
      ],
      good: [
        { label: '予備校が楽しい', effects: { smart: 60, stress: 10 } },
        { label: '合格祈願のお守り', effects: { stress: -40, money: -5 } },
        { label: '引退試合で有終の美', effects: { sport: 60, stress: 20 } },
        { label: '卒業文集で人気', effects: { art: 40, beauty: 20 } },
        { label: '面接の練習ばっちり', effects: { smart: 40, beauty: 20 } },
        { label: 'バイトで貯金', effects: { money: 70, stress: 15 } },
      ],
      bad: [
        { label: '願書を出しわすれる', effects: { smart: -50, stress: 40 } },
        { label: '模試でE判定', effects: { smart: -60, stress: 30 } },
        { label: '運動不足になる', effects: { sport: -70 } },
        { label: 'ストレスで肌あれ', effects: { beauty: -50, stress: 30 } },
        { label: '参考書を買いすぎる', effects: { money: -80 } },
        { label: 'プレッシャーで不眠', effects: { smart: -30, stress: 60 } },
      ],
      terrible: [
        { label: '受験に失敗', effects: { smart: -250, stress: 150 } },
        { label: '就活全滅', effects: { money: -100, smart: -150, stress: 150 } },
        { label: '直前でインフルエンザ', effects: { smart: -180, sport: -80, stress: 120 } },
        { label: '学費が払えない', effects: { money: -350, stress: 100 } },
        { label: '燃えつき症候群', effects: { sport: -150, art: -100, stress: 130 } },
        { label: '卒業旅行で大散財', effects: { money: -280, stress: 60 } },
        {
          label: 'カラオケでおごらされる',
          effects: { money: -200, stress: 40 },
          others: { money: 50, stress: -10 },
        },
      ],
    },
  },
  {
    name: STAGE_NAMES[3],
    board: ends([
      tile('good'),
      tile('bad'),
      tile('great'),
      cardTile(),
      tile('terrible'),
      tile('good'),
      tile('bad'),
      tile('great'),
      heartTile(),
      tile('bad'),
      tile('good'),
      tile('terrible'),
      tile('great'),
      tile('bad'),
      cardTile(),
      tile('great'),
      heartTile(),
      tile('good'),
      tile('terrible'),
      tile('good'),
      tile('great'),
      cardTile(),
      heartTile(),
      tile('bad'),
      tile('good'),
      tile('good'),
      tile('great'),
      tile('bad'),
    ]),
    events: {
      great: [
        { label: '首席で表彰される', effects: { smart: 400, money: 120 } },
        { label: '海外留学に選ばれる', effects: { smart: 300, beauty: 150 } },
        { label: 'サークルの伝説になる', effects: { beauty: 250, sport: 150 } },
        { label: '研究が学会で絶賛される', effects: { smart: 350, stress: -100 } },
        { label: '学園祭で主役をやる', effects: { art: 300, beauty: 130 } },
        { label: '起業して当てる', effects: { money: 400, smart: 80 } },
        {
          label: '誕生日を祝ってもらう',
          effects: { money: 220, stress: -60 },
          others: { money: -55 },
        },
      ],
      good: [
        { label: 'バイト代が入る', effects: { money: 90 } },
        { label: 'ゼミで評価される', effects: { smart: 100, stress: 10 } },
        { label: 'サークルで汗を流す', effects: { sport: 90, stress: -20 } },
        { label: '作品を展示する', effects: { art: 95, money: -10 } },
        { label: '自炊がうまくなる', effects: { beauty: 70, money: 20 } },
        { label: '友だちと旅行する', effects: { stress: -100, money: -30 } },
      ],
      bad: [
        { label: '単位を落とす', effects: { smart: -90, stress: 40 } },
        { label: '課題に追われる', effects: { stress: 110 } },
        { label: '昼夜が逆転する', effects: { sport: -80, beauty: -50 } },
        { label: '仕送りが減る', effects: { money: -140 } },
        { label: 'サークルでもめる', effects: { beauty: -40, stress: 90 } },
        { label: 'スランプで描けない', effects: { art: -100, stress: 30 } },
      ],
      terrible: [
        { label: '留年してしまう', effects: { smart: -200, money: -200, stress: 100 } },
        { label: '学費が足りない', effects: { money: -400, stress: 80 } },
        { label: '事故でけがをする', effects: { sport: -280, money: -150, stress: 60 } },
        { label: '詐欺にひっかかる', effects: { money: -350, stress: 130 } },
        { label: '燃えつきる', effects: { art: -200, smart: -150, stress: 130 } },
        {
          label: '新歓でおごらされる',
          effects: { money: -300, stress: 50 },
          others: { money: 75, stress: -15 },
        },
      ],
    },
  },
  {
    name: STAGE_NAMES[4],
    board: ends([
      tile('good'),
      tile('great'),
      tile('bad'),
      tile('terrible'),
      cardTile(),
      paydayTile(),
      tile('bad'),
      heartTile(),
      tile('terrible'),
      tile('good'),
      tile('great'),
      tile('bad'),
      paydayTile(),
      tile('great'),
      heartTile(),
      tile('terrible'),
      tile('good'),
      tile('great'),
      cardTile(),
      tile('good'),
      paydayTile(),
      tile('great'),
      cardTile(),
      heartTile(),
      tile('bad'),
      paydayTile(),
      tile('great'),
      tile('bad'),
    ]),
    events: {
      great: [
        { label: '宝くじで一等', effects: { money: 600, stress: -50 } },
        { label: '大ヒット作を生む', effects: { art: 400, money: 150 } },
        { label: '異例のスピード出世', effects: { money: 300, smart: 150, stress: 50 } },
        { label: 'マラソン完走', effects: { sport: 250, stress: -100 } },
        { label: '資格試験に一発合格', effects: { smart: 300, money: 100 } },
      ],
      good: [
        { label: 'ボーナス支給', effects: { money: 100 } },
        { label: 'プロジェクト成功', effects: { smart: 80, stress: 20 } },
        { label: 'ジム通いが続く', effects: { sport: 80, money: -20 } },
        { label: '趣味の個展をひらく', effects: { art: 90, money: -30 } },
        { label: '温泉で長期休暇', effects: { stress: -80, money: -20 } },
        { label: '後輩に慕われる', effects: { beauty: 60, stress: -20 } },
      ],
      bad: [
        { label: '飲み会続きで散財', effects: { money: -100, stress: 20 } },
        { label: '残業続き', effects: { stress: 100 } },
        { label: '運動不足で体重増', effects: { sport: -80, beauty: -30 } },
        { label: '感性がにぶる', effects: { art: -90 } },
        { label: '上司としょうとつ', effects: { smart: -40, stress: 80 } },
        { label: '家賃が上がる', effects: { money: -110 } },
      ],
      terrible: [
        { label: 'リストラされる', effects: { money: -400, stress: 200 } },
        { label: '投資で大損', effects: { money: -500, stress: 150 } },
        { label: '過労で入院', effects: { sport: -250, money: -200, stress: 150 } },
        { label: '孤独におちいる', effects: { beauty: -250, stress: 300 } },
        { label: '転職に大失敗', effects: { money: -300, smart: -150, stress: 100 } },
        { label: '詐欺にあう', effects: { money: -450, stress: 180 } },
      ],
    },
  },
];

/**
 * The event a landing deals, given a draw in [0, 1).
 *
 * Takes the draw rather than making one: like `rollRoulette`, randomness
 * belongs to whoever mints the action, never to whoever applies it. Clamped
 * because a draw of exactly 1 — impossible from Math.random, possible off the
 * network — would otherwise index past the pool.
 */
export function drawEvent(stage: number, tier: Tier, draw: number): LifeEvent {
  const pool = STAGES[stage].events[tier];
  return pool[Math.min(pool.length - 1, Math.floor(draw * pool.length))];
}

/**
 * The turn banner's line for a table that has stopped moving — 「◯◯が\n
 * とまっています」, drawn once `ui/lifeStall`'s threshold passes.
 *
 * Two lines, and 'が' + suffix on the first, exactly as EXAM_SUFFIX and
 * CHOOSING_SUFFIX are: the three replace one another in the same banner, on
 * the same 14px type, and a fourth shape would make them read as unrelated
 * states rather than three answers to "what is the table waiting on".
 *
 * Deliberately about the board, not the player: this device cannot tell a
 * player who is thinking from one whose phone locked (see STALL_MS), so the
 * line says what is observably true — nothing has moved — rather than
 * accusing anyone of having left.
 */
export const STALLED_SUFFIX = 'が\nとまっています';

/** Every fixed string the game and its menu card draw, outside the events. */
const UI_TEXT =
  '人生ゲームサイコロをふって、ゴールへ' +
  'つぎへ総合ベストもう一度メニューへ開発中あなたゴール！' +
  // The header's 青春 wordmark (LifeScene.ts's buildHeader).
  '青春' +
  // The multiplayer lobby, turn banner and result ranking.
  'プレイヤーをえらぶスタートリセット空使用中のばんかんせん中位せつぞくできません（）' +
  // The spin button's resting/roll phase, and its throw phase.
  'サイコロを振る' +
  'なげる！' +
  // The lobby's line for a finished match nobody has cleared yet.
  'まえのゲームをリセットしてください' +
  // The status panel.
  'ステータスとじる▶' +
  // The 給料マス splash: 「◯◯に\nきゅうりょう」 over the お金 it paid.
  'にきゅうりょう' +
  // The event popup's whose-event header.
  'のイベント' +
  // The popup's stress note, ui/lifeEvent's STRESS_NOTE.
  'ストレスで運がにげた…' +
  // The event popup's crowd line, for an event that touches everyone else.
  'みんな' +
  // The board's own error state: a malformed room the rules could not catch.
  'エラー' +
  // The turn banner's line for a table nothing has moved on in a while.
  STALLED_SUFFIX +
  // The カード button, hand panel and pickers.
  'カードつかうかうまいえらんでだれにどの目？もどる' +
  // The two card splashes: 「◯◯が(カード)をつかった」→(だれ), and the one
  // a spent おまもり draws instead of the landing's event, plus the one a
  // カードマス landing draws instead of an event, and the line a full hand
  // gets in place of that draw.
  'がっをつかった→おまもりはつどうカードをひいたてもちがいっぱい' +
  STAT_KEYS.map((key) => STAT_LABELS[key]).join('') +
  'P+-0123456789';

/**
 * Every character the game can draw, for main.ts's font preload.
 *
 * Derived from the pools rather than written out by hand: Phaser paints text
 * onto canvas, and canvas never reflows when a webfont arrives late, so a
 * label whose Zen Maru Gothic subset was not preloaded keeps the fallback font
 * for the whole session. A hand-written sample would rot the first time
 * anyone edited an event.
 *
 * The tier emoji are deliberately absent: they come from the OS emoji font,
 * which Zen Maru Gothic has nothing to say about.
 */
export const LIFE_GLYPHS =
  STAGES.map(
    (stage) =>
      stage.name +
      stage.board.map((square) => square.label).join('') +
      TIERS.flatMap((tier) => stage.events[tier].map((event) => event.label)).join(''),
  ).join('') +
  CARDS.map((card) => card.label).join('') +
  UI_TEXT;
