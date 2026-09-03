# 人生ゲーム: 就職 — jobs gated by stats

Date: 2026-09-03
Status: approved (design dialogue in-session; relocated onto the stages
architecture of PR #36 after the original single-board draft)

## Summary

Add the game's first decision point. 就職 happens at the moment the match
advances into the 社会人 stage: before their first spin there, every player
must choose a job. Each job requires a stat threshold, locked jobs are shown
greyed out, and フリーター is always choosable. From then on, that player's
landings draw events from their **job's own event pools** (one pool per
tier) instead of the 社会人 stage's shared ones. A job has no immediate stat
effect — the job *is* the events you'll live with.

The original draft placed a 就職 square mid-board; the game has since grown
four stage boards (高校1年 → 社会人), and the stage transition into 社会人
is that design's natural home: every player already "stops" there (the stage
turns over only when the last player reaches ゴール), and three school
stages of accumulated stats give the thresholds something real to gate on.

## Gameplay rules

- **When**: the match enters 社会人 (stage index 3, `JOB_STAGE`). On each
  player's first 社会人 turn, instead of spinning they choose a job; the
  choice consumes the turn. With four players the first 社会人 round is the
  four choices, in turn order, then spinning resumes with player 0.
- **Choosing**: while the turn player is jobless in 社会人, spins are
  rejected by the reducer; only a choose action moves the game on. The
  choosing player sees a modal listing all jobs with their requirements;
  jobs whose threshold their stats don't meet are greyed out and dead to
  input. Everyone else sees 「◯◯がしょくぎょうをえらんでいます」 in the
  turn banner, then 「◯◯は(職業)になった！」 as a splash when the choice
  lands.
- **Jobs** (thresholds tunable; balance target: a player who leaned into a
  stat through school qualifies for its themed job, 医者 and 社長 are
  premium):

  | id | label | requirement |
  |---|---|---|
  | doctor | 医者 | 賢さ ≥ 350 |
  | athlete | スポーツ選手 | 運動 ≥ 140 |
  | artist | アーティスト | 芸術 ≥ 180 |
  | model | モデル | 美容 ≥ 140 |
  | president | 社長 | お金 ≥ 500 |
  | freeter | フリーター | none — always choosable |

  Thresholds were tuned with a 10,000-run Monte Carlo of the three school
  stages (throwaway script): ~58% of players qualify for at least one
  themed job, athlete/artist/model each land ~17-21%, and 医者 (~14%) and
  社長 (~7%) stay premium.
- **After choosing**, every 社会人 landing draws from the player's job
  pools: `Record<Tier, LifeEvent[]>`, 3 events per tier per job. Job pools
  obey the same invariants as the stage pools — great/good events strictly
  improve `score`, bad/terrible strictly worsen it, at most 3 effects per
  event — and keep the stage-escalation promise: each job's best `great`
  outswings 高校3年's, and its worst `terrible` undercuts 高校3年's, exactly
  the comparison the existing escalation test makes for 社会人.
- The 社会人 stage's own shared pools remain, serving only a legacy player
  (a document from before jobs existed) who spins jobless there.

## State and reducer (`src/core/life/`)

Approach: **derived choice state** — no stored phase field.

- `stats.ts`, `board.ts`: unchanged. No board change at all — 就職 is the
  stage transition, not a square.
- New `jobs.ts` (runtime import of `stats.ts` only; type-only imports from
  `board.ts`, so no module cycle):
  - `interface Job { id: string; label: string; requirement: { stat: StatKey; min: number } | null; events: Record<Tier, LifeEvent[]> }`
  - `JOBS: Job[]` in display order; `JOB_STAGE = 3`;
    `jobById(id: unknown): Job | null`; `canChoose(job, stats): boolean`;
    `requirementText(job): string` (e.g. 賢さ300以上 / じょうけんなし);
    `drawJobEvent(job, tier, draw)` clamped like `drawEvent`;
  - `JOB_GLYPHS`: every character jobs add to the drawable set (labels,
    event labels, modal/banner/splash copy), appended to `LIFE_GLYPHS`
    wherever it is preloaded.
- `state.ts`:
  - `Player.job: string | null` (job id). `createLife` starts it null.
  - `LifeAction` gains `{ type: 'choose'; job: string }`.
  - `mustChoose(state)`: not finished, `stage === JOB_STAGE`, and the turn
    player's `job == null` (absent tolerated — legacy documents). Total.
  - `reduce`:
    - spin while `mustChoose` → state unchanged.
    - choose: rejected unless `mustChoose`, the id is a known job, and
      `canChoose` passes (the reducer enforces the gate — deterministic on
      every client). On success: set `job`, pass the turn via `nextTurn`,
      `last = { player, roll: 0, from: position, to: position, event: null,
      advancedFrom: null, step: 2, job: id }` — born closed, no popup.
    - event draws: a landing player with a job draws from
      `drawJobEvent(jobById(player.job), tier, draw)`; jobless draws stay
      on the stage's `drawEvent`.
  - `TurnLog` gains optional `job?: string` — present only on a choose log,
    absent on spin logs (never `undefined`-valued: Firestore rejects it).

## Room and validation (`room.ts`, Firestore)

- New `applyChoose(room, job)` mirroring `applyAdvance`.
- New `mustChooseJob(room, clientId)`: `isMyTurn` && `mustChoose(state)` —
  drives the scene's modal.
- `isRenderable` additions, total as ever: `player.job` must be absent,
  null, or a known job id; `last.job` must be absent, null, or a known job
  id. Everything else already validates a choose log (from == to, roll 0,
  step 2 all pass the existing checks).
- **No Firestore rules change**: the rules cannot inspect individual
  players and gain nothing new to check; `isRenderable` remains the second
  layer. Legacy documents (no `job` keys) stay renderable and read as
  jobless.

## Scene (`LifeScene.ts`) and UI helpers

- **Job modal** (`jobUi`, built like `statusUi`): title
  しょくぎょうをえらぶ, one row per job — a button carrying the job label
  with its requirement in small text — locked rows dimmed and
  non-interactive (interactivity toggled with visibility: hidden Phaser
  containers still hit-test). Opens only on the choosing player's device,
  via a `refreshJobChoice()` that runs at the same points as `refreshSpin`
  and respects the same guards (halted, animating, pending queue, other
  overlays). Tapping a live row commits `applyChoose` through
  `commitOrRestore`, rows disabled while the write is in flight.
- **Choose log replay**: `playTurn` branches on `log.job` before the
  die/walk path — no die, no walk; close the modal if it is this device's,
  splash 「◯◯は(職業)になった！」, then `finishTurn`.
- **Turn banner**: while another player must choose,
  「◯◯がしょくぎょうをえらんでいます」.
- **Status panel**: the job label sits under each player's pawn.
- **Stage heading**: your own job joins it — 社会人・医者.
- **Board buttons**: `boardButtons` gains `job`: リセット stays live under
  the modal (the same stranding argument as the event popup — only the
  chooser can act, and they may close their tab), ステータス goes dead.
- **`refreshSpin`** treats the job modal as an overlay: ルーレット never
  arms under it.

## Testing (red/green TDD throughout)

- `jobs.test.ts` (new): all four tiers populated per job with ≥ 3 events;
  polarity, ≤ 3 effects, escalation vs 高校3年; `canChoose` thresholds and
  フリーター at any stats; `jobById` total on garbage; `drawJobEvent`
  clamps a draw of 1; `JOB_GLYPHS` covers every job-drawn character.
- `lifeState.test.ts` additions: spin rejected while must-choose; choose
  sets the job, passes the turn, records `last.job` born closed; choose
  rejected outside 社会人 / already employed / unknown id / requirement
  unmet; 社会人 landings draw from the job's pool; school landings and
  legacy jobless 社会人 landings draw from the stage pool; four players
  choose in turn order before any 社会人 spin.
- `lifeRoom.test.ts` additions: `applyChoose` folds a choose;
  `mustChooseJob` per client and phase; `isRenderable` accepts job
  absent/null/valid on players and logs, rejects garbage.
- `lifeEvent.test.ts` (or its home): `boardButtons` with `job` open.
- Balance: a Monte Carlo over the school stages (scratchpad script, not
  committed) tunes the thresholds before the PR.
- UI verified in the browser harness by driving `game.step()` manually
  (the automation tab's rAF is frozen), including the two-client path: one
  client chooses, the other sees the banner then the splash.

## Out of scope

- Changing jobs later (転職).
- Salaries or any per-turn job income.
- Job effects on the final score beyond what events already do.
