# 大学 Stage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 大学 as a fifth stage of 人生ゲーム, opening with a dice-and-賢さ exam whose outcome unlocks three degree-gated careers at 就職.

**Architecture:** 大学 is inserted into `STAGES` before 社会人. A per-player gate at the head of the stage — `mustExam` / `{type:'exam'}` — copies the existing `mustChoose` / `{type:'choose'}` job-modal pattern beat for beat: the reducer rejects a `spin` until the turn player throws, and the outcome is written to a `graduated` flag on `Player`. At 就職, three careers refuse anyone whose flag is not `true`.

**Tech Stack:** TypeScript, Phaser 3, Vitest, Biome. Firestore for the shared room document.

**Spec:** `docs/superpowers/specs/2026-09-04-life-university-design.md`

## Global Constraints

- **Commands:** `pnpm test` (Vitest), `pnpm lint` (Biome, `--error-on-warnings`), `pnpm build` (`tsc --noEmit` + Vite). All three must pass before any commit.
- **Working directory:** the worktree at `.worktrees/life-university`, branch `feat/life-university`. Never commit to `main` — see the repo's shared-checkout constraint.
- **TDD:** red before green, always. Write the failing test, run it, watch it fail for the *stated* reason, then implement.
- **Japanese copy:** all player-facing strings are Japanese, in the game's existing kid-friendly register (hiragana-leaning, no rare kanji). Every character drawn on canvas must reach the DotGothic16 preload sample — see Task 6.
- **Event pool invariants** (enforced by `lifeBoard.test.ts` / `lifeJobs.test.ts`, do not weaken them): `great`/`good` events strictly raise `score(applyEffects(START_STATS, effects))`; `bad`/`terrible` strictly lower it; at most 3 effects per event; labels 1–24 code points; within a stage `best(great) > best(good)` and `worst(terrible) < worst(bad)`.
- **Balance corridor for 大学** (derived in the spec): its best `great` swing must be **strictly inside (+450, +600)** and its worst `terrible` swing **strictly inside (−550, −450)**. The pools in Task 2 hit **+520** and **−500**.
- **Firestore:** `firestore.rules` is **not** modified. It cannot iterate `state.players`, which is why `isRenderable` is the second layer (Task 5).
- **Serialization:** state is a plain Firestore document. Never write an `undefined` *value* — Firestore rejects it. Optional log fields are omitted keys, not `undefined`.

### Correction to the spec

The spec says `JOB_STAGE` "is already derived as `STAGES.length - 1`". It is not — `jobs.ts` hardcodes `export const JOB_STAGE = 3;` and `lifeJobs.test.ts` only *asserts* it equals `STAGES.length - 1`. Inserting a stage therefore requires bumping that constant to `4` by hand (Task 2), with the existing assertion as the guard. It stays hardcoded rather than computed because `jobs.ts` deliberately imports only *types* from `board.ts`, keeping the module tree a tree.

---

## File Structure

| File | Responsibility | Task |
|---|---|---|
| `src/core/life/exam.ts` | **New.** The exam's stage index, its two pure rule functions, its UI strings, its glyph sample. Shaped like `jobs.ts`: data + pure helpers, no runtime import from `board.ts`. | 1 |
| `src/__tests__/exam.test.ts` | **New.** Boundary and totality tests for the rule. | 1 |
| `src/core/life/board.ts` | The 大学 stage: name, 24-square board, four event pools. | 2 |
| `src/core/life/jobs.ts` | `JOB_STAGE` bump; `Job.degree`; `canChoose`'s third argument; `requirementText`'s ・学士; 弁護士 and 研究者. | 2, 4 |
| `src/core/life/state.ts` | `Player.graduated`, `TurnLog.exam`, the `exam` action, `mustExam`, `takeExam`, the `spin` gate. | 3, 4 |
| `src/core/life/room.ts` | `isRenderable`'s two new checks; `mustExamNow`; `applyExam`. | 5 |
| `src/scenes/LifeScene.ts` | The exam modal, the throw, the result splash, the turn banner, the degree-locked job rows, the taller job panel. | 6, 7 |
| `src/main.ts` | Appends `EXAM_GLYPHS` to the font preload sample. | 6 |
| `src/__tests__/lifeBoard.test.ts` | Five stage names. | 2 |
| `src/__tests__/lifeState.test.ts` | The exam gate and action; the walk-forward helper drains it. | 3 |
| `src/__tests__/lifeJobs.test.ts` | Eight-job roster; degree gating; outswing retargeted to `STAGES[JOB_STAGE - 1]`. | 4 |
| `src/__tests__/lifeRoom.test.ts` | Validation and the two room wrappers. | 5 |

---

### Task 1: The exam rule module

**Files:**
- Create: `src/core/life/exam.ts`
- Create: `src/__tests__/exam.test.ts`

**Interfaces:**
- Consumes: `JOB_STAGE` from `src/core/life/jobs.ts` (test only).
- Produces:
  - `UNIVERSITY_STAGE: number` — `3`, the index into `STAGES` of 大学.
  - `EXAM_FACES: number` — `6`, a cycle-free copy of `ROULETTE_MAX`.
  - `examRequiredRoll(smart: number): number` — the face 1..EXAM_FACES the die must show or beat.
  - `examPasses(smart: number, roll: number): boolean`
  - `EXAM_TITLE`, `EXAM_THROW_LABEL`, `EXAM_SUFFIX`, `PASSED_TEXT`, `FAILED_TEXT`, `examBarText(smart: number): string`
  - `EXAM_GLYPHS: string`

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/exam.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import {
  EXAM_FACES,
  EXAM_GLYPHS,
  EXAM_SUFFIX,
  EXAM_THROW_LABEL,
  EXAM_TITLE,
  examBarText,
  examPasses,
  examRequiredRoll,
  FAILED_TEXT,
  PASSED_TEXT,
  UNIVERSITY_STAGE,
} from '../core/life/exam';
import { JOB_STAGE } from '../core/life/jobs';
import { ROULETTE_MAX } from '../core/life/state';

describe('UNIVERSITY_STAGE', () => {
  // 大学 is the stage immediately before 社会人, where 就職 happens.
  it('sits directly before the job stage', () => {
    expect(UNIVERSITY_STAGE).toBe(JOB_STAGE - 1);
  });
});

describe('EXAM_FACES', () => {
  // exam.ts cannot import ROULETTE_MAX — state.ts imports exam.ts, and the
  // pair would be a cycle — so it declares its own copy and this holds them
  // together, exactly as UNIVERSITY_STAGE is held to JOB_STAGE above.
  it('is the die the rest of the game throws', () => {
    expect(EXAM_FACES).toBe(ROULETTE_MAX);
  });
});

describe('examRequiredRoll', () => {
  it.each([
    [0, 6],
    [39, 6],
    [40, 5],
    [79, 5],
    [80, 4],
    [119, 4],
    [120, 3],
    [159, 3],
    [160, 2],
    [199, 2],
    [200, 1],
    [10_000, 1],
  ])('needs %i 賢さ to require a %i', (smart, required) => {
    expect(examRequiredRoll(smart)).toBe(required);
  });

  it('clamps into the die"s range at both ends', () => {
    expect(examRequiredRoll(-1000)).toBe(6);
    expect(examRequiredRoll(1e9)).toBe(1);
  });

  // Stats arrive off the network, so this must answer rather than throw.
  it.each([[Number.NaN], [Number.POSITIVE_INFINITY], [Number.NEGATIVE_INFINITY]])(
    'treats a non-finite %p as the hardest bar',
    (smart) => {
      expect(examRequiredRoll(smart)).toBe(6);
    },
  );

  it('never leaves 1..ROULETTE_MAX', () => {
    for (let smart = -400; smart <= 400; smart += 7) {
      const required = examRequiredRoll(smart);
      expect(Number.isInteger(required)).toBe(true);
      expect(required).toBeGreaterThanOrEqual(1);
      expect(required).toBeLessThanOrEqual(ROULETTE_MAX);
    }
  });
});

describe('examPasses', () => {
  it('passes at the bar, inclusive', () => {
    expect(examPasses(120, 3)).toBe(true);
    expect(examPasses(120, 2)).toBe(false);
  });

  it('lets 賢さ 200 pass on any face', () => {
    for (let roll = 1; roll <= ROULETTE_MAX; roll++) expect(examPasses(200, roll)).toBe(true);
  });

  it('lets 賢さ 0 pass only on a six', () => {
    expect(examPasses(0, 6)).toBe(true);
    expect(examPasses(0, 5)).toBe(false);
  });
});

describe('examBarText', () => {
  it('names the face the player must beat', () => {
    expect(examBarText(120)).toBe('3いじょうで合格');
  });
});

describe('EXAM_GLYPHS', () => {
  // Canvas text never reflows, so a character missing from the preload
  // sample renders in the fallback font for the whole session.
  it('covers every character the exam can draw', () => {
    const drawn =
      EXAM_TITLE +
      EXAM_THROW_LABEL +
      EXAM_SUFFIX +
      PASSED_TEXT +
      FAILED_TEXT +
      // Every bar the rule can print, so the digits and the connective are in.
      [0, 40, 80, 120, 160, 200].map(examBarText).join('');
    const missing = [...new Set(drawn)].filter((char) => !EXAM_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `pnpm test -- exam`
Expected: FAIL — `Failed to resolve import "../core/life/exam"`.

- [ ] **Step 3: Write the module**

Create `src/core/life/exam.ts`:

```ts
// The exam that opens 大学, and the strings it draws.
//
// 大学 is a stage, not a square: every player throws for it once at the head
// of the board, and passing sets the degree that 就職 gates three careers on.
// Data-and-arithmetic only, like jobs.ts — nothing here imports board.ts at
// runtime, so the module tree stays a tree.

/** Index into STAGES of the stage the exam opens: 大学. */
export const UNIVERSITY_STAGE = 3;

/**
 * The die's faces, as this module needs them for its clamp.
 *
 * A local copy of state.ts's ROULETTE_MAX rather than an import: state.ts
 * imports *this* module for the rule, so importing back would make the pair
 * a cycle. `exam.test.ts` asserts the two agree — the same arrangement
 * UNIVERSITY_STAGE has with JOB_STAGE.
 */
export const EXAM_FACES = 6;

/** The exam modal's title. */
export const EXAM_TITLE = 'だいがくじゅけん';
/** Its one button. The throw itself reuses the board's die. */
export const EXAM_THROW_LABEL = 'じゅけんする';
/**
 * After a player's name in the turn banner while their exam is pending.
 * Two lines on purpose, exactly as CHOOSING_SUFFIX is: name + suffix on one
 * runs past the メニューへ and リセット buttons flanking the banner.
 */
export const EXAM_SUFFIX = 'が\nじゅけんしています';
export const PASSED_TEXT = '合格！';
export const FAILED_TEXT = '不合格…';

/**
 * How far 賢さ moves the bar: one face per this much.
 *
 * Calibrated against this economy rather than a stat that tops out near 70 —
 * 高校3年 alone deals 賢さ +300 on its best square, and 医者 demands 賢さ 350.
 * At 200 the exam is automatic, comfortably under the hardest career it
 * unlocks: the degree is a gate, not a second trophy.
 */
const SMART_PER_FACE = 40;

/**
 * The face the die must show or beat, 1..EXAM_FACES.
 *
 * Total over whatever `smart` is: the value comes off a network document, so
 * a non-finite one answers with the hardest bar rather than propagating NaN
 * into a comparison that would silently read as a failed exam anyway — but
 * unreadably, and after `examBarText` had already drawn "NaNいじょう".
 */
export function examRequiredRoll(smart: number): number {
  if (!Number.isFinite(smart)) return EXAM_FACES;

  const eased = EXAM_FACES - Math.floor(smart / SMART_PER_FACE);
  return Math.min(EXAM_FACES, Math.max(1, eased));
}

/** Whether that face was cleared. The reducer holds this gate. */
export function examPasses(smart: number, roll: number): boolean {
  return roll >= examRequiredRoll(smart);
}

/** The bar as the modal prints it, above the button. */
export function examBarText(smart: number): string {
  return `${examRequiredRoll(smart)}いじょうで合格`;
}

/**
 * Every character 大学受験 adds to the drawable set, appended to LIFE_GLYPHS
 * wherever it is preloaded — derived from the strings so it cannot rot, same
 * as JOB_GLYPHS. The digits cover every bar examBarText can print.
 */
export const EXAM_GLYPHS =
  EXAM_TITLE + EXAM_THROW_LABEL + EXAM_SUFFIX + PASSED_TEXT + FAILED_TEXT + 'いじょうで合格123456';
```

- [ ] **Step 4: Run the test and watch it pass**

Run: `pnpm test -- exam`
Expected: PASS, all cases.

- [ ] **Step 5: Verify and commit**

```bash
pnpm test && pnpm lint && pnpm build
git add src/core/life/exam.ts src/__tests__/exam.test.ts
git commit -m "人生ゲーム: the exam rule — 賢さ lowers the bar the die must clear"
```

---

### Task 2: The 大学 stage

**Files:**
- Modify: `src/core/life/board.ts` (`STAGE_NAMES`, `STAGES`)
- Modify: `src/core/life/jobs.ts` (`JOB_STAGE`)
- Modify: `src/__tests__/lifeBoard.test.ts` (the stage-name assertion)

**Interfaces:**
- Consumes: nothing new.
- Produces: `STAGES[3]` is 大学; `STAGES.length === 5`; `JOB_STAGE === 4`.

- [ ] **Step 1: Update the failing assertion first**

In `src/__tests__/lifeBoard.test.ts`, change the stage-name case to expect five:

```ts
    expect(STAGE_NAMES).toEqual(['高校1年', '高校2年', '高校3年', '大学', '社会人']);
```

- [ ] **Step 2: Run the tests and watch them fail**

Run: `pnpm test -- lifeBoard`
Expected: FAIL — the received array is the four current names. `lifeJobs` also fails its `JOB_STAGE === STAGES.length - 1` case only *after* Step 3 inserts the stage; that is expected and Step 4 fixes it.

- [ ] **Step 3: Insert the stage**

In `src/core/life/board.ts`, extend `STAGE_NAMES`:

```ts
export const STAGE_NAMES = ['高校1年', '高校2年', '高校3年', '大学', '社会人'] as const;
```

Then insert a new entry into `STAGES` **between the `STAGE_NAMES[2]` entry (高校3年) and the `STAGE_NAMES[3]` entry**, and renumber the last entry's name to `STAGE_NAMES[4]`. The new entry:

```ts
  {
    name: STAGE_NAMES[3],
    board: ends([
      tile('good'),
      tile('bad'),
      tile('great'),
      tile('good'),
      tile('terrible'),
      tile('good'),
      tile('bad'),
      tile('great'),
      tile('good'),
      tile('bad'),
      tile('good'),
      tile('terrible'),
      tile('great'),
      tile('bad'),
      tile('good'),
      tile('great'),
      tile('bad'),
      tile('good'),
      tile('terrible'),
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
        { label: '大失恋する', effects: { beauty: -250, stress: 200 } },
        { label: '事故でけがをする', effects: { sport: -280, money: -150, stress: 60 } },
        { label: '詐欺にひっかかる', effects: { money: -350, stress: 130 } },
        { label: '燃えつきる', effects: { art: -200, smart: -150, stress: 130 } },
      ],
    },
  },
```

The extremes are deliberate: best `great` is 首席で表彰される at **+520**, worst `terrible` is 留年してしまう at **−500**. Both sit strictly inside the corridor 高校3年 (+450 / −450) and the job pools (+600 / −550) leave — see the Global Constraints.

- [ ] **Step 4: Bump the job stage**

In `src/core/life/jobs.ts`:

```ts
/** Index into STAGES of the stage a job is chosen for: 社会人. */
export const JOB_STAGE = 4;
```

- [ ] **Step 5: Run the whole suite and watch it pass**

Run: `pnpm test`
Expected: PASS. In particular `lifeBoard`'s "escalates the stakes stage by stage" now proves +450 < +520 < +650 and −450 > −500 > −650, and `lifeJobs`'s `JOB_STAGE === STAGES.length - 1` holds again. If "escalates" fails, a pool's extreme has drifted out of the corridor — fix the pool, never the test.

- [ ] **Step 6: Verify and commit**

```bash
pnpm test && pnpm lint && pnpm build
git add src/core/life/board.ts src/core/life/jobs.ts src/__tests__/lifeBoard.test.ts
git commit -m "人生ゲーム: 大学 joins the stages, between 高校3年 and 社会人"
```

---

### Task 3: The graduation flag and the exam action

**Files:**
- Modify: `src/core/life/state.ts`
- Modify: `src/__tests__/lifeState.test.ts`

**Interfaces:**
- Consumes: `UNIVERSITY_STAGE`, `examPasses`, `examRequiredRoll` from `src/core/life/exam.ts`.
- Produces:
  - `Player.graduated: boolean | null`
  - `TurnLog.exam?: { roll: number; required: number; passed: boolean }`
  - `LifeAction` gains `{ type: 'exam'; roll: number }`
  - `mustExam(state: LifeState): boolean`

- [ ] **Step 1: Write the failing tests**

Two existing things break first, and both are part of this step.

**(a)** `src/__tests__/lifeState.test.ts` has an `employed` helper near the top:

```ts
/** Makes whatever choices 社会人 is waiting on, so spins keep working. */
function employed(state: LifeState): LifeState {
  let next = state;
  while (mustChoose(next)) next = choose(next, 'freeter');
  return next;
}
```

Any case that spins forward past 大学 now stalls on the exam gate, so add a twin beside it and use it wherever a case walks the stages:

```ts
/** Sits whatever exam 大学 is waiting on, so spins keep working. */
function enrolled(state: LifeState): LifeState {
  let next = state;
  while (mustExam(next)) next = reduce(next, { type: 'exam', roll: 6 });
  return next;
}
```

Every `while (state.stage < JOB_STAGE) state = spin(state, 6)` loop in the file becomes `state = enrolled(spin(state, 6))` inside the loop body — grep for `stage < JOB_STAGE` and for `employed(` to find the walk-forward sites.

**(b)** The `createLife` case asserts a player object by deep equality:

```ts
    expect(state.players).toEqual([
      { id: 'p0', name: 'あなた', position: 0, stats: START_STATS, goal: false, job: null },
    ]);
```

It gains the new field:

```ts
    expect(state.players).toEqual([
      {
        id: 'p0',
        name: 'あなた',
        position: 0,
        stats: START_STATS,
        goal: false,
        job: null,
        graduated: null,
      },
    ]);
```

Then append these cases:

```ts
describe('mustExam', () => {
  const atUniversity = (): LifeState => {
    let state = createLife(['あなた', 'あいて']);
    while (state.stage < UNIVERSITY_STAGE) {
      state = reduce(state, { type: 'spin', roll: 6, draw: 0 });
    }
    return state;
  };

  it('asks nobody through school', () => {
    expect(mustExam(createLife(['あなた']))).toBe(false);
  });

  it('asks the turn player at the head of 大学', () => {
    expect(mustExam(atUniversity())).toBe(true);
  });

  it('stops asking once they have thrown', () => {
    const done = reduce(atUniversity(), { type: 'exam', roll: 6 });
    expect(mustExam(done)).toBe(false);
  });

  // A document written before this feature has no `graduated` key at all;
  // its holder should sit the exam like anyone else — same reading
  // `mustChoose` gives an absent `job`.
  it('asks a player whose flag was never written', () => {
    const state = atUniversity();
    const legacy = {
      ...state,
      players: state.players.map(({ graduated: _drop, ...rest }) => rest),
    } as LifeState;

    expect(mustExam(legacy)).toBe(true);
  });
});

describe('the exam action', () => {
  const atUniversity = (): LifeState => {
    let state = createLife(['あなた', 'あいて']);
    while (state.stage < UNIVERSITY_STAGE) {
      state = reduce(state, { type: 'spin', roll: 6, draw: 0 });
    }
    return state;
  };

  it('blocks a spin until it is answered', () => {
    const state = atUniversity();
    expect(reduce(state, { type: 'spin', roll: 3, draw: 0 })).toBe(state);
  });

  it('graduates a player who clears the bar and passes the turn on', () => {
    const state = atUniversity();
    const smart = state.players[0].stats.smart;
    const next = reduce(state, { type: 'exam', roll: examRequiredRoll(smart) });

    expect(next.players[0].graduated).toBe(true);
    expect(next.turn).toBe(1);
  });

  it('fails a player who does not, without moving a stat', () => {
    const state = atUniversity();
    const smart = state.players[0].stats.smart;
    const required = examRequiredRoll(smart);
    // Only meaningful when the bar is above the floor; 賢さ at 大学 varies
    // with the draws above, so skip the automatic case rather than assert a
    // failure the rule cannot produce.
    if (required === 1) return;

    const next = reduce(state, { type: 'exam', roll: required - 1 });
    expect(next.players[0].graduated).toBe(false);
    expect(next.players[0].stats).toEqual(state.players[0].stats);
  });

  it('mints a closed log carrying the throw', () => {
    const state = atUniversity();
    const next = reduce(state, { type: 'exam', roll: 6 });

    expect(next.last?.exam).toEqual({
      roll: 6,
      required: examRequiredRoll(state.players[0].stats.smart),
      passed: true,
    });
    // Born closed: the result has its own splash, not the event popup.
    expect(next.last?.step).toBe(2);
    expect(next.last?.player).toBe(0);
    expect(next.last?.event).toBeNull();
  });

  it('refuses a roll outside the die', () => {
    const state = atUniversity();
    for (const roll of [0, 7, 1.5, Number.NaN]) {
      expect(reduce(state, { type: 'exam', roll })).toBe(state);
    }
  });

  it('refuses an exam taken outside 大学', () => {
    const state = createLife(['あなた']);
    expect(reduce(state, { type: 'exam', roll: 6 })).toBe(state);
  });
});
```

Add the imports the file now needs: `mustExam` from `../core/life/state`, and `UNIVERSITY_STAGE`, `examRequiredRoll` from `../core/life/exam`.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `pnpm test -- lifeState`
Expected: FAIL — `mustExam is not a function` / no export `mustExam`.

- [ ] **Step 3: Implement**

In `src/core/life/state.ts`, add the import:

```ts
import { examPasses, examRequiredRoll, UNIVERSITY_STAGE } from './exam';
```

Add the field to `Player`, beside `job`:

```ts
  /** The job chosen at 就職, or null through school. */
  job: string | null;
  /** Set by the exam at 大学; nullish until then, and on a legacy document. */
  graduated: boolean | null;
```

Add it to `createLife`'s player literal, beside `job: null`:

```ts
      job: null,
      graduated: null,
```

Add the field to `TurnLog`, beside `job?`:

```ts
  /**
   * The throw the exam at 大学 turned on — present only on an exam log,
   * absent on every other kind (never `undefined`-valued: Firestore rejects
   * that). `required` is stored rather than recomputed because the splash
   * prints it, and 賢さ can move before another client renders this log.
   */
  exam?: { roll: number; required: number; passed: boolean };
```

Add the action variant:

```ts
  | { type: 'exam'; roll: number };
```

Add the gate and the transition, next to `mustChoose` / `chooseJob`:

```ts
/**
 * Whether the game is waiting on an exam: 大学, and the turn player has not
 * thrown. `== null` on purpose, exactly as `mustChoose` reads an absent
 * `job` — a document from before 大学 existed has no `graduated` key at all,
 * and its holder should sit the exam too.
 */
export function mustExam(state: LifeState): boolean {
  if (state.finished) return false;
  if (state.stage !== UNIVERSITY_STAGE) return false;

  const player = state.players[state.turn];
  return player != null && player.graduated == null;
}

/**
 * Throws for the turn player's degree. Total: a bad roll or a state not
 * waiting on an exam changes nothing.
 *
 * Whether the roll clears the bar is computed here, never carried in the
 * action — the same contract `chooseJob` holds over the stat gate, so a
 * stale or hand-built action cannot buy a degree the die did not pay for.
 */
function takeExam(state: LifeState, roll: number): LifeState {
  if (!mustExam(state)) return state;
  if (!Number.isInteger(roll) || roll < 1 || roll > ROULETTE_MAX) return state;

  const index = state.turn;
  const player = state.players[index];
  const required = examRequiredRoll(player.stats.smart);
  const passed = examPasses(player.stats.smart, roll);

  const players = state.players.map((p, i) => (i === index ? { ...p, graduated: passed } : p));
  return {
    ...state,
    players,
    turn: nextTurn(players, index),
    // Born closed: the result has its own splash, not the event popup.
    last: {
      player: index,
      roll: 0,
      from: player.position,
      to: player.position,
      event: null,
      advancedFrom: null,
      step: 2,
      exam: { roll, required, passed },
    },
  };
}
```

Wire it into `reduce`, beside the other two non-spin actions:

```ts
  if (action.type === 'advance') return advance(state);
  if (action.type === 'choose') return chooseJob(state, action.job);
  if (action.type === 'exam') return takeExam(state, action.roll);
```

And add the spin gate, directly beneath the existing `mustChoose` one:

```ts
  // 大学 opens with an exam; until the turn player throws, their spin is as
  // rejected as a late or duplicate action.
  if (mustExam(state)) return state;
```

- [ ] **Step 4: Run the tests and watch them pass**

Run: `pnpm test`
Expected: PASS. The whole suite, not just `lifeState` — the walk-forward helper change touches every downstream case.

- [ ] **Step 5: Verify and commit**

```bash
pnpm test && pnpm lint && pnpm build
git add src/core/life/state.ts src/__tests__/lifeState.test.ts
git commit -m "人生ゲーム: 大学 opens with an exam the reducer holds the gate on"
```

---

### Task 4: Degree-gated careers

**Files:**
- Modify: `src/core/life/jobs.ts`
- Modify: `src/core/life/state.ts` (`chooseJob`'s `canChoose` call)
- Modify: `src/__tests__/lifeJobs.test.ts`

**Interfaces:**
- Consumes: `Player.graduated` from Task 3.
- Produces:
  - `Job.degree: boolean`
  - `canChoose(job: Job, stats: Stats, graduated: boolean | null): boolean`
  - `JOBS` is eight entries: `doctor`, `lawyer`, `researcher`, `athlete`, `artist`, `model`, `president`, `freeter`.

- [ ] **Step 1: Write the failing tests**

In `src/__tests__/lifeJobs.test.ts`, replace the roster case and the outswing case, and add the degree cases:

```ts
  it('is the eight jobs, フリーター last and free', () => {
    expect(JOBS.map((job) => job.id)).toEqual([
      'doctor',
      'lawyer',
      'researcher',
      'athlete',
      'artist',
      'model',
      'president',
      'freeter',
    ]);
    expect(JOBS[JOBS.length - 1].requirement).toBeNull();
    expect(JOBS[JOBS.length - 1].degree).toBe(false);
  });

  it('asks a degree of exactly the 賢さ careers', () => {
    expect(JOBS.filter((job) => job.degree).map((job) => job.id)).toEqual([
      'doctor',
      'lawyer',
      'researcher',
    ]);
  });
```

The outswing case's target moves — its intent is *the stage whose pools jobs replace must escalate from the one before it*, which is now 大学:

```ts
    it('outswings the stage before it at both extremes', () => {
      const before = STAGES[JOB_STAGE - 1].events;
      expect(swing(job.events.great, (v) => Math.max(...v))).toBeGreaterThan(
        swing(before.great, (v) => Math.max(...v)),
      );
      expect(swing(job.events.terrible, (v) => Math.min(...v))).toBeLessThan(
        swing(before.terrible, (v) => Math.min(...v)),
      );
    });
```

And the gate:

```ts
describe('canChoose with a degree', () => {
  const doctor = jobById('doctor') as Job;
  const cleared = { ...START_STATS, smart: 350 };

  it('refuses a degree job to a player without one', () => {
    expect(canChoose(doctor, cleared, false)).toBe(false);
  });

  // A legacy document has no flag at all; absent is not a free pass.
  it('refuses one to a player whose flag was never written', () => {
    expect(canChoose(doctor, cleared, null)).toBe(false);
  });

  it('allows one to a graduate who also clears the stat', () => {
    expect(canChoose(doctor, cleared, true)).toBe(true);
  });

  it('still refuses a graduate who does not clear the stat', () => {
    expect(canChoose(doctor, { ...START_STATS, smart: 349 }, true)).toBe(false);
  });

  it('leaves the talent careers open to everyone', () => {
    const athlete = jobById('athlete') as Job;
    expect(canChoose(athlete, { ...START_STATS, sport: 140 }, false)).toBe(true);
    expect(canChoose(jobById('freeter') as Job, START_STATS, null)).toBe(true);
  });
});

describe('requirementText with a degree', () => {
  it('names both halves', () => {
    expect(requirementText(jobById('doctor') as Job)).toBe('賢さ350以上・学士');
  });

  it('leaves a talent career alone', () => {
    expect(requirementText(jobById('athlete') as Job)).toBe('運動140以上');
  });
});
```

Existing `canChoose` calls in this file take two arguments and will no longer type-check; add a third — `true` where the case is about the stat gate, so those cases keep testing what they tested.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `pnpm test -- lifeJobs`
Expected: FAIL — the roster is six, and `canChoose` ignores its third argument.

- [ ] **Step 3: Implement**

In `src/core/life/jobs.ts`, add the field to `Job`:

```ts
export interface Job {
  id: string;
  label: string;
  /** The stat floor to qualify; null is フリーター — always choosable. */
  requirement: { stat: StatKey; min: number } | null;
  /**
   * Whether 就職 also requires the degree from 大学.
   *
   * Its own field rather than a key inside `requirement`, because a degree is
   * not a stat floor and フリーター's `requirement` is null while its
   * `degree` is a plain false. One place still answers "may I take this job"
   * and one still prints it.
   */
  degree: boolean;
  events: Record<Tier, LifeEvent[]>;
}
```

Add `degree: false` to every existing job, and `degree: true` to `doctor`. Then insert `lawyer` and `researcher` directly after `doctor`:

```ts
  {
    id: 'lawyer',
    label: '弁護士',
    requirement: { stat: 'smart', min: 300 },
    degree: true,
    events: {
      great: [
        { label: '大きな裁判に勝つ', effects: { smart: 350, money: 250 } },
        { label: '冤罪を晴らす', effects: { beauty: 300, smart: 200, stress: -50 } },
        { label: '法律事務所をひらく', effects: { money: 400, smart: 150 } },
      ],
      good: [
        { label: '依頼人に感謝される', effects: { beauty: 80, stress: -30 } },
        { label: '大きな契約をまとめる', effects: { smart: 90, money: 40 } },
        { label: '顧問先がふえる', effects: { money: 120, stress: 20 } },
      ],
      bad: [
        { label: '徹夜で書面を書く', effects: { beauty: -30, stress: 90 } },
        { label: '裁判に負ける', effects: { smart: -60, stress: 70 } },
        { label: '事務所の家賃が上がる', effects: { money: -130 } },
      ],
      terrible: [
        { label: '大事件で敗訴する', effects: { money: -300, smart: -150, stress: 150 } },
        { label: '依頼人にうらぎられる', effects: { money: -400, beauty: -100, stress: 100 } },
        { label: '資格をうしないかける', effects: { smart: -400, stress: 180 } },
      ],
    },
  },
  {
    id: 'researcher',
    label: '研究者',
    requirement: { stat: 'smart', min: 200 },
    degree: true,
    events: {
      great: [
        { label: '世紀の大発見をする', effects: { smart: 450, money: 150 } },
        { label: '論文が世界にひろまる', effects: { smart: 400, beauty: 150 } },
        { label: '大きな研究費をとる', effects: { money: 400, smart: 180 } },
      ],
      good: [
        { label: '実験がうまくいく', effects: { smart: 110, stress: -20 } },
        { label: '国際学会によばれる', effects: { smart: 90, beauty: 30 } },
        { label: '後輩がなついてくる', effects: { beauty: 70, stress: -40 } },
      ],
      bad: [
        { label: '実験が失敗つづき', effects: { smart: -70, stress: 60 } },
        { label: '研究費がたりない', effects: { money: -140 } },
        { label: '論文をつきかえされる', effects: { smart: -50, stress: 80 } },
      ],
      terrible: [
        { label: '研究がふりだしにもどる', effects: { smart: -350, stress: 200 } },
        { label: '予算を打ち切られる', effects: { money: -450, smart: -100, stress: 100 } },
        { label: 'データをうしなう', effects: { smart: -300, art: -100, stress: 180 } },
      ],
    },
  },
```

Both clear the corridor: best `great` +600 against 大学's +520, worst `terrible` −600 and −650 against 大学's −500.

Widen the gate and the label:

```ts
/** Whether `stats` and the degree clear the job's bar. The reducer holds this. */
export function canChoose(job: Job, stats: Stats, graduated: boolean | null): boolean {
  // `!== true` rather than `=== false`: a legacy document's absent flag reads
  // as "no degree", not as a free pass.
  if (job.degree && graduated !== true) return false;
  return job.requirement === null || stats[job.requirement.stat] >= job.requirement.min;
}

/** The requirement as the modal prints it under the job's name. */
export function requirementText(job: Job): string {
  const degree = job.degree ? '・学士' : '';
  if (job.requirement === null) return `じょうけんなし${degree}`;
  return `${STAT_LABELS[job.requirement.stat]}${job.requirement.min}以上${degree}`;
}
```

`JOB_GLYPHS` already derives from `JOBS` and `requirementText`, so 学士 and the new labels join it with no edit.

In `src/core/life/state.ts`, pass the flag through in `chooseJob`:

```ts
  if (job === null || !canChoose(job, player.stats, player.graduated ?? null)) return state;
```

- [ ] **Step 4: Run the tests and watch them pass**

Run: `pnpm test`
Expected: PASS. `lifeJobs`'s per-job `describe.each` now runs over eight jobs and holds the two new pools to every invariant.

- [ ] **Step 5: Verify and commit**

```bash
pnpm test && pnpm lint && pnpm build
git add src/core/life/jobs.ts src/core/life/state.ts src/__tests__/lifeJobs.test.ts
git commit -m "人生ゲーム: 医者・弁護士・研究者 ask for a degree"
```

---

### Task 5: Room validation and the two wrappers

**Files:**
- Modify: `src/core/life/room.ts`
- Modify: `src/__tests__/lifeRoom.test.ts`

**Interfaces:**
- Consumes: `mustExam` from `state.ts`, `ROULETTE_MAX` from `state.ts`.
- Produces:
  - `mustExamNow(room: Room, clientId: string): boolean`
  - `applyExam(room: Room, roll: number): Room`
  - `isRenderable` rejecting a malformed `graduated` or `exam`.

- [ ] **Step 1: Write the failing tests**

`lifeRoom.test.ts` already has this helper, which builds a playing room and forces its stage:

```ts
/** A playing room whose state sits at 社会人, every choice still pending. */
function atJobStage(...claims: [number, string, string?][]): Room {
  const room = playing(...claims);
  return { ...room, state: { ...(room.state as LifeState), stage: JOB_STAGE } };
}
```

Mirror it exactly — same varargs shape, so the cases below read like the 就職 ones. Append:

```ts
/** A playing room whose state sits at 大学, every exam still pending. */
function atUniversity(...claims: [number, string, string?][]): Room {
  const room = playing(...claims);
  return { ...room, state: { ...(room.state as LifeState), stage: UNIVERSITY_STAGE } };
}

describe('mustExamNow', () => {
  it('asks only the turn player', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    expect(mustExamNow(room, 'cid-a')).toBe(true);
    expect(mustExamNow(room, 'cid-b')).toBe(false);
    expect(mustExamNow(room, 'cid-z')).toBe(false); // spectator
  });

  it('stops asking once the throw lands', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    const thrown = applyExam(room, 6);
    expect(mustExamNow(thrown, 'cid-a')).toBe(false);
    expect(mustExamNow(thrown, 'cid-b')).toBe(true);
  });

  it('asks nobody in a lobby or in school', () => {
    expect(mustExamNow(lobbyWith([0, 'cid-a']), 'cid-a')).toBe(false);
    expect(mustExamNow(playing([0, 'cid-a']), 'cid-a')).toBe(false);
  });
});

describe('applyExam', () => {
  it('folds the throw into the state', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    const thrown = applyExam(room, 6);
    expect(thrown.state?.players[0].graduated).toBe(true);
    expect(thrown.state?.last?.exam?.roll).toBe(6);
  });

  it('changes nothing in a lobby', () => {
    const room = lobbyWith([0, 'cid-a']);
    expect(applyExam(room, 6)).toBe(room);
  });

  it('changes nothing outside 大学', () => {
    const room = playing([0, 'cid-a']);
    expect(applyExam(room, 6).state).toEqual(room.state);
  });
});

describe('isRenderable with a degree', () => {
  const withPlayer = (patch: object): Room => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    return {
      ...room,
      state: { ...state, players: [{ ...state.players[0], ...patch }] },
    };
  };

  it.each([[undefined], [null], [true], [false]])('accepts a graduated of %p', (graduated) => {
    expect(isRenderable(withPlayer({ graduated }))).toBe(true);
  });

  it.each([['yes'], [1], [{}], [[]]])('rejects a graduated of %p', (graduated) => {
    expect(isRenderable(withPlayer({ graduated }))).toBe(false);
  });
});

describe('isRenderable with an exam log', () => {
  const withLog = (exam: unknown): Room => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    return {
      ...room,
      state: {
        ...state,
        last: {
          player: 0,
          roll: 0,
          from: 0,
          to: 0,
          event: null,
          advancedFrom: null,
          step: 2,
          exam,
        } as unknown as TurnLog,
      },
    };
  };

  it('accepts a well-formed throw', () => {
    expect(isRenderable(withLog({ roll: 4, required: 3, passed: true }))).toBe(true);
  });

  it.each([[undefined], [null]])('accepts an absent exam of %p', (exam) => {
    expect(isRenderable(withLog(exam))).toBe(true);
  });

  it.each([
    [{ roll: 0, required: 3, passed: true }],
    [{ roll: 7, required: 3, passed: true }],
    [{ roll: 1.5, required: 3, passed: true }],
    [{ roll: 4, required: 0, passed: true }],
    [{ roll: 4, required: 7, passed: true }],
    [{ roll: 4, required: 3, passed: 'yes' }],
    [{ roll: 4, required: 3 }],
    [{ required: 3, passed: true }],
    ['exam'],
    [42],
  ])('rejects a malformed exam of %p', (exam) => {
    expect(isRenderable(withLog(exam))).toBe(false);
  });
});
```

Add the imports the file now needs: `applyExam`, `mustExamNow` from `../core/life/room`; `UNIVERSITY_STAGE` from `../core/life/exam`; `TurnLog` (type) from `../core/life/state`.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `pnpm test -- lifeRoom`
Expected: FAIL — no export `mustExamNow`.

- [ ] **Step 3: Implement**

In `src/core/life/room.ts`, extend the state import:

The import currently reads `createLife, type LifeAction, type LifeState, mustChoose, reduce, revealStep`; it becomes:

```ts
import {
  createLife,
  type LifeAction,
  type LifeState,
  mustChoose,
  mustExam,
  reduce,
  revealStep,
  ROULETTE_MAX,
} from './state';
```

Add the two wrappers beside `applyChoose` / `mustChooseJob`:

```ts
/**
 * Throws for the turn player's degree; names normalized as in `applySpin`,
 * for the same reason. Whether the throw is legal — the stage, the flag, the
 * face — is the reducer's own check, so an illegal one folds to the same room.
 */
export function applyExam(room: Room, roll: number): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, names: nameSlots(room), state: reduce(room.state, { type: 'exam', roll }) };
}

/**
 * Whether `clientId` owes the room an exam right now — what opens the modal.
 * `isMyTurn` already covers phase, state, finished, and ownership.
 */
export function mustExamNow(room: Room, clientId: string): boolean {
  if (!isMyTurn(room, clientId)) return false;
  return mustExam(room.state as LifeState);
}
```

In `isRenderable`, inside the per-player loop, beside the existing `job` check:

```ts
    // Absent is legal — a document from before 大学 existed — and null is
    // "has not sat the exam". Anything else must be a plain boolean: the
    // job modal gates three careers on it.
    const graduated = (p as { graduated?: unknown }).graduated;
    if (graduated !== undefined && graduated !== null && typeof graduated !== 'boolean') {
      return false;
    }
```

Note this requires the destructured `p` in that loop to keep working — it is already typed as a `{ position?: unknown; stats?: unknown; name?: unknown }` cast, so widen that cast or read through a fresh one as above.

And in the `last` block, beside the existing `logJob` check:

```ts
    // An exam log names the throw the splash draws — roll and required go
    // straight into text — so it gets the same scrutiny as `last.job`.
    const logExam = (l as { exam?: unknown }).exam;
    if (logExam !== undefined && logExam !== null) {
      if (typeof logExam !== 'object') return false;
      const face = (value: unknown): boolean =>
        typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= ROULETTE_MAX;
      const ex = logExam as { roll?: unknown; required?: unknown; passed?: unknown };
      if (!face(ex.roll) || !face(ex.required) || typeof ex.passed !== 'boolean') return false;
    }
```

- [ ] **Step 4: Run the tests and watch them pass**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 5: Verify and commit**

```bash
pnpm test && pnpm lint && pnpm build
git add src/core/life/room.ts src/__tests__/lifeRoom.test.ts
git commit -m "人生ゲーム: the room carries and validates the exam"
```

---

### Task 6: The job modal learns about degrees

**Files:**
- Modify: `src/main.ts` (glyph preload)
- Modify: `src/scenes/LifeScene.ts` (`renderJobChoice`, `buildJobUi` panel size and row pitch, `renderTurn`)

**Interfaces:**
- Consumes: `canChoose(job, stats, graduated)` from Task 4; `EXAM_GLYPHS`, `EXAM_SUFFIX`, `UNIVERSITY_STAGE` from Task 1; `mustExam` from Task 3.
- Produces: nothing new — this is the half of the scene work that stands on its own.

- [ ] **Step 1: Widen the glyph preload**

In `src/main.ts`, extend the import and the sample:

```ts
import { EXAM_GLYPHS } from './core/life/exam';
```

and at the sample (currently `LIFE_GLYPHS + JOB_GLYPHS`):

```ts
        (isDebug(window.location.search) ? LIFE_GLYPHS + JOB_GLYPHS + EXAM_GLYPHS : ''),
```

- [ ] **Step 2: Make the job panel fit eight rows**

`buildJobUi` lays rows out at `-145 + index * 62` inside a 470-tall panel. Eight rows would run to y = +289, well past the panel's +235 edge. Change the panel height and the row pitch:

```ts
      ensureRoundedRect(this, 'life-panel-job', WIDTH - 60, 560, 20, {
```

```ts
    const title = this.add
      .text(0, -240, CHOOSE_TITLE, { ...TEXT_STYLE, fontSize: '26px' })
      .setOrigin(0.5);

    this.jobRows = JOBS.map((job, index) => {
      const y = -190 + index * 54;
```

Eight rows then span −190…+188 inside a panel spanning −280…+280, with the title clear above. The `'life-panel-job'` texture key is cached by name only, so the new size takes effect on the next load — there is no stale-texture risk from a size change made at build time.

- [ ] **Step 3: Pass the flag into the row gate**

In `renderJobChoice`:

```ts
    const player = state.players[mine];
    this.jobRows.forEach((row, index) => {
      const live = canChoose(JOBS[index], player.stats, player.graduated ?? null);
```

(replacing the `const stats = state.players[mine].stats;` line and the two-argument call.)

A row locked for want of a degree reads its reason off `requirementText`'s new ・学士, so no extra copy is needed.

- [ ] **Step 4: Name the exam in the turn banner**

In `renderTurn`, beside the 就職 branch, add the exam one **above** it (a state can only be in one of the two, but reading the stage first keeps each branch's condition simple):

```ts
    // Someone else's pending 大学受験: name what the table is waiting on, the
    // same way a pending 就職 is named. The examinee's own device keeps
    // あなたのばん under the modal.
    const examinee = state.players[state.turn];
    if (
      !state.finished &&
      state.stage === UNIVERSITY_STAGE &&
      examinee?.graduated == null &&
      playerIndexOf(this.room, this.clientId) !== state.turn
    ) {
      this.turnText.setFontSize(14);
      repaintText(this.turnText, `${examinee.name}${EXAM_SUFFIX}`);
      return;
    }
```

Add `EXAM_SUFFIX` and `UNIVERSITY_STAGE` to the scene's imports from `../core/life/exam`.

- [ ] **Step 5: Verify**

Run: `pnpm test && pnpm lint && pnpm build`
Expected: PASS. The scene has no unit tests; the compile and the existing core suites are the gate here. The visual check happens in Task 7, once the exam can actually be taken.

- [ ] **Step 6: Commit**

```bash
git add src/main.ts src/scenes/LifeScene.ts
git commit -m "人生ゲーム: the 就職 modal makes room for the degree careers"
```

---

### Task 7: The exam modal, the throw, and the result

**Files:**
- Modify: `src/scenes/LifeScene.ts`

**Interfaces:**
- Consumes: `applyExam`, `mustExamNow` from Task 5; `EXAM_TITLE`, `EXAM_THROW_LABEL`, `PASSED_TEXT`, `FAILED_TEXT`, `examBarText` from Task 1.
- Produces: nothing — this is the last task.

- [ ] **Step 1: Declare the modal's fields**

Beside the `jobUi` block of private fields:

```ts
  private examUi!: Phaser.GameObjects.Container;
  private examInner!: Phaser.GameObjects.Container;
  private examDim!: Phaser.GameObjects.Rectangle;
  private examBar!: Phaser.GameObjects.Text;
  private examButton!: Phaser.GameObjects.Image;
```

- [ ] **Step 2: Build it**

Add `this.buildExamUi();` beside the existing `this.buildJobUi();` call, and the method beside `buildJobUi`:

```ts
  /**
   * The 大学受験 modal: the bar this player has to clear, and the button that
   * throws for it. Built once like every panel here; renderExam repaints the
   * bar per open, because 賢さ moves right up to the turn the exam opens on.
   *
   * The throw itself is not here — it is the board's own die, replayed off
   * the log by playExamResult, so the examinee and every watcher see the
   * same faces. This modal only briefs and commits.
   */
  private buildExamUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    this.examDim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, 0x06121f, DIM_ALPHA);
    const panel = this.add.image(
      0,
      0,
      ensureRoundedRect(this, 'life-panel-exam', WIDTH - 80, 240, 20, {
        fill: PANEL_FILL,
        stroke: ACCENT,
        raised: false,
      }),
    );
    const title = this.add
      .text(0, -75, EXAM_TITLE, { ...TEXT_STYLE, fontSize: '26px' })
      .setOrigin(0.5);
    this.examBar = this.add
      .text(0, -20, '', { ...TEXT_STYLE, fontSize: '18px', color: ACCENT_CSS })
      .setOrigin(0.5);

    const button = makeButton(this, 0, 55, 240, 56, EXAM_THROW_LABEL, 'primary', 22);
    button.image.on('pointerdown', () => this.onExamPressed());
    addPressEffect(this, button);
    this.examButton = button.image;

    this.examInner = this.add.container(cx, cy, [panel, title, this.examBar, button.image, button.label]);
    this.examUi = this.add
      .container(0, 0, [this.examDim, this.examInner])
      .setDepth(20)
      .setVisible(false);
  }
```

`makeButton(scene, x, y, width, height, text, variant, fontSize)` is exported from `src/ui/lifeChrome.ts`, and `'primary'` is one of its three `ButtonVariant`s — the same helper `buildJobUi` uses with `'ghost'`.

- [ ] **Step 3: Open, close and repaint it**

```ts
  /** Repaints the bar from the examinee's 賢さ at the moment it opens. */
  private renderExam(): void {
    const state = this.state;
    const mine = this.myPlayerIndex();
    if (state === null || mine === null || mine >= state.players.length) return;

    repaintText(this.examBar, examBarText(state.players[mine].stats.smart));
  }

  private setExamActive(active: boolean): void {
    if (active) this.renderExam();
    if (active && !this.examUi.visible) popIn(this, this.examDim, this.examInner);
    if (!active) {
      restOverlay(this, this.examDim, this.examInner);
      // Hidden containers still hit-test — see setEventActive.
      this.examButton.disableInteractive();
    } else {
      this.examButton.setInteractive({ useHandCursor: true });
    }
    this.examUi.setVisible(active);
    this.closeCoveredStatus(active);
    // After the visibility flip, which is what both of these read.
    this.refreshSpin();
    this.refreshBoardButtons();
  }

  /**
   * Opens or closes the modal from the current room and queue — the exam
   * twin of refreshJobChoice, run beside it at every point that can re-arm
   * the board, with the same guards: nothing opens over an animation, a
   * queued replay, another overlay, or a room this device no longer trusts.
   */
  private refreshExam(): void {
    const open =
      !this.halted &&
      !this.animating &&
      this.pending.length === 0 &&
      !this.eventUi.visible &&
      !this.resultUi.visible &&
      !this.jobUi.visible &&
      mustExamNow(this.room, this.clientId);
    if (open !== this.examUi.visible) this.setExamActive(open);
    else if (open) this.renderExam();
  }

  /**
   * Commits the throw. The button goes dead while the write is in flight so
   * a double tap cannot write twice; the snapshot the write produces closes
   * the modal and plays the result.
   *
   * The restore goes through refreshExam, never straight to renderExam, for
   * the reason onJobPressed documents: repainting alone would re-arm a
   * button under a hidden container, which still hit-tests.
   */
  private onExamPressed(): void {
    if (this.halted) return;
    if (!mustExamNow(this.room, this.clientId)) return;

    this.examButton.disableInteractive();
    const roll = rollRoulette(Math.random);
    this.commitOrRestore(applyExam(this.room, roll), () => this.refreshExam(), 'exam');
  }
```

Then call `this.refreshExam();` beside **every** existing `this.refreshJobChoice();`. As of this branch's HEAD there are four such sites, and the exam modal has to re-open on exactly the same schedule as the job modal at each:

| line | context | why it matters |
|---|---|---|
| ~717 | the `drain` callback, after `refreshSpin()` | a replay finishing uncovers a pending exam |
| ~906 | the tail of `onRoom`, after the result panel settles | a reload mid-exam reopens the modal |
| ~1721 | the tail of `finishTurn`, after `refreshSpin()` | the turn passing to this device opens its exam |
| ~2216 | the tail of `setStatusActive`, under `if (!active)` | a closing status panel uncovers a pending exam |

Line numbers drift; the reliable find is `git grep -n 'refreshJobChoice()' src/scenes/LifeScene.ts`, which also matches the `onJobPressed` restore callback at ~2113 — that one is the *job* write's own restore and gets **no** exam call.

Also add `!this.examUi.visible` to `refreshJobChoice`'s `open` condition, so the two modals can never both be up.

- [ ] **Step 4: Play the result**

In `playTurn`, add a branch directly **after** the `log.job != null` branch — after `isSameTurn` on purpose, so a coalesced redelivery does not replay the splash:

```ts
    // An exam: no walk — the die throw and the verdict are the whole beat.
    if (log.exam != null) {
      this.playExamResult(log, state, done);
      return;
    }
```

And the method, beside `playJobChosen`:

```ts
  /**
   * Throws the board's die at the face the exam turned on, then 合格！ or
   * 不合格… over the board. Driven off `last` like every other beat, so the
   * examinee and every watcher play the same throw; on the examinee's own
   * device it also takes the modal down.
   */
  private playExamResult(log: TurnLog, state: LifeState, done: () => void): void {
    this.setExamActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const exam = log.exam;
    if (exam === undefined) {
      this.finishTurn();
      done();
      return;
    }

    this.throwDie(exam.roll, () => {
      const splash = this.add
        .text(WIDTH / 2, HEIGHT / 2 - 60, exam.passed ? PASSED_TEXT : FAILED_TEXT, {
          ...TEXT_STYLE,
          fontSize: '38px',
          color: exam.passed ? ACCENT_CSS : DIM,
          align: 'center',
        })
        .setOrigin(0.5)
        .setAlpha(0)
        .setDepth(19);

      this.tweens.add({
        targets: splash,
        alpha: { from: 0, to: 1 },
        scale: { from: 0.6, to: 1 },
        duration: 350,
        ease: 'Back.easeOut',
        onComplete: () => {
          this.time.delayedCall(STAGE_SPLASH_HOLD, () => {
            // Same latch-mid-hold contract as playJobChosen: an error banner
            // set while the splash held must not be painted over, but done()
            // still runs so the queue drains.
            if (this.halted) {
              splash.destroy();
              done();
              return;
            }
            this.tweens.add({
              targets: splash,
              alpha: 0,
              duration: 300,
              onComplete: () => {
                splash.destroy();
                this.finishTurn();
                done();
              },
            });
          });
        },
      });
    });
  }
```

If `exam.passed` is true, fire the existing celebration: add `this.starBurst.explode(26);` immediately before the splash tween.

- [ ] **Step 5: Close it on the paths that close the other modals**

`this.setJobActive(false)` appears three times. Two are the paths that tear every overlay down and need an exam twin beside them:

- **~648**, `showRoomError` — the malformed-room path, which also blanks the banner to エラー.
- **~690**, the listener-lost path, which sets せつぞくできません. Its comment applies verbatim to the exam modal: its tap is a network write aimed at a room this device can no longer see updates to.

The third, at ~1562, is inside `playJobChosen` and is that splash taking its own modal down — `playExamResult` already does the same for itself, so leave it alone.

- [ ] **Step 6: Verify the build and the suite**

Run: `pnpm test && pnpm lint && pnpm build`
Expected: PASS.

- [ ] **Step 7: Verify in the real app**

Run `pnpm dev`, open the game, and drive a match to 大学. Note the prior finding recorded for this project: **the automation tab is hidden, so `requestAnimationFrame` never fires** — drive `game.step()` by hand from a harness page to test the animated and two-client paths. Confirm, in order:

1. At the head of 大学 the exam modal opens on the turn player's device only, and the other device's banner reads 「◯◯が じゅけんしています」.
2. The bar printed matches `examRequiredRoll` for that player's 賢さ.
3. じゅけんする throws the board's die and both devices see the same face and the same verdict.
4. The turn passes; each player is asked once and only once.
5. At 就職 the modal shows eight rows inside the panel with none clipped, and 医者・弁護士・研究者 are dimmed and untappable for a player who failed, live for one who passed and clears the stat.
6. Tapping where a locked row sits does nothing to the board beneath it.

- [ ] **Step 8: Commit**

```bash
git add src/scenes/LifeScene.ts
git commit -m "人生ゲーム: 大学受験 throws the die and lands a verdict"
```

---

## Done

Open the PR and follow the repo's review flow: watch for Codex, fix what it raises, re-trigger with `@codex review`, squash-merge on approval.
