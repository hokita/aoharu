# 人生ゲーム Stages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The match becomes four 24-tile boards played in sequence — 高校1年, 高校2年, 高校3年, 社会人 — each with its own tile layout and escalating event pools; stats carry across, the room advances together, and the result fires once after 社会人.

**Architecture:** `board.ts` replaces the single `BOARD`/`EVENTS` pair with `STAGES: Stage[]` (4 entries). `LifeState` gains `stage`; the reducer folds the stage advance into the last spin of a stage (`TurnLog.advancedFrom` tells the scene). `isRenderable` and `firestore.rules` grow matching `stage` checks. The scene paints the current stage's tiles into a repaintable container and plays a splash beat on advance.

**Tech Stack:** TypeScript, Phaser 3, Vitest, Firestore (client-authoritative, rules bound shape only).

**Spec:** `docs/superpowers/specs/2026-09-01-life-stages-design.md`

## Global Constraints

- Every stage board is exactly 24 squares (`STAGE_LENGTH`): index 0 labeled `スタート`, index 23 (`GOAL_INDEX`) labeled `ゴール`, both `tier: null`; the 22 between all have a tier.
- Per stage: all four tiers used; great+good tiles outnumber bad+terrible; every great/good event strictly raises `score(applyEffects(START_STATS, effects))`, every bad/terrible event strictly lowers it; `best(great) > best(good)`; `worst(terrible) < worst(bad)`; every event has 1–3 effects; every pool has ≥ 4 events.
- Cross-stage escalation, strict: `best(great)` of stage n+1 > stage n's; `worst(terrible)` of stage n+1 < stage n's.
- Stage advance: only when **every** player has `goal`; resets every player to `position: 0`, `goal: false`, `turn: 0`, bumps `stage`; stats untouched; `finished` only when stage 3 (社会人) ends.
- Randomness stays in the action (`roll`, `draw`); `reduce` stays deterministic and total.
- `isRenderable` stays total and defensive: never throws, whatever comes off the network.
- Run checks with: `npx vitest run <file>` (single file), `npm test` (all), `npm run lint`, `npm run build` (includes `tsc --noEmit`).
- Commit messages follow repo style: `人生ゲーム: <what changed, plain words>`.
- Branch: work on `feat/life-stages`. It builds on `feat/life-dice-throw`; that branch's work must be committed/landed first (the working tree currently carries it uncommitted — do not include those files in stage commits unless the dice work has landed; if it has landed, rebase `feat/life-stages` onto it before starting).

---

### Task 1: Stage data model (`board.ts`)

**Files:**
- Modify: `src/core/life/board.ts`
- Test: `src/__tests__/lifeBoard.test.ts` (rewrite board/events/glyphs describes)
- Modify: `src/__tests__/lifeLayout.test.ts:3` (imports `BOARD` only to iterate 24 indices)
- Leave alone: `src/ui/lifeTheme.ts`, `src/ui/lifeTextures.ts`, `src/__tests__/lifeTheme.test.ts` (they import `Tier`/`TIERS`, which survive), `src/main.ts` (imports `LIFE_GLYPHS`, name survives).

**Interfaces:**
- Consumes: `Effects`, `STAT_KEYS`, `STAT_LABELS` from `./stats` (unchanged).
- Produces (later tasks rely on these exact names):
  - `STAGE_NAMES: readonly ['高校1年', '高校2年', '高校3年', '社会人']`
  - `interface Stage { name: string; board: Square[]; events: Record<Tier, LifeEvent[]> }`
  - `STAGES: Stage[]` (length 4)
  - `STAGE_LENGTH = 24`, `GOAL_INDEX = STAGE_LENGTH - 1`
  - `drawEvent(stage: number, tier: Tier, draw: number): LifeEvent`
  - `TIERS`, `Tier`, `Square`, `LifeEvent`, `LIFE_GLYPHS` unchanged in name.
  - **Removed exports:** `BOARD`, `EVENTS`. (`src/core/life/state.ts` and `src/scenes/LifeScene.ts` still import them — they are fixed in Tasks 2 and 4. Until then `npm run build` fails; per-file vitest runs for this task's files must pass.)

- [ ] **Step 1: Rewrite the board/events/glyph tests to speak stages**

Replace the whole of `src/__tests__/lifeBoard.test.ts` with:

```ts
import { describe, expect, it } from 'vitest';
import {
  drawEvent,
  GOAL_INDEX,
  LIFE_GLYPHS,
  STAGE_LENGTH,
  STAGE_NAMES,
  STAGES,
  TIERS,
  type Stage,
  type Tier,
} from '../core/life/board';
import { applyEffects, START_STATS, STAT_KEYS, STAT_LABELS, score } from '../core/life/stats';
import { spinControl } from '../ui/lifeDice';

const stageCases = STAGES.map((stage, index) => [stage.name, stage, index] as const);

const tiersOf = (stage: Stage): Tier[] =>
  stage.board.flatMap((square) => (square.tier ? [square.tier] : []));

/** The best/worst score swing a tier's pool can deal, from the starting stats. */
const swing = (stage: Stage, tier: Tier, pick: (values: number[]) => number): number =>
  pick(
    stage.events[tier].map(
      (event) => score(applyEffects(START_STATS, event.effects)) - score(START_STATS),
    ),
  );
const best = (stage: Stage, tier: Tier): number => swing(stage, tier, (v) => Math.max(...v));
const worst = (stage: Stage, tier: Tier): number => swing(stage, tier, (v) => Math.min(...v));

describe('STAGES', () => {
  it('is the four stages of a life, in order', () => {
    expect(STAGES.map((stage) => stage.name)).toEqual([...STAGE_NAMES]);
    expect(STAGE_NAMES).toEqual(['高校1年', '高校2年', '高校3年', '社会人']);
  });

  describe.each(stageCases)('%s board', (_name, stage) => {
    it('runs from スタート to ゴール over 24 squares', () => {
      expect(stage.board).toHaveLength(STAGE_LENGTH);
      expect(stage.board[0].label).toBe('スタート');
      expect(stage.board[GOAL_INDEX].label).toBe('ゴール');
    });

    // The two endpoints are where a stage begins and ends; drawing an event
    // on either would fire a popup nobody asked for, before the first spin
    // or over the stage advance.
    it('leaves the endpoints eventless and gives every other square a tier', () => {
      expect(stage.board[0].tier).toBeNull();
      expect(stage.board[GOAL_INDEX].tier).toBeNull();
      expect(tiersOf(stage)).toHaveLength(STAGE_LENGTH - 2);
    });

    it('labels only the endpoints — the rest are read from their tier icon', () => {
      expect(stage.board.filter((square) => square.label.length > 0)).toHaveLength(2);
    });

    it('uses all four tiers', () => {
      expect([...new Set(tiersOf(stage))].sort()).toEqual([...TIERS].sort());
    });

    // Not a taste check: a board weighted toward its bad tiers can never pay
    // for itself over enough landings, no matter how the roulette falls.
    it('lands on a good square more often than a bad one', () => {
      const tiers = tiersOf(stage);
      const good = tiers.filter((tier) => tier === 'great' || tier === 'good').length;

      expect(good).toBeGreaterThan(tiers.length - good);
    });
  });

  describe.each(stageCases)('%s events', (_name, stage) => {
    it.each(TIERS.map((tier) => [tier]))('gives %s several events to draw from', (tier) => {
      expect(stage.events[tier].length).toBeGreaterThanOrEqual(4);
    });

    it.each(TIERS.map((tier) => [tier]))('labels every %s event and has it change something', (tier) => {
      for (const event of stage.events[tier]) {
        expect(event.label.length).toBeGreaterThan(0);
        expect(Object.keys(event.effects).length).toBeGreaterThan(0);
      }
    });

    // What the tier icon promises. A star that can cost you the run, or a
    // skull that can win it, makes the board's only signal a lie.
    it.each([['great'], ['good']] as const)('only helps on a %s square', (tier) => {
      for (const event of stage.events[tier]) {
        expect(score(applyEffects(START_STATS, event.effects))).toBeGreaterThan(score(START_STATS));
      }
    });

    it.each([['bad'], ['terrible']] as const)('only hurts on a %s square', (tier) => {
      for (const event of stage.events[tier]) {
        expect(score(applyEffects(START_STATS, event.effects))).toBeLessThan(score(START_STATS));
      }
    });

    // A balance guard: an event that moves more than half the stats at once
    // is one the player cannot read the shape of.
    it.each(TIERS.map((tier) => [tier]))('keeps every %s event to three effects', (tier) => {
      for (const event of stage.events[tier]) {
        expect(Object.keys(event.effects).length).toBeLessThanOrEqual(3);
      }
    });

    it('swings harder at the extremes than in the middle', () => {
      expect(best(stage, 'great')).toBeGreaterThan(best(stage, 'good'));
      expect(worst(stage, 'terrible')).toBeLessThan(worst(stage, 'bad'));
    });
  });

  // The stakes of a life go up as it goes on: 社会人's board must be able to
  // out-pay and out-punish 高校1年's, or the late game stops mattering.
  it('escalates the stakes stage by stage', () => {
    for (let n = 0; n + 1 < STAGES.length; n++) {
      expect(best(STAGES[n + 1], 'great')).toBeGreaterThan(best(STAGES[n], 'great'));
      expect(worst(STAGES[n + 1], 'terrible')).toBeLessThan(worst(STAGES[n], 'terrible'));
    }
  });
});

describe('drawEvent', () => {
  it('picks the first event at the bottom of the range', () => {
    expect(drawEvent(0, 'good', 0)).toBe(STAGES[0].events.good[0]);
  });

  it('picks the last event at the top of the range', () => {
    const pool = STAGES[0].events.good;
    expect(drawEvent(0, 'good', 0.999999)).toBe(pool[pool.length - 1]);
  });

  // Math.random() never returns 1, but a draw off the network might.
  it('stays inside the pool for a draw of exactly 1', () => {
    const pool = STAGES[0].events.good;
    expect(drawEvent(0, 'good', 1)).toBe(pool[pool.length - 1]);
  });

  it('draws from the stage it is given, not always the first', () => {
    expect(drawEvent(3, 'great', 0)).toBe(STAGES[3].events.great[0]);
  });

  it('reaches every event in the pool', () => {
    const pool = STAGES[1].events.terrible;
    const drawn = new Set(pool.map((_, i) => drawEvent(1, 'terrible', (i + 0.5) / pool.length)));

    expect(drawn.size).toBe(pool.length);
  });
});

describe('LIFE_GLYPHS', () => {
  // Canvas text never reflows, so a character missing from the preload sample
  // renders in the fallback font for the whole session.
  it('covers every character of every stage’s event labels', () => {
    const labels = STAGES.flatMap((stage) =>
      TIERS.flatMap((tier) => stage.events[tier].map((event) => event.label)),
    ).join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers the endpoint labels and the stage names', () => {
    const labels =
      STAGES.map((stage) => stage.board.map((square) => square.label).join('')).join('') +
      STAGE_NAMES.join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers every stat label', () => {
    const labels = STAT_KEYS.map((key) => STAT_LABELS[key]).join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers every spin button label', () => {
    const labels = (['disabled', 'roll', 'throw'] as const)
      .map((mode) => spinControl(mode).label)
      .join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers the digits and signs the panels draw', () => {
    const missing = [...'0123456789+-'].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers the lobby and multiplayer copy', () => {
    const copy =
      'プレイヤーをえらぶスタートリセット空あなた使用中' +
      'のばんかんせん中位せつぞくできませんP1P2P3P4' +
      'まえのゲームをリセットしてください' +
      'エラー';
    const missing = [...new Set(copy)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
});
```

Also in `src/__tests__/lifeLayout.test.ts`: change line 3 from
`import { BOARD } from '../core/life/board';` to
`import { STAGE_LENGTH } from '../core/life/board';` and change the one loop that uses it —

```ts
  it('keeps every square on the canvas', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      const { x, y } = tileCenter(index);

      expect(x - TILE_SIZE / 2).toBeGreaterThanOrEqual(0);
      expect(x + TILE_SIZE / 2).toBeLessThanOrEqual(WIDTH);
      expect(y - TILE_SIZE / 2).toBeGreaterThanOrEqual(0);
      expect(y + TILE_SIZE / 2).toBeLessThanOrEqual(HEIGHT);
    }
  });
```

- [ ] **Step 2: Run the rewritten tests to verify they fail**

Run: `npx vitest run src/__tests__/lifeBoard.test.ts src/__tests__/lifeLayout.test.ts`
Expected: FAIL — `board.ts` has no export named `STAGES`/`STAGE_LENGTH`/`STAGE_NAMES`.

- [ ] **Step 3: Rewrite `src/core/life/board.ts`**

Keep the file's opening comment, `TIERS`, `Tier`, `Square`, `LifeEvent`, and the `tile` helper as they are. Replace `BOARD`, `GOAL_INDEX`, `EVENTS`, `drawEvent`, and `LIFE_GLYPHS` with the following (the `UI_TEXT` const keeps its current value — but see the note at the end of this step):

```ts
export const STAGE_NAMES = ['高校1年', '高校2年', '高校3年', '社会人'] as const;

/** Every stage board is exactly this long; lifeLayout's geometry assumes it. */
export const STAGE_LENGTH = 24;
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
      tile('good'), tile('great'), tile('bad'), tile('good'), tile('good'),
      tile('terrible'), tile('good'), tile('great'), tile('bad'), tile('good'),
      tile('bad'), tile('good'), tile('great'), tile('good'), tile('bad'),
      tile('good'), tile('terrible'), tile('good'), tile('bad'), tile('good'),
      tile('great'), tile('good'),
    ]),
    events: {
      great: [
        { label: '入学祝いきん', effects: { money: 120, stress: -10 } },
        { label: '部活でレギュラー', effects: { sport: 60, stress: -10 } },
        { label: '初めての親友', effects: { beauty: 30, stress: -40 } },
        { label: '文化祭で大かっさい', effects: { art: 60, money: 10 } },
        { label: 'テストで学年1位', effects: { smart: 80, stress: 10 } },
        { label: 'お年玉が大当たり', effects: { money: 150, stress: -30 } },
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
        { label: '初恋やぶれる', effects: { beauty: -40, stress: 60 } },
        { label: '部活で大ケガ', effects: { sport: -100, stress: 80 } },
      ],
    },
  },
  {
    name: STAGE_NAMES[1],
    board: ends([
      tile('good'), tile('great'), tile('bad'), tile('good'), tile('terrible'),
      tile('good'), tile('great'), tile('bad'), tile('good'), tile('bad'),
      tile('great'), tile('good'), tile('terrible'), tile('good'), tile('bad'),
      tile('great'), tile('bad'), tile('good'), tile('terrible'), tile('great'),
      tile('bad'), tile('good'),
    ]),
    events: {
      great: [
        { label: '宝くじ当選', effects: { money: 280, stress: -20 } },
        { label: '天才とよばれる', effects: { smart: 70, beauty: 10 } },
        { label: '運命の出会い', effects: { beauty: 50, stress: -30 } },
        { label: '県大会で優勝', effects: { sport: 90, stress: -20 } },
        { label: '個展が大成功', effects: { art: 65, money: 40 } },
        { label: '生徒会長に当選', effects: { smart: 50, beauty: 30, stress: 10 } },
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
        { label: '大失恋', effects: { beauty: -40, stress: 60 } },
        { label: '作品を酷評される', effects: { art: -55, stress: 35 } },
        { label: '停学処分', effects: { smart: -60, beauty: -40, stress: 60 } },
        { label: '大事故にあう', effects: { money: -80, sport: -60, stress: 40 } },
      ],
    },
  },
  {
    name: STAGE_NAMES[2],
    board: ends([
      tile('bad'), tile('good'), tile('great'), tile('bad'), tile('good'),
      tile('terrible'), tile('good'), tile('great'), tile('bad'), tile('good'),
      tile('terrible'), tile('great'), tile('good'), tile('bad'), tile('good'),
      tile('great'), tile('bad'), tile('good'), tile('terrible'), tile('good'),
      tile('bad'), tile('great'),
    ]),
    events: {
      great: [
        { label: '難関大に合格', effects: { smart: 300, money: 50, stress: -100 } },
        { label: 'スポーツ推薦をつかむ', effects: { sport: 200, stress: -80 } },
        { label: '芸術コンクール大賞', effects: { art: 250, money: 60 } },
        { label: '模試で全国1位', effects: { smart: 250, stress: 20 } },
        { label: '卒業式で告白される', effects: { beauty: 150, stress: -80 } },
        { label: '奨学金を勝ちとる', effects: { money: 200, smart: 60 } },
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
      ],
    },
  },
  {
    name: STAGE_NAMES[3],
    board: ends([
      tile('good'), tile('great'), tile('bad'), tile('terrible'), tile('good'),
      tile('great'), tile('bad'), tile('good'), tile('terrible'), tile('great'),
      tile('bad'), tile('good'), tile('great'), tile('bad'), tile('terrible'),
      tile('good'), tile('great'), tile('bad'), tile('good'), tile('terrible'),
      tile('great'), tile('bad'),
    ]),
    events: {
      great: [
        { label: '宝くじで一等', effects: { money: 600, stress: -50 } },
        { label: '大ヒット作を生む', effects: { art: 400, money: 150 } },
        { label: '異例のスピード出世', effects: { money: 300, smart: 150, stress: 50 } },
        { label: '運命の人と結婚', effects: { beauty: 300, stress: -150 } },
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
        { label: '大切な人と別れる', effects: { beauty: -250, stress: 300 } },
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
```

And replace `LIFE_GLYPHS`'s derivation (keep its comment):

```ts
export const LIFE_GLYPHS =
  STAGES.map(
    (stage) =>
      stage.name +
      stage.board.map((square) => square.label).join('') +
      TIERS.flatMap((tier) => stage.events[tier].map((event) => event.label)).join(''),
  ).join('') + UI_TEXT;
```

Note the swing math these pools were written to (per stage, from START_STATS): best great / best good / worst bad / worst terrible = 高1: +180/+30/−40/−180 · 高2: +300/+40/−60/−300 · 高3: +450/+60/−90/−450 · 社会人: +650/+100/−120/−650. If a later edit changes any number, the tests in Step 1 are the guard.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/__tests__/lifeBoard.test.ts src/__tests__/lifeLayout.test.ts src/__tests__/lifeTheme.test.ts`
Expected: PASS. (`npm run build` still fails — `state.ts`/`LifeScene.ts` import `BOARD`; Tasks 2 and 4 fix them.)

- [ ] **Step 5: Commit**

```bash
git add src/core/life/board.ts src/__tests__/lifeBoard.test.ts src/__tests__/lifeLayout.test.ts
git commit -m "人生ゲーム: four stage boards with escalating event pools"
```

---

### Task 2: Stage advance in the reducer (`state.ts`)

**Files:**
- Modify: `src/core/life/state.ts`
- Test: `src/__tests__/lifeState.test.ts`

**Interfaces:**
- Consumes: `STAGES`, `drawEvent(stage, tier, draw)`, `GOAL_INDEX` from `./board` (Task 1).
- Produces:
  - `LifeState` gains `stage: number` (0..3).
  - `TurnLog` gains `advancedFrom: number | null` — the stage index that just ended, or null.
  - `createLife` starts at `stage: 0`; every `TurnLog` minted by `reduce` carries `advancedFrom`.

- [ ] **Step 1: Update and extend the reducer tests**

In `src/__tests__/lifeState.test.ts`:

Change the import on line 3 to:

```ts
import { drawEvent, GOAL_INDEX, STAGES } from '../core/life/board';
```

Replace every `BOARD[n].tier` lookup with `STAGES[0].board[n].tier`, and every `drawEvent(tier, x)` call with `drawEvent(0, tier, x)` (they all act on a fresh stage-0 state).

Update the `createLife` expectation to include the stage:

```ts
    expect(state.turn).toBe(0);
    expect(state.stage).toBe(0);
    expect(state.last).toBeNull();
    expect(state.finished).toBe(false);
```

Update the `records what happened` expectation's object to include `advancedFrom: null`:

```ts
    expect(state.last).toEqual({
      player: 0,
      roll: 2,
      from: 0,
      to: 2,
      event: drawEvent(0, tier, 0.1),
      advancedFrom: null,
    });
```

Rewrite the old `clamps at the goal rather than running off the board` test — reaching the goal now advances the stage rather than finishing — and replace the old finished-in-one-board assumptions (`spinTimes(..., 6, 4)` reaching `finished`) with a stage-aware helper and these tests:

```ts
/** Walks a fresh single-player game to the end of `stages` stages (4 spins of 6 each). */
function throughStages(stages: number): LifeState {
  return spinTimes(createLife(['あなた']), 6, 4 * stages);
}

describe('stages', () => {
  it('clamps at the goal rather than running off the board', () => {
    // 3 spins of 6 reach square 18; the 4th would overshoot 23 and clamps.
    const atGoalSpin = spinTimes(createLife(['あなた']), 6, 4);

    expect(atGoalSpin.last?.to).toBe(GOAL_INDEX);
  });

  it('advances a full room to the next stage with everything reset but the stats', () => {
    const advanced = throughStages(1);

    expect(advanced.stage).toBe(1);
    expect(advanced.finished).toBe(false);
    expect(advanced.turn).toBe(0);
    expect(advanced.players[0].position).toBe(0);
    expect(advanced.players[0].goal).toBe(false);
    expect(advanced.last?.advancedFrom).toBe(0);
    // Stats survive the advance: three tiered landings happened on the way.
    expect(advanced.players[0].stats).not.toEqual(START_STATS);
  });

  it('waits at the goal until every player arrives', () => {
    // a walks to the goal; b crawls. Until b lands on ゴール, no advance.
    let state = createLife(['a', 'b']);
    for (let i = 0; i < 4; i++) {
      state = spin(state, 6); // a
      if (!state.finished && state.turn === 1) state = spin(state, 1); // b
    }

    expect(state.players[0].goal).toBe(true);
    expect(state.stage).toBe(0);
    expect(state.last?.advancedFrom).toBeNull();
    expect(state.turn).toBe(1); // a is parked on ゴール and gets skipped
  });

  it('draws events from the current stage’s pools', () => {
    const inStageTwo = spin(throughStages(1), 2, 0.9);
    const tier = STAGES[1].board[2].tier;
    if (!tier) throw new Error('stage 1 square 2 is expected to have a tier');

    expect(inStageTwo.last?.event).toBe(drawEvent(1, tier, 0.9));
  });

  it('finishes only after 社会人, not before', () => {
    expect(throughStages(3).finished).toBe(false);
    expect(throughStages(3).stage).toBe(3);

    const done = throughStages(4);
    expect(done.finished).toBe(true);
    expect(done.stage).toBe(3);
    expect(done.players[0].goal).toBe(true);
  });
});
```

Also update the existing `ignores a spin once everyone has finished` test to use the full run:

```ts
  it('ignores a spin once everyone has finished', () => {
    const finished = throughStages(4);

    expect(spin(finished, 6)).toBe(finished);
  });
```

(The existing `skips a player who has already reached the goal` test operates within stage 0 and needs only its `finished` expectations left as they are — within one stage nothing changed. If it asserted `finished: true` after everyone reached the goal, change that assertion to `stage: 1`.)

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/__tests__/lifeState.test.ts`
Expected: FAIL — `state.ts` still imports `BOARD`, `stage`/`advancedFrom` missing.

- [ ] **Step 3: Implement in `src/core/life/state.ts`**

Change the import:

```ts
import { drawEvent, GOAL_INDEX, STAGES, type LifeEvent } from './board';
```

Add to `Player`'s doc comment context — `position` is now an index into the current stage's board (update the comment: `/** Index into the current stage's board. */`).

Extend the interfaces:

```ts
export interface TurnLog {
  /** Index into `players` of whoever moved. */
  player: number;
  roll: number;
  from: number;
  to: number;
  /** The event drawn on landing, or null on a square with no tier. */
  event: LifeEvent | null;
  /**
   * The stage this spin closed out, or null. Positions are already reset by
   * the time the scene reads this log, so without it the advance is
   * indistinguishable from an ordinary landing on ゴール.
   */
  advancedFrom: number | null;
}

export interface LifeState {
  players: Player[];
  /** Index into `players` of whoever acts next. */
  turn: number;
  /** Index into STAGES: which of the four boards is being walked. */
  stage: number;
  last: TurnLog | null;
  finished: boolean;
}
```

`createLife` returns `{ players, turn: 0, stage: 0, last: null, finished: false }` (players mapping unchanged).

Rewrite the tail of `reduce`:

```ts
  const index = state.turn;
  const player = state.players[index];
  const to = Math.min(player.position + action.roll, GOAL_INDEX);
  // The event comes off the square landed *on*, so it cannot be drawn before
  // the move is resolved — which is why the action carries a raw draw rather
  // than an event the caller picked.
  const square = STAGES[state.stage].board[to];
  const event = square.tier ? drawEvent(state.stage, square.tier, action.draw) : null;
  const moved: Player = {
    ...player,
    position: to,
    stats: event ? applyEffects(player.stats, event.effects) : player.stats,
    goal: to === GOAL_INDEX,
  };
  let players = state.players.map((p, i) => (i === index ? moved : p));

  // The stage turns over only when the *last* player reaches ゴール — early
  // finishers park there and get skipped by nextTurn until then. On the
  // final stage there is nothing to advance into: the match ends instead.
  const allGoal = players.every((p) => p.goal);
  const advance = allGoal && state.stage < STAGES.length - 1;
  if (advance) {
    players = players.map((p) => ({ ...p, position: 0, goal: false }));
  }

  return {
    players,
    stage: advance ? state.stage + 1 : state.stage,
    // Player 0 opens every stage; mid-stage the turn passes as before.
    turn: advance ? 0 : nextTurn(players, index),
    last: {
      player: index,
      roll: action.roll,
      from: player.position,
      to,
      event,
      advancedFrom: advance ? state.stage : null,
    },
    finished: allGoal && state.stage === STAGES.length - 1,
  };
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/__tests__/lifeState.test.ts src/__tests__/lifeBoard.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/life/state.ts src/__tests__/lifeState.test.ts
git commit -m "人生ゲーム: the reducer walks four stages, advancing when the room is all in"
```

---

### Task 3: Validation — `isRenderable` and the Firestore rules

**Files:**
- Modify: `src/core/life/room.ts`
- Modify: `firestore.rules`
- Test: `src/__tests__/lifeRoom.test.ts`

**Interfaces:**
- Consumes: `STAGES`, `GOAL_INDEX` from `./board`; `LifeState` with `stage`, `TurnLog` with `advancedFrom` (Task 2).
- Produces: `isRenderable` additionally rejects a state whose `stage` is missing/non-integer/out of `0..STAGES.length-1`, and a `last` whose `advancedFrom` is neither null nor an integer in that range. No signature changes.

- [ ] **Step 1: Extend the room tests**

In `src/__tests__/lifeRoom.test.ts`, the fixtures need the new fields. Update `stateWith`:

```ts
function stateWith(...players: Player[]): LifeState {
  return { players, turn: 0, stage: 0, last: null, finished: false };
}
```

and `lastLike`'s base object gains `advancedFrom: null`:

```ts
  return {
    player: 0,
    roll: 1,
    from: 0,
    to: 0,
    event: null,
    advancedFrom: null,
    ...overrides,
  } as unknown as LifeState['last'];
```

Add to the `isRenderable` describe (using the existing `playing` helper; follow the file's established `{ ...room, state: { ...state, ... } }` mutation style):

```ts
  it.each([
    ['missing', undefined],
    ['null', null],
    ['a string', '2'],
    ['fractional', 1.5],
    ['negative', -1],
    ['past the last stage', 4],
  ])('rejects a state whose stage is %s', (_what, stage) => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), stage } as unknown as LifeState;

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('accepts every real stage index', () => {
    const room = playing([0, 'cid-a']);
    for (let stage = 0; stage < 4; stage++) {
      const state = { ...(room.state as LifeState), stage };

      expect(isRenderable({ ...room, state })).toBe(true);
    }
  });

  it.each([
    ['missing', undefined],
    ['a string', '0'],
    ['fractional', 0.5],
    ['negative', -1],
    ['past the last stage', 4],
  ])('rejects a last whose advancedFrom is %s', (_what, advancedFrom) => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: lastLike({ advancedFrom }) };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('accepts a last that just advanced a stage', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: lastLike({ advancedFrom: 0 }) };

    expect(isRenderable({ ...room, state })).toBe(true);
  });
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/__tests__/lifeRoom.test.ts`
Expected: FAIL — the stage/advancedFrom rejection tests fail (isRenderable does not check them yet).

- [ ] **Step 3: Implement**

In `src/core/life/room.ts`, change the board import (line 10) to:

```ts
import { GOAL_INDEX, STAGES } from './board';
```

In `isRenderable`, directly after the `turn` checks (after `if (turn < 0 || turn >= players.length) return false;`), add:

```ts
  // Which of the four boards the room is walking. Bounded like `position`:
  // the scene indexes STAGES with it on every paint, and a document written
  // before stages existed has no such field at all — that room lands on the
  // error state, where リセット recovers it.
  const stage = (state as { stage?: unknown }).stage;
  if (typeof stage !== 'number' || !Number.isInteger(stage)) return false;
  if (stage < 0 || stage >= STAGES.length) return false;
```

In the `last` block, after the `if (l.to < l.from) return false;` check, add:

```ts
    // The scene sequences the stage-advance splash off this field, so it
    // gets the same scrutiny as the rest of the log.
    const advancedFrom = (l as { advancedFrom?: unknown }).advancedFrom;
    if (advancedFrom !== null) {
      if (
        typeof advancedFrom !== 'number' ||
        !Number.isInteger(advancedFrom) ||
        advancedFrom < 0 ||
        advancedFrom >= STAGES.length
      ) {
        return false;
      }
    }
```

(Add `advancedFrom?: unknown;` to the `l` destructuring type alongside `event?: unknown` — or cast inline as shown.)

In `firestore.rules`, extend the playing-state clause (lines 46–60): the `hasAll` list gains `'stage'` and an `is int` check joins the others:

```
          && (request.resource.data.phase == 'playing'
              ? request.resource.data.state.keys().hasAll(
                  ['players', 'turn', 'stage', 'last', 'finished'])
                && request.resource.data.state.players is list
                ...
                && request.resource.data.state.turn is int
                && request.resource.data.state.stage is int
                && request.resource.data.state.finished is bool
```

(`...` = the existing lines, unchanged. Rules cannot bound `stage`'s range any more than they can iterate players — that gap is exactly what `isRenderable` covers, per the comment already in the file.)

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/__tests__/lifeRoom.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/life/room.ts firestore.rules src/__tests__/lifeRoom.test.ts
git commit -m "人生ゲーム: the room document carries its stage, and both validators check it"
```

---

### Task 4: The scene — repaintable board, stage label, advance splash

**Files:**
- Modify: `src/scenes/LifeScene.ts`

**Interfaces:**
- Consumes: `STAGES`, `STAGE_NAMES`, `STAGE_LENGTH`, `GOAL_INDEX`, `Tier` from `../core/life/board`; `TurnLog.advancedFrom`, `LifeState.stage` (Task 2).
- Produces: no exports — this is the leaf. Phaser scenes have no unit tests in this repo; Task 5 verifies in the browser harness.

- [ ] **Step 1: Imports and constants**

Line 5 becomes:

```ts
import { GOAL_INDEX, STAGE_LENGTH, STAGE_NAMES, STAGES, type Tier } from '../core/life/board';
```

Near the other timing constants (around `HOP_DURATION`), add:

```ts
/** Where the stage name sits, in the band between the stat HUD and TURN_Y. */
const STAGE_LABEL_Y = 124;
/** How long the stage splash holds before the new board fades in under it. */
const STAGE_SPLASH_HOLD = 900;
/** Tokens glide back to スタート under the splash in this long. */
const STAGE_RETURN_DURATION = 300;
```

- [ ] **Step 2: Split `drawBoard` into chrome and a repaintable stage layer**

Add fields next to `tokens`:

```ts
  private boardLayer!: Phaser.GameObjects.Container;
  /** Which stage boardLayer currently shows; -1 before the first paint. */
  private drawnStage = -1;
  private stageText!: Phaser.GameObjects.Text;
```

Replace `drawBoard()` with two methods. `drawBoardChrome` keeps the ribbon/rounding/arrows/goal-glow code exactly as it is today, but every `BOARD.length` becomes `STAGE_LENGTH` (the loops are pure geometry — `tileCenter`, `connectorCenter`, `connectorAngle` never read the squares). `paintStage` owns the per-stage tiles:

```ts
  /**
   * Everything about the board that is the same on every stage: the snake
   * ribbon, the direction arrows, and the breathing ゴール glow. Drawn once;
   * only the tiles above it change when the stage turns over.
   */
  private drawBoardChrome(): void {
    // ... current drawBoard body up to (and including) the goal-glow tween,
    // with BOARD.length -> STAGE_LENGTH ...
  }

  /**
   * The current stage's tiles, into a container created right after the
   * chrome so a mid-match repaint keeps them under the tokens. removeAll(true)
   * rather than a rebuild-in-place: 22 images is nothing, and reusing them
   * would trade this method's one invariant (the layer always shows exactly
   * `stage`) for bookkeeping.
   */
  private paintStage(stage: number): void {
    if (this.drawnStage === stage) return;
    this.drawnStage = stage;
    this.boardLayer.removeAll(true);

    STAGES[stage].board.forEach((square, index) => {
      const { x, y } = tileCenter(index);

      this.boardLayer.add(
        this.add.image(x, y, tileTexture(square.tier ?? (index === 0 ? 'start' : 'goal'))),
      );
      if (square.tier) {
        this.boardLayer.add(this.add.circle(x, y, 21, TIER_THEME[square.tier].badge, 1));
        this.boardLayer.add(
          this.add
            .image(x, y, TIER_THEME[square.tier].icon)
            .setDisplaySize(28, 28)
            .setTint(TIER_THEME[square.tier].iconTint),
        );
      } else {
        this.boardLayer.add(
          this.add
            .text(x, y, square.label, {
              ...TEXT_STYLE,
              fontSize: '13px',
              align: 'center',
              wordWrap: { width: 64 },
            })
            .setOrigin(0.5),
        );
      }
    });
  }
```

In `create()`, where `this.drawBoard()` was called, put (in this order, so the layer sits above the chrome and below everything created after):

```ts
    this.drawBoardChrome();
    this.boardLayer = this.add.container(0, 0);
    this.paintStage(0);
    this.stageText = this.add
      .text(WIDTH / 2, STAGE_LABEL_Y, STAGE_NAMES[0], { ...TEXT_STYLE, fontSize: '15px', color: DIM })
      .setOrigin(0.5);
```

- [ ] **Step 3: Render the stage with every whole-state render**

Add a method next to `renderTurn`:

```ts
  /** The board and its heading match state.stage; a no-op when they already do. */
  private renderStage(state: LifeState): void {
    this.paintStage(state.stage);
    this.stageText.setText(STAGE_NAMES[state.stage]);
  }
```

Call `this.renderStage(state);` as the first line of `renderAll(state)` (before `syncTokens` — tokens must land on the board they belong to).

- [ ] **Step 4: The advance beat in `reveal`**

At the top of `reveal(log, state, done)`, before the current `this.syncTokens(state)` line, branch on the advance (an advance spin always lands on ゴール, whose tier is null, so `log.event` is null and the two paths never overlap):

```ts
    this.state = state;
    if (log.advancedFrom !== null) {
      this.playStageAdvance(state, done);
      return;
    }
    this.syncTokens(state);
```

(The existing `this.state = state;` line at the top is kept; make sure it isn't duplicated.) The `const square = BOARD[log.to];` line below becomes:

```ts
    const square = STAGES[state.stage].board[log.to];
```

— safe precisely because a non-null event implies no advance, so `state.stage` is the stage the walk happened on.

Add the new method after `reveal`:

```ts
  /**
   * The moment between two stages: the walk has just put the last token on
   * ゴール, and `state` is already the next stage — positions reset, stage
   * bumped. Splash the new stage's name, repaint the board under it, glide
   * every token back to スタート, then hand the turn machinery back.
   * Driven off `last` like the rest of the pipeline, so the actor and every
   * watcher play the same beat.
   */
  private playStageAdvance(state: LifeState, done: () => void): void {
    const splash = this.add
      .text(WIDTH / 2, HEIGHT / 2 - 60, `${STAGE_NAMES[state.stage]}！`, {
        ...TEXT_STYLE,
        fontSize: '40px',
        color: ACCENT_CSS,
      })
      .setOrigin(0.5)
      .setAlpha(0);

    this.tweens.add({
      targets: splash,
      alpha: { from: 0, to: 1 },
      scale: { from: 0.6, to: 1 },
      duration: 350,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(STAGE_SPLASH_HOLD, () => {
          this.renderStage(state);
          state.players.forEach((_, index) => {
            const { x, y } = tokenCenter(0, index);
            this.tweens.add({
              targets: this.tokens[index],
              x,
              y,
              duration: STAGE_RETURN_DURATION,
              ease: 'Sine.easeInOut',
            });
          });
          this.tweens.add({
            targets: splash,
            alpha: 0,
            duration: 300,
            delay: STAGE_RETURN_DURATION,
            onComplete: () => {
              splash.destroy();
              // Pin every token exactly where the glide aimed, then rejoin
              // the normal end-of-turn path (banner, stats, ルーレット).
              this.syncTokens(state);
              this.finishTurn();
              done();
            },
          });
        });
      },
    });
  }
```

Notes for the implementer:
- `finishTurn()` already early-returns when `halted` — a corrupt snapshot or dead listener mid-splash keeps its error banner, and `done()` still runs so the queue drains, matching `walk`'s behavior.
- `renderAll` supersedes any mid-flight animation by design (it calls `cancelTumble`, drops `resume`); its new first-line `renderStage` also repaints the board, so a coalesced snapshot skipping the advance still lands on the right stage.
- Do not use `killTweensOf` on the splash or tokens anywhere — `syncTokens` pinning positions after the glide is the rest state.

- [ ] **Step 5: Verify compilation and full suite, then commit**

Run: `npm run build && npm test && npm run lint`
Expected: build PASS (this task removes the last `BOARD` importer), all tests PASS, lint clean.

```bash
git add src/scenes/LifeScene.ts
git commit -m "人生ゲーム: the scene repaints per stage and plays the advance"
```

---

### Task 5: Whole-feature verification

**Files:** none (verification only).

- [ ] **Step 1: Full checks**

Run: `npm test && npm run build && npm run lint`
Expected: all PASS. Fix anything that isn't, in the task that owns it.

- [ ] **Step 2: Browser verification**

The automation tab has frozen rAF (hidden tabs never fire it), so animated paths must be driven with `game.step()` by hand from a harness page — see the memory note `browser-verification-raf-frozen` and the existing harness approach. With `VITE_EMULATORS=1` and `npm run dev`:

1. Lobby → claim a seat → スタート: the board shows 高校1年 label, stage-0 tile layout.
2. Spin to ゴール (drive steps): splash 「高校2年！」, board repaints to the stage-1 layout, token glides to スタート, ルーレット re-arms.
3. Two-client path: a second tab as watcher sees the same splash beat.
4. Event popup on a stage-1 square shows a stage-1 event label.
5. Drive a full 4-stage match to `finished`: result panel appears once, after 社会人.
6. リセット returns everyone to the lobby.

- [ ] **Step 3: Wrap up**

Use the superpowers:verification-before-completion skill, then superpowers:finishing-a-development-branch (PR flow per memory: Codex review, squash-merge).

---

## Self-review notes (already applied)

- Spec coverage: data model → Task 1; reducer/state → Task 2; validation/rules/migration stance → Task 3; scene (repaint, label, splash, waiting players need nothing) → Task 4; testing section → Tasks 1–3 test code + Task 5.
- Escalation numbers verified by hand: per-stage best-great/worst-terrible = ±180, ±300, ±450, ±650 — strictly monotonic; every pool entry's net sign matches its tier; no event exceeds 3 effects; pools are 6 each; tile counts per stage are 22 tiered with good+great in the majority (15/7, 13/9, 13/9, 12/10).
- Type consistency: `drawEvent(stage, tier, draw)` used identically in Tasks 1, 2; `advancedFrom: number | null` in Tasks 2, 3, 4; `STAGE_LENGTH`/`GOAL_INDEX` shared.
