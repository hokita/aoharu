# 人生ゲーム: 大学 — the exam, the degree, and the careers it unlocks

## Why

The game runs 高校1年 → 高校2年 → 高校3年 → 社会人, and 就職 hands out a
career gated on the stats the school years built. Nothing between school and
work asks the player a question, and every career is reachable by whichever
single stat a player happened to farm. This adds the chapter that was
missing, and gives 賢さ a payoff no other stat has: a degree, and the three
careers that require one.

## What changes, in one line

A fifth stage, 大学, opens with an exam the player throws for; passing sets a
`graduated` flag; three careers at 就職 refuse anyone without it.

## The stages

`STAGES` grows from four to five, with 大学 inserted **before** 社会人:

```
0 高校1年   1 高校2年   2 高校3年   3 大学   4 社会人
```

`JOB_STAGE` is already derived as `STAGES.length - 1` and a test already
asserts it, so 就職 follows the insertion with no edit. A new
`UNIVERSITY_STAGE = 3` names the new stage the same way, with the mirror-image
assertion `UNIVERSITY_STAGE === JOB_STAGE - 1`.

Stages are lockstep — the board turns over only when the *last* player reaches
ゴール — so **everyone walks the 大学 board**, graduate or not, drawing from
one shared pool set. Failing the exam costs nothing during the stage; it costs
you at 就職. This is deliberate: a second pool set for 浪人 would double the
content and add a third per-player pool override to a reducer that already has
two.

### Balance corridor for the 大学 pools

`lifeBoard.test.ts` holds stage pools to strictly escalating extremes, scored
by `score(applyEffects(START_STATS, effects)) - score(START_STATS)`. Inserting
a stage means 大学's pools must fit a corridor bounded on both sides. The
existing numbers:

| pool | best `great` | worst `terrible` |
|---|---|---|
| 高校3年 (`STAGES[2]`) | +450 | −450 |
| every job in `jobs.ts` | +600 (all six) | −550 (アーティスト, the tightest) |
| 社会人 (`STAGES[4]`) | +650 | −650 |

So 大学 must land strictly inside **(+450, +600)** at its best and strictly
inside **(−550, −450)** at its worst. Targets: **+520** and **−500**.

The upper bound comes from `lifeJobs.test.ts`, whose "outswings 高校3年" case
hardcodes `STAGES[2]`. Its stated intent is *the stage whose pools jobs
replace must be escalated from* — which is now 大学, not 高校3年. That test
changes to `STAGES[JOB_STAGE - 1]`, and the corridor above is what keeps it
green.

The other pool invariants are unchanged and apply as written: great/good
strictly improve the score, bad/terrible strictly worsen it, at most three
effects per event, labels at most 24 code points, and within the stage
`best(great) > best(good)` and `worst(terrible) < worst(bad)`.

## The exam

### When

A per-player gate at the head of the 大学 stage, copying `mustChoose` /
`choose` beat for beat:

```ts
export function mustExam(state: LifeState): boolean;   // state.ts
```

True when the state is unfinished, `state.stage === UNIVERSITY_STAGE`, and the
turn player's `graduated` is nullish. `reduce` rejects a `spin` while
`mustExam(state)` holds, exactly as it already rejects one while
`mustChoose(state)` holds.

`== null` rather than `=== null`, for the reason `mustChoose` documents: a
document written before this feature has no `graduated` key at all, and its
holder should sit the exam like anyone else.

This deliberately follows the job modal's precedent rather than folding a
spare roll into the `spin` action. It means a player who disconnects mid-exam
stalls the table until リセット — but that is the failure mode 就職 already
has, so the exam adds no new one, and matching the existing pattern is worth
more than avoiding a stall this codebase has already priced in.

### The rule

```ts
export function examRequiredRoll(smart: number): number;  // 1..6
export function examPasses(smart: number, roll: number): boolean;
```

`examRequiredRoll = clamp(6 - floor(smart / 40), 1, 6)`; the exam passes when
`roll >= examRequiredRoll(smart)`. Non-finite or negative 賢さ clamps to 6
rather than throwing — the value can arrive off the network.

| 賢さ | needs | chance |
|---|---|---|
| ≤ 39 | 6 | 17% |
| 40–79 | 5 | 33% |
| 80–119 | 4 | 50% |
| 120–159 | 3 | 67% |
| 160–199 | 2 | 83% |
| ≥ 200 | 1 | 100% |

Calibrated against this economy, not against a stat that tops out near 70:
高校3年 alone deals 賢さ +300 on its best square and 予備校が楽しい +60 on a
good one, while 医者 demands 賢さ 350. Getting *into* university at 200 is
therefore comfortably below the bar for the hardest career it unlocks, which
is the intended shape — the degree is a gate, not a second trophy.

At 賢さ 0 the exam is pure luck at 1-in-6. That is intended: a player who
never studied still has a chance, and the die is the only thing they have.

### What it does

Passing sets `graduated: true` and moves **no stats**. Failing sets
`graduated: false` and moves none either. The exam is a gate and nothing else;
its whole consequence is which careers 就職 will sell you.

### The action

```ts
type LifeAction =
  | { type: 'spin'; roll: number; draw: number }
  | { type: 'advance' }
  | { type: 'choose'; job: string }
  | { type: 'exam'; roll: number };          // new
```

`roll` is minted by the caller, like `spin`'s — randomness belongs to whoever
mints the action, never to whoever applies it. Whether the roll clears the bar
is the reducer's own arithmetic, so a hand-built action cannot buy a degree.

`takeExam` is total: it returns the state unchanged unless `mustExam` holds
and `roll` is an integer in 1..`ROULETTE_MAX`. On success it writes
`graduated`, passes the turn with `nextTurn`, and mints a log born closed
(`step: 2`) — the result has its own splash, not the event popup, exactly as
a `choose` log does.

## State

`Player` gains one field:

```ts
/** Set by the exam at 大学; nullish until then, and on a legacy document. */
graduated: boolean | null;
```

`createLife` starts it `null`, beside `job: null`.

`TurnLog` gains one optional field, alongside `job?: string`:

```ts
/** Present only on an exam log; absent on every other kind. */
exam?: { roll: number; required: number; passed: boolean };
```

Optional-and-absent rather than nullable, matching `job?`: Firestore rejects
an `undefined` *value*, so the key is omitted entirely when there is no exam
to report. `required` is stored rather than recomputed because the splash
prints it («4いじょうで合格 → 5がでた»), and 賢さ can move before another
client renders the log.

## Validation

`isRenderable` in `room.ts` grows two checks, in the same defensive style as
its neighbours — total, never throwing, whatever came off the network:

- `player.graduated`: absent, `null`, or a boolean. Anything else rejects the
  room.
- `last.exam`: absent, `null`, or an object whose `roll` and `required` are
  integers in 1..`ROULETTE_MAX` and whose `passed` is a boolean. The splash
  draws `roll` and `required` straight into text, so they get the same
  scrutiny `last.job` gets.

`firestore.rules` needs **no change**. It bounds the document's shape but
never reaches inside `state.players` or `state.last` — which is precisely why
`isRenderable` exists as the second layer.

Two room-level wrappers mirror the job pair:

```ts
export function mustExamNow(room: Room, clientId: string): boolean;  // cf. mustChooseJob
export function applyExam(room: Room, roll: number): Room;           // cf. applyChoose
```

## Careers

`Job` gains one field and `canChoose` one argument:

```ts
interface Job {
  …
  /** Whether 就職 requires a degree from 大学. */
  degree: boolean;
}

function canChoose(job: Job, stats: Stats, graduated: boolean | null): boolean;
```

`canChoose` returns false when `job.degree && graduated !== true` — strict
`!== true`, so a legacy document's absent flag reads as "no degree" rather
than as a free pass. `requirementText` appends `・学士` for a degree job:
`賢さ350以上・学士`.

A separate `degree` field rather than a key inside `requirement`, because a
degree is not a stat floor and フリーター's `requirement` is `null` while its
`degree` is a plain `false`. One place still answers "may I take this job"
(`canChoose`) and one still prints it (`requirementText`).

The roster grows from six to eight. 弁護士 and 研究者 are new, and 医者 is
re-gated:

| 職業 | 条件 | 学士 |
|---|---|---|
| 医者 | 賢さ 350 以上 | 必須 |
| 弁護士 | 賢さ 300 以上 | 必須 |
| 研究者 | 賢さ 200 以上 | 必須 |
| スポーツ選手 | 運動 140 以上 | — |
| アーティスト | 芸術 180 以上 | — |
| モデル | 美容 140 以上 | — |
| 社長 | お金 500 以上 | — |
| フリーター | じょうけんなし | — |

Credentials need the degree; talent and money do not. A failed exam closes the
賢さ track and leaves four careers plus フリーター open, so studying is one way
to win rather than the only one — and one bad roll never voids a run built on
運動 or 芸術.

弁護士 and 研究者 each need `great`/`good`/`bad`/`terrible` pools of at least
three events, held to every invariant in `lifeJobs.test.ts`: tier-honest,
at most three effects, and outswinging 大学 at both extremes (so best `great`
above +520, worst `terrible` below −500 — both comfortable inside the ±600 /
−550 the existing jobs already sit at).

`JOBS` keeps フリーター last and `requirement: null`; the "is the six jobs"
test becomes an eight-job list.

## Scene

`LifeScene` gains one modal and one splash, each a near-copy of its 就職
counterpart:

- **The exam modal** — built in `buildExamUi`, opened by `refreshExam` on the
  same schedule `refreshJobChoice` uses. One なげる！button; on press it mints
  a roll and writes an `exam` action through `applyExam`. Locked to the turn
  player, like the job modal.
- **The result splash** — `playExamResult`, driven off `log.exam` in the same
  place `playJobChosen` is driven off `log.job`, so the examinee and every
  watcher play the same beat. Shows the die at its rolled face, the bar it had
  to clear, and 合格！ / 不合格… . No stat grid: the exam moves no stats, and
  a grid of six unchanged numbers would say nothing.
- **The turn banner** — an `EXAM_SUFFIX` mirroring `CHOOSING_SUFFIX`, so a
  watcher reads 「◯◯が じゅけんしています」 rather than a frozen board.
- **The job modal** — `renderJobChoice` already paints a row locked when
  `canChoose` is false; passing `graduated` through is the whole change, and a
  degree row locked for want of a degree reads its reason off
  `requirementText`'s new ・学士.

## Glyph preload

Canvas text never reflows, so every character the game can draw must be in the
DotGothic16 preload sample. A new `EXAM_GLYPHS` in the exam module — derived
from its own strings, not hand-written, like `JOB_GLYPHS` — is appended in
`main.ts` beside `LIFE_GLYPHS + JOB_GLYPHS`. 大学's stage name, its event
labels and the new job labels flow into `LIFE_GLYPHS` / `JOB_GLYPHS`
automatically, and the existing glyph tests will catch anything that does not.

## Module layout

A new `src/core/life/exam.ts`, shaped like `jobs.ts`: `UNIVERSITY_STAGE`, the
two pure rule functions, the UI strings, and `EXAM_GLYPHS`. It imports nothing
from `board.ts` at runtime, so the module tree stays a tree; `state.ts` imports
it the way it already imports `jobs.ts`. `board.ts` stays about boards and
their pools.

## Testing

Red/green throughout, pure units before any scene work.

**`exam.test.ts`** — `examRequiredRoll` at every boundary (39/40, 79/80,
119/120, 159/160, 199/200), clamped at both ends, and total over a negative,
`NaN`, or `Infinity` 賢さ. `examPasses` inclusive at the bar. `EXAM_GLYPHS`
covers its own strings. `UNIVERSITY_STAGE === JOB_STAGE - 1`.

**`lifeState.test.ts`** — `mustExam` false in school, true at the head of 大学,
false once examined, true for a legacy player with no `graduated` key; `spin`
rejected while it holds; `takeExam` writing the flag, passing the turn, and
minting a `step: 2` log carrying `exam`; `takeExam` rejecting a roll outside
1..6 and one taken out of stage.

Existing helpers that walk a state forward need one more hurdle: the
`while (state.stage < JOB_STAGE) state = spin(state, 6)` loop in
`lifeState.test.ts` now crosses 大学, so it needs a `while (mustExam(next))
next = takeExam(next, 6)` beside its existing `mustChoose` drain, or every
suite downstream of it stalls at the exam.

**`lifeBoard.test.ts`** — the existing suites cover 大学 automatically through
`describe.each(STAGES)`; the escalation case proves the corridor. The stage
list assertion becomes the five names.

**`lifeJobs.test.ts`** — the eight-job roster; `canChoose` refusing a degree
job to `false` and to a nullish flag and allowing it to `true`;
`requirementText` printing `賢さ350以上・学士`; the outswing case retargeted to
`STAGES[JOB_STAGE - 1]`.

**`lifeRoom.test.ts`** — `mustExamNow` for the turn player, a non-turn player
and a spectator; `applyExam` bumping state and being a no-op out of stage;
`isRenderable` rejecting a non-boolean `graduated`, an `exam` with a
non-integer or out-of-range `roll`/`required`, and a non-boolean `passed`,
while accepting absent and null.

## Out of scope

- A second event pool for 浪人 during 大学.
- 学費: the exam moves no money. Tuition would need a balance pass across all
  five stages, and this change is already reaching into the job roster.
- Showing 大学生 / 学士 in the status panel. The job row is the only career
  line there today, and the degree's whole visible consequence is which rows
  the 就職 modal offers.
