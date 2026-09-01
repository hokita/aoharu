# 人生ゲーム stages: 高校1年 → 高校2年 → 高校3年 → 社会人

Date: 2026-09-01
Status: approved design, pre-implementation

## What

The match becomes four 24-tile boards played in sequence — 高校1年, 高校2年,
高校3年, 社会人 — instead of one. Each stage has its own tile layout and its
own event pools, with stakes that escalate as life goes on. Stats carry across
stages; the result panel fires once, after 社会人's ゴール.

Multiplayer semantics: **together — early finishers wait.** A player who
reaches a stage's ゴール stops rolling (existing skip-goal-players turn logic)
until every player arrives; then the whole room advances to the next stage,
tokens back to スタート, on a shared board.

## Decisions taken

- 4 separate 24-tile boards in sequence (not one scrolling 96-path, not labels
  on the current board).
- Stage advance is synchronized across players; no per-player stages.
- Each stage: own tile layout + own event pools + escalating magnitudes.
- Stage advance lives in the reducer, folded into the last spin of a stage —
  no new action type, no scene-side orchestration.

## Section 1 — Data model (`src/core/life/board.ts`)

```ts
export const STAGE_NAMES = ['高校1年', '高校2年', '高校3年', '社会人'] as const;

export interface Stage {
  name: string;
  board: Square[];              // 24 squares: スタート, 22 tiered, ゴール
  events: Record<Tier, LifeEvent[]>;
}

export const STAGES: Stage[] = [ /* 4 entries */ ];
```

- Every stage board is 24 squares (test-enforced), so `GOAL_INDEX` stays one
  constant and `src/ui/lifeLayout.ts` is untouched.
- Per-stage invariants (the current board tests, run per stage): eventless
  endpoints labelled スタート/ゴール, all four tiers used, good-leaning tile
  mix, great/good pools only help, bad/terrible pools only hurt, extremes
  swing hardest within the stage.
- New cross-stage invariant: stage n+1's best `great` outswings stage n's, and
  its worst `terrible` undercuts stage n's. 高校1年 gentler than today's
  numbers; 社会人 harsher.
- `drawEvent(tier, draw)` → `drawEvent(stage, tier, draw)`.
- `LIFE_GLYPHS` derives from all four stages' boards, events, and
  `STAGE_NAMES` (plus the stage-splash punctuation), same derivation pattern.
- Content: 4 stages × 4 tiers × ~6 events ≈ 96 events, age-appropriate
  (部活/テスト for 高校, 受験/就活 woven into 高校3年, 昇給/転職/リストラ for
  社会人). Current events reused where they fit 高校1年.

## Section 2 — Reducer & state (`src/core/life/state.ts`)

`LifeState` gains `stage: number` (index into `STAGES`, 0..3); `createLife`
starts at 0. `reduce` keeps its shape — move, draw the event from
`STAGES[state.stage]`, mark `goal`, advance turn — with one new branch when
every player has `goal`:

- `stage < 3` → same reduce returns the advanced state: `stage + 1`, every
  player `position: 0`, `goal: false`, `turn: 0`, stats untouched, `finished`
  false.
- `stage === 3` → `finished: true`, exactly today's end.

`TurnLog` gains `advancedFrom: number | null` — the stage index that just
ended, or null — because after the reset the scene cannot infer the advance
from positions alone. The scene sequences off it: walk to ゴール → stage
splash → board repaint → tokens tween to スタート.

`nextTurn`'s skip-goal-players rule is already the waiting rule; unchanged.

## Section 3 — Scene & UI (`src/scenes/LifeScene.ts`)

- **Redrawable board**: `drawBoard()` paints the current stage's board into a
  container it owns; stage change destroys and repaints. Ribbon, arrows, and
  goal-glow are geometry-only and identical every stage.
- **Stage label**: small persistent 「高校1年」 label in the band between the
  stat HUD and the turn banner (~y 124), repainted on stage change.
- **Transition beat**: when `last.advancedFrom !== null`, after the final
  walk: centered splash 「高校2年！」 (same visual language as ゴール！) →
  board repaints → all tokens tween to スタート → play continues. Driven off
  `last`, so actor and watchers play the same sequence.
- **Waiting players**: no new UI — tokens sit on ゴール, turns already skip
  them. Status and result panels unchanged; result fires only after 社会人.

## Validation & rules

- `isRenderable` (`src/core/life/room.ts`) additionally requires
  `state.stage` to be an integer in `0..STAGES.length - 1`.
- `firestore.rules` adds `stage` to the state key list with an `is int` check.
- Migration: an in-flight match written before this ships fails
  `isRenderable` after deploy and lands on the board's existing error state;
  リセット recovers. One-room blast radius, same recovery as today's stuck
  rooms.

## Testing

- Board invariants per stage + the cross-stage escalation checks.
- Reducer: mid-stage goal waits (no advance while any player short of ゴール),
  advance resets positions/goal/turn and bumps stage, stats survive the
  advance, final-stage finish, `advancedFrom` set only on the advancing spin.
- Glyph coverage over all stages + stage names.
- `isRenderable` stage bounds (missing, non-integer, negative, ≥ 4).
- `lifeLayout` untouched.

## Branch note

Builds on `feat/life-dice-throw` (uncommitted at design time); implementation
starts after that branch lands.
