# 人生ゲーム: 就職 — jobs gated by stats

Date: 2026-09-03
Status: approved (design dialogue in-session)

## Summary

Add the game's first decision point. A 就職 square sits mid-board and every
player stops on it exactly once. Stopping there pauses the turn: the player
chooses a job from a list where each job requires a stat threshold, locked
jobs are shown greyed out, and フリーター is always choosable. From then on,
that player's landings draw events from their **job's own event pools** (one
pool per tier) instead of the shared ones. A job has no immediate stat
effect — the job *is* the events you'll live with.

## Gameplay rules

- **就職 square** at board index 8 (inserted; the board grows to 25 squares,
  `GOAL_INDEX` shifts automatically). Label 就職, `tier: null` — the square
  itself deals no event.
- **Everyone stops there**: a jobless player's move is clamped,
  `to = min(position + roll, JOB_INDEX)`, exactly like the existing goal
  clamp. The die shows the true roll; the token stops short.
- **Choosing**: stopping on 就職 does **not** advance the turn. The stopped
  player must choose a job before anyone can spin again. All jobs are listed;
  each shows its requirement; jobs whose threshold the player's current stats
  don't meet are greyed out and dead to input.
- **Jobs** (thresholds tunable; balance target: one lucky pre-就職 event
  should unlock a themed job, 医者 and 社長 are premium):

  | id | label | requirement |
  |---|---|---|
  | doctor | 医者 | 賢さ ≥ 40 |
  | athlete | スポーツ選手 | 運動 ≥ 20 |
  | artist | アーティスト | 芸術 ≥ 20 |
  | model | モデル | 美容 ≥ 20 |
  | president | 社長 | お金 ≥ 150 |
  | freeter | フリーター | none — always choosable |

- **After choosing**, every landing draws from the player's job pools:
  `Record<Tier, LifeEvent[]>`, 3 events per tier per job. Job pools obey the
  same polarity invariant as the shared pools (great/good events must improve
  `score`, bad/terrible must worsen it) and stay within the shared tiers'
  magnitude bands. Each job's events lean into its theme (a doctor's events
  move 賢さ/お金 more often) — flavor and mild specialization, not new
  mechanics.
- The shared `EVENTS` pools keep serving squares before 就職 and any legacy
  jobless player past it.

## State and reducer (`src/core/life/`)

Approach: **derived choice state** — no stored phase field.

- `stats.ts`: unchanged.
- `board.ts`: insert the 就職 square, export `JOB_INDEX`.
- New `jobs.ts` (imports only `stats.ts` types and `Tier` from `board.ts`):
  - `interface Job { id: string; label: string; requirement: { stat: StatKey; min: number } | null; events: Record<Tier, LifeEvent[]> }`
  - `JOBS: Job[]` in display order; `jobById(id): Job | null`;
    `canChoose(job, stats): boolean`.
  - `drawJobEvent(job, tier, draw)` clamped like `drawEvent`.
  - `JOB_GLYPHS`: every label/UI string jobs add, appended to the font
    preload in `main.ts` (job labels, requirement digits are already covered,
    modal/banner/announcement strings).
- `state.ts`:
  - `Player.job: string | null` (job id). `createLife` starts it null.
  - `LifeAction` becomes a union:
    `{ type: 'spin'; roll; draw } | { type: 'choose'; job: string }`.
  - `mustChoose(state)`: the turn player is on `JOB_INDEX` with `job === null`.
  - `reduce`:
    - spin while `mustChoose` → state unchanged (total, like every rejection).
    - spin: clamp at `JOB_INDEX` for the jobless; stopping there deals no
      event and **keeps the turn** on the stopped player;
      `last = { player, roll, from, to, event: null }`.
    - choose: rejected unless `mustChoose`, the id exists, and
      `canChoose` passes (the reducer enforces the gate — deterministic on
      every client). On success: set `job`, advance the turn,
      `last = { player, roll: 0, from: JOB_INDEX, to: JOB_INDEX, event: null, job }`.
    - event draws: landing player with a job draws from
      `drawJobEvent(jobById(player.job), tier, draw)`; jobless draws stay on
      the shared `drawEvent`.
  - `TurnLog` gains optional `job?: string` — present only on a choose log,
    so every client can announce 「◯◯は医者になった！」.

## Room and validation (`room.ts`, Firestore)

- `applySpin` generalizes to `applyAction(room, action)` (same body — the
  reducer handles both variants). Existing callers renamed.
- `mustChooseJob(room, clientId)`: playing, renderable, my turn, and
  `mustChoose(state)` — drives the scene's modal.
- `isMyTurn` already covers the choose action's authorization (turn owner).
- `isRenderable` additions, total as ever:
  - `player.job` must be `null`, absent (legacy document), or a known job id.
  - `last.job`, when present, must be a known job id.
- **No Firestore rules change**: the rules cannot inspect individual players
  today and gain nothing new to check; `isRenderable` remains the second
  layer.
- Legacy documents (no `job` key) read as jobless and stay total everywhere.

## Scene (`LifeScene.ts`)

- When the walk animation ends on 就職 for a jobless player:
  - **The chooser** (that client) gets an in-scene job modal, built like the
    event popup: title しょくぎょうをえらぶ, six rows of label + requirement
    (e.g. 賢さ40 — フリーター shows none), locked rows greyed. Interactivity
    toggles with visibility (`disableInteractive`/`setInteractive` — hidden
    Phaser containers still hit-test). Tapping a live row commits the choose
    action through the same version-guarded `commitRoom` path as a spin.
  - **Everyone else** sees a banner 「◯◯がしょくぎょうをえらんでいます」in
    place of the spin button.
- When a `last` with `job` arrives, all clients show a brief announcement
  「◯◯は(job label)になった！」— no walk, no event popup (from == to).
- The status panel shows each player's job label (or nothing while jobless).
- The spin button never shows while `mustChooseJob` — the modal owns the
  chooser's turn.

## Testing (red/green TDD throughout)

- `jobs.test.ts` (new):
  - every job has all four tiers, each with ≥ 1 event;
  - job pools obey the tier-polarity invariant (same test shape as the
    shared pools');
  - `canChoose` thresholds; フリーター choosable at `START_STATS`;
  - `drawJobEvent` clamps a draw of 1.
- `lifeState.test.ts` additions:
  - a jobless roll past 就職 stops on it, deals no event, keeps the turn;
  - spin while must-choose is a no-op;
  - choose sets the job, advances the turn, records `last.job`;
  - choose rejected: not on 就職 / already employed / unknown id /
    requirement unmet;
  - post-job landings draw from the job's pool; pre-就職 landings from the
    shared pool.
- `lifeRoom.test.ts` additions:
  - `applyAction` folds a choose;
  - `mustChooseJob` per client;
  - `isRenderable`: accepts job null/absent/valid, rejects garbage ids and
    non-strings; same for `last.job`.
- Glyph coverage: `LIFE_GLYPHS + JOB_GLYPHS` covers every drawable string
  (extend the existing glyph test if present).
- UI verified in the browser harness by driving `game.step()` manually (the
  automation tab's rAF is frozen), including the two-client path: one client
  chooses, the other sees the banner then the announcement.

## Out of scope

- Changing jobs later (転職 squares).
- Salaries or any per-turn job income.
- Job effects on the final score beyond what events already do.
