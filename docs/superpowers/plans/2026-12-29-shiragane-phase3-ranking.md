# 白銀 Phase 3: Ranking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status (2026-12-29):** the user approved every recommended answer (D5, D6, D9, D10, R1–R5) on 2026-12-29, relayed by the orchestrator. Build: 4 PRs in order, each from the latest `main`, all behind `?debug=true`. Task 1 is this plan's first PR.

**Goal:** 白銀 scores go to the same online board as 青鳥: a top 5 on the result sheet, a name prompt for a ranked run, and a 白銀 tab on the Ranking screen. The server accepts only scores a run of that length could have reached, including trick bonus.

**Architecture:** The two callables `startRun` and `submitScore` stay and get per-game rules: the run token stores its game, and each game has its own score cap and plausibility check. 白銀's check bounds the score by the furthest distance the speed curve allows in the elapsed time plus the largest bonus the kickers on that distance could pay. On the client, 青鳥's `RankingFlow` becomes game-neutral and `SnowScene` uses it. `RankingScene` gets one tab per game. No Firestore rule changes: the board paths are already keyed by game.

**Tech Stack:** Phaser 4.3.0, TypeScript 5.9, Vitest 4.1, Firebase JS SDK 12.18.0, firebase-functions 7 on Node 24 (asia-northeast1), Firestore, `@aoharu/life-core` (shared leaderboard helpers).

**Spec:** `docs/superpowers/plans/2026-12-29-snowboard.md` §3 and Phase 3 (Tasks 3.1, 3.2), and `docs/superpowers/plans/2026-12-29-shiragane-jumps-tricks.md` J5 (bonus metres are part of the one score). This plan replaces the snowboard plan's Tasks 3.1 and 3.2.

**Baseline:** origin/main `8142f68` ("白銀: kickers in the seeded course and straight jumps (tricks 1/3) (#174)"), read on 2026-12-29. Trick numbers come from PR #176 at `395ec46` (spins and bonus; merged to `main` as `9b3c3f3` later the same day, and Task 1 is built on that). The to-be screenshots come from a throwaway prototype on top of #176 (scratchpad copy, never committed).

## Global Constraints

- No code comments and no lint suppression. Red/green TDD for every task. `unslop-code` before writing code and before reporting done; `unslop-ui` on every UI task with harness shots before and after.
- PRs and commits are in English, one PR per task, Codex review loop, squash merge by the orchestrator only.
- `pnpm lint`, `pnpm test`, `pnpm run build`, `pnpm knip`, `pnpm check:size`, `pnpm check:chunks`, `pnpm --dir functions run build` and the CI emulator job stay green.
- 青鳥's behaviour does not change: same board, same prompts, same copy. Its tests move with the code and keep passing unchanged.
- 白銀 stays behind `?debug=true` (`unreleased: true` in `src/games.ts`) for all of Phase 3. A player without the flag sees no 白銀 tab, row or link.
- Copy is Japanese, short, mostly kana, and reuses the existing strings: `トップ5`, `ランキングを取得できませんでした`, `とうろくに失敗しました`, `なまえを入力`, `もういちど よみこむ`, `まだ だれも とうろくしていません`.
- Type scale `TYPE` only, at most 4 sizes per screen, one primary button per view, radius 12.
- Overlays call `swallowGameInput` (the name prompt already does) and toggle `disableInteractive()`/`setInteractive()` with visibility.

## Review Focus

1. **A cached 青鳥 client from before the deploy calls `startRun({})` with no `gameKey`.** Expected: the run is stored as `bird` and its score is accepted as today. Test: Task 1 `startRun without a game stores bird`, and `a run document without gameKey reads as bird`.
2. **The run token arrives late** (cold start of `startRun`, slow network), so the server's clock starts after the rider did. Expected: an honest run is not rejected as too fast. Test: Task 1 `accepts the furthest honest run when the token was stamped 10 s late`.
3. **The player crashes before `startRun` has answered, or it failed.** Expected: the result sheet shows the score and best at once; the board shows `ランキングを取得できませんでした`; `もう一度` still works. Test: Task 3 `shows the status line when the run token fails` and `a retry asks for a new token`.
4. **The player taps `もう一度` or leaves while the name prompt or the submit is pending.** Expected: nothing from the old run is drawn on the new run's sheet, and the score is not submitted twice. Test: Task 3 `drops a late board when a new run has started`.
5. **A player without `?debug=true` opens ランキング before release.** Expected: 青鳥 only, drawn as today, no tab row. Test: Task 4 `shows no tabs with one visible game`.

---

## 0. As-is (origin/main `8142f68`)

| Piece | Where | What it does today |
|---|---|---|
| Run token | `functions/src/index.ts` `startRun` | Creates `runs/{autoId}` = `{ uid, startedAt, used: false }`, returns `runId`. No game on the token |
| Submit | `functions/src/index.ts` `submitScore`, `scores.ts` `recordRun` | Checks `gameKey ∈ {'bird'}`, integer score 1–999, name 1–10 code points, run id. In one transaction: reads the token, the board and the player's two bests; rejects with `runProblem`; marks the token used; writes what changed |
| Plausibility | `functions/src/runs.ts` `runProblem` | `unknown run`, `not your run`, `run already used`, `too fast` when `now − startedAt < score × 1,222 ms` (one pipe every 220 px at 180 px/s) |
| Top 5 | `leaderboards/{gameKey}` = `{ entries: [{ uid, name, score, at }] }` | One document per game, read by everyone, written only by the function |
| Personal bests | `scores/{gameKey}_all/entries/{uid}` and `scores/{gameKey}_{YYYY}-W{ww}/entries/{uid}` = `{ uid, name, best, at }` | Written on every accepted submit that beats the stored best. The week is ISO, Tokyo time. **Nothing reads the weekly documents today** |
| Firestore rules | `firestore.rules` | `leaderboards/*` and `scores/*/entries/*`: read for all, write for none. `runs/*` falls under the catch-all: no client access |
| 青鳥 client | `BirdScene`, `src/ui/birdRanking.ts` `RankingFlow`, `src/core/runTicket.ts` | Asks for a token when a run starts. On game over: fetches the board, then `submissionFor` decides `skip` (score < 1), `ranked` (prompt for a name, then submit), `name` (no stored name yet: prompt), or `silent` (submit with the stored name, no prompt) |
| Ranking screen | `src/scenes/RankingScene.ts` | One board, heading `青鳥 トップ5`, 5 rows, button `青鳥であそぶ` |
| 白銀 | `SnowScene`, `src/core/snow/` | Local best only (`aoharu:best:snow`). No token, no submit. Score is `floor(z)` today and `floor(z) + bonus` after #176 |

`runs` documents are never deleted (one per started run, about 100 bytes). That is unchanged here and listed under §7.

## 1. Data model after Phase 3

| Path | Change |
|---|---|
| `runs/{id}` | Adds `gameKey: 'bird' \| 'snow'`. A document without it reads as `bird` |
| `leaderboards/snow` | New document, same shape as `leaderboards/bird`. `score` is whole metres including bonus |
| `scores/snow_all/entries/{uid}`, `scores/snow_{week}/entries/{uid}` | New, written by the same `recordRun` code path as 青鳥. No reader in Phase 3 (R2) |
| `firestore.rules`, indexes | No change: the existing matches are keyed by `{gameKey}` and `{board}` |

No migration of stored data: no existing document changes shape, and the missing-field default covers old tokens.

## 2. Server rules per game

```ts
export const GAME_RULES = {
  bird: { maxScore: 999, tooFast: (score, elapsedMs) => elapsedMs < score * MIN_MS_PER_PIPE },
  snow: { maxScore: 99_999, tooFast: (score, elapsedMs) => score > maxSnowScore(elapsedMs) },
} as const;
```

| Check | 青鳥 | 白銀 |
|---|---|---|
| Score shape | integer 1–999 | integer 1–99,999 |
| Token | exists, same uid, not used, **stored game equals the submitted game** (new: `wrong game`) | same |
| Plausibility | `elapsed ≥ score × 1,222 ms` (unchanged) | `score ≤ maxSnowScore(elapsed)` (§3) |
| Name | 1–10 code points after stripping control and format characters | same |

## 3. The 白銀 plausibility rule

The snowboard plan's rule was `score ≤ elapsed_s × 24` (top speed). With trick bonus that rule rejects honest runs: 300 s of riding gives 6,383 m, and the reachable bonus on that distance is 1,780 m, so the best honest score is 8,163 against a limit of 7,200.

New rule, with `s = (elapsed_ms + 10,000) / 1000`:

```
maxDistance(s) = 10·s + 0.06·s²                 while s ≤ 116.67 (speed 10 → 24 m/s at 0.12 m/s²)
               = 1,983.33 + 24·(s − 116.67)     after that
maxKickers(d)  = max(0, floor((d / 20 − 5) / 7) + 1)      one kicker per 7-chunk (140 m) block; blocks start at chunk 5 (100 m)
maxSnowScore   = ceil(maxDistance(s)) + 80 · maxKickers(maxDistance(s))
```

The speed depends only on ride time and the ride clock never runs faster than real time (`dt` is clamped to 50 ms, and a pause stops it), so the client cannot cover more ground than the speed curve allows in the elapsed time. The client steps `z += speedAt(t + dt)·dt` at 1/60 s, which runs up to 0.1 m ahead of the closed formula above, so the limit rounds the distance up; a test steps the client's own `speedAt` against the limit to 600 s. The server counts a kicker from the start of its block (100 m for the first), while the earliest lip is 140 m down the course: looser by at most 80 m, never tighter. `80` is the largest entry of `TRICK_BONUS`. The 10 s grace covers a token stamped late (Review Focus 2).

| Ride time | Furthest distance | Kickers on it (most, seeds 1–50) | Best honest score at 540°/s (main) | Best honest score at 612°/s (PR #179) | Server limit | Limit ÷ best (612°/s) | Old limit (24 m/s) |
|---|---|---|---|---|---|---|---|
| 30 s | 354 m | 2 | 414 | 434 | 736 | 1.70 | 720 |
| 60 s | 816 m | 5 | 996 | 1,016 | 1,554 | 1.53 | 1,440 |
| 90 s | 1,386 m | 9 | 1,726 | 1,826 | 2,480 | 1.36 | 2,160 |
| 120 s | 2,063 m | 14 | 2,603 | 2,903 | 3,584 | 1.23 | **2,880** |
| 180 s | 3,503 m | 25 | 4,463 | 5,223 | 5,904 | 1.13 | **4,320** |
| 300 s | 6,383 m | 45 | 8,163 | 9,703 | 10,384 | 1.07 | **7,200** |
| 600 s | 13,583 m | 97 | 17,443 | 21,063 | 21,744 | 1.03 | **14,400** |

Bold: the old limit is below the best honest score. "Best honest" assumes every kicker is taken with the best trick its airtime allows. At 540°/s (measured on #176 `395ec46`, press on the first airborne step) that is a 360 on every jump and a 540 from 13.3 m/s. At 612°/s (measured on PR #179 `a2aa88f`, best of 16 press delays per kicker) it is a 540 from the first kicker and a 720 from about 19 m/s, so the best honest score comes within 3% of the limit on a 600 s run. The limit still cannot be passed honestly: it allows 80 m, the largest entry of `TRICK_BONUS`, for every kicker block the distance reaches, whatever the spin rate. For scale: the tuning bot's longest run in seeds 1–50 is 7,943 m in 365 s past 56 kickers, and it never spins, so its bonus is 0.

What the rule stops: a score sent sooner than the course allows, a replayed or borrowed token, a 青鳥 token used for 白銀. What it does not stop: a script that waits the right time and sends the limit (25–78% above the best honest score at 540°/s, 3–70% at 612°/s). That is the same bar as 青鳥 today (D6).

The cap of 99,999 is reached after 69 minutes of distance alone.

## 4. Run token flow (白銀)

```
SnowScene                      startRun / submitScore                Firestore
---------                      ----------------------                ---------
tap すべる / もう一度
  runs.next()  ───────────────▶ startRun({ gameKey: 'snow' })
  (run starts at once,          create runs/{id}                ───▶ { uid, startedAt, used: false, gameKey: 'snow' }
   does not wait)        ◀───── { runId }
ride … crash
  result sheet: score, best
  board = fetchTop('snow') ◀──────────────────────────────────────── leaderboards/snow
  top 5 on the sheet
  submissionFor(...)
   'ranked' / 'name' → name prompt
   'silent' → no prompt
  submitScoreOnline('snow', score, name, runId)
               ───────────────▶ submitScore
                                transaction: token, board, bests
                                runProblem(run, claim, now)
                                token.used = true               ───▶ runs/{id}, leaderboards/snow,
                         ◀───── { entries, qualified, best }         scores/snow_all, scores/snow_{week}
  top 5 redrawn, own row yellow
```

The local best (`aoharu:best:snow`) stays the source of the `ベスト` line, so the sheet is complete offline.

## 5. Decisions (recommended answer first)

| # | Decision | Recommended | Why | Trade-off |
|---|---|---|---|---|
| D5 | Score unit and cap | **Whole metres including trick bonus, cap 99,999, per-game rules table on the server** | One number on the HUD, the result sheet and the board (`1,240 m`), as J5 already decided. 青鳥 keeps 999 | The board does not show how much of a score was tricks. The breakdown stays on the player's own result sheet |
| D6 | Anti-cheat depth | **Run token + the §3 limit (exact speed curve, 10 s grace, 80 m per kicker)** | The old 24 m/s limit rejects honest trick runs somewhere between 120 s and 180 s of riding. The new one never rejects an honest run and still refuses anything sent too soon. About 60 lines | A script that waits can post up to the limit, 25–78% above the best honest score. Tighter option: 40 m per kicker (the reachable maximum today) brings that to 4% at 300 s, but a retune that makes a 720 reachable would then need a server change in the same PR. Server-side replay stays out (snowboard plan §3: large) |
| D9 | Ranking screen | **Game names as tabs in the heading row: `青鳥  白銀 … トップ5`. Opens on the game played last, else 青鳥** | No new row, so the sheet keeps its height and 青鳥's rows do not move. One screen for all boards | The heading is no longer a sentence. With one visible game (everyone until release) there are no tabs and the heading stays `青鳥 トップ5` |
| D10 | Release gate | **Release after quality stage 1, tricks Task 3, Phase 3 and the user's iPhone check, in one release PR. That PR also empties the 白銀 boards (R4)** | Phone frame rate is still unverified, and tuning can still move | Release waits for a manual check |
| R1 | Board on the 白銀 result sheet | **Top 5 on the sheet, like 青鳥's game-over panel, own row in yellow** | Seeing the score to beat is the reason to retry | The sheet grows by 140 px (top at 476 of 912), so it covers the rider from the shins down. Smaller option: one line (`ランキング 3位`) and a link to the Ranking screen |
| R2 | Weekly board | **Not shown in Phase 3. The server keeps writing `scores/snow_{week}` as it does for 青鳥** | The data is there when a weekly view is wanted; showing it is a new query and a new control on two screens | An all-time board gets hard to enter as it fills. A weekly view later costs 5 reads per open and needs no migration |
| R3 | When the token is requested | **At run start, without waiting for it (as 青鳥 does)** | The run starts on the tap. The 10 s grace covers a slow answer | A run that crashes before the token answers shows the board late; if `startRun` failed, that run is not submitted |
| R4 | Scores posted before release | **Delete `leaderboards/snow` and `scores/snow_*` in the release step** | Debug-flag scores come from a course and tuning that may still change | Testers lose their pre-release rows |
| R5 | Per-kicker bonus limit pinned to tuning | **A test fails when `TRICK_BONUS`, the speed curve or the kicker spacing in `src/core/snow/tuning.ts` no longer match the server's constants** | 青鳥 already pins `MIN_MS_PER_PIPE` this way (`functions/src/__tests__/runs.test.ts`). The server tests also step the client's own `speedAt` at `STEP_MS` against the limit and check `trickBonus(n) ≤ BONUS_PER_KICKER` for every `n`, so a change to the speed curve or the bonus table fails a `functions` test | A tuning PR that touches those values must also touch `functions/`. Not covered: a second source of bonus metres (anything other than one `trickBonus` per kicker landing) needs a change to `maxSnowScore` in the same PR, and no test forces it |

## 6. Rollout

| Step | PR | Visible to players without `?debug=true` | Deploy note |
|---|---|---|---|
| Task 1 | server rules | Nothing | `deploy.yml` ships hosting and functions together on a push to `main`. Old clients keep working because a missing `gameKey` means `bird` |
| Task 2 | shared client plumbing | Nothing (青鳥 unchanged) | From here 青鳥 sends `gameKey: 'bird'` |
| Task 3 | 白銀 result-sheet ranking | Nothing | 白銀 scores start to reach `leaderboards/snow` from debug players |
| Task 4 | Ranking tabs | Nothing: one visible game, no tabs | — |
| Release (snowboard plan Task 4.1) | drop `unreleased`, empty the 白銀 boards | 白銀 on the menu, 白銀 tab on ランキング | After the user's iPhone check |

Cost per 白銀 run is the snowboard plan §6 row unchanged: 5 reads, at most 5 writes, 2 function calls.

---

## Tasks

### Task 1: Per-game score rules on the server

**Files:**
- Create: `functions/src/snowRules.ts`, `functions/src/__tests__/snowRules.test.ts`
- Modify: `functions/src/runs.ts`, `core.ts` (`isValidScore(v, max)`), `index.ts`, `scores.ts`, `stored.ts`
- Test: `functions/src/__tests__/runs.test.ts`, `core.test.ts`, `stored.test.ts`, `submitScore.test.ts`, `submitScore.emulator.ts`

**Interfaces:**
- Produces: `type GameKey = 'bird' | 'snow'`; `isGameKey(value: unknown): value is GameKey`; `DEFAULT_GAME = 'bird'`; `StoredRun` gains `gameKey: GameKey`; `GAME_RULES: Record<GameKey, { maxScore: number; tooFast(score: number, elapsedMs: number): boolean }>`; `runProblem(run: StoredRun | null, claim: { uid: string; gameKey: GameKey; score: number }, now: number): string | null`; `maxSnowScore(elapsedMs: number): number`, `SNOW_COURSE`, `GRACE_MS`, `BONUS_PER_KICKER`; `isValidScore(v: unknown, max: number): v is number`
- `startRun` accepts `{ gameKey?: unknown }`; `submitScore` request is unchanged

- [ ] **Step 1: Failing tests.**

```ts
it('allows 736 m at 30 s, 5,904 m at 180 s and 10,384 m at 300 s', () => {
  expect([30, 180, 300].map((s) => maxSnowScore(s * 1000))).toEqual([736, 5904, 10384]);
});
it('uses the speed curve and kicker spacing the client ships', ...);   // SNOW_COURSE equals START_SPEED, SPEED_GAIN, MAX_SPEED, CHUNK_LENGTH, RAMP_FIRST_CHUNK, RAMP_PERIOD from src/core/snow/tuning
it('never refuses the stepped client ride with 80 m on every kicker passed, token 10 s late, seeds 1-50, to 600 s', ...);   // steps speedAt at STEP_MS; kickers counted with rampAt
it('never pays more for one landing than the limit allows per kicker, whatever the spin', ...);   // trickBonus(n) for n up to 63
it('accepts the furthest honest run when the token was stamped 10 s late', ...);
it('rejects a snow score of 2,400 at 50 s as too fast and accepts it at 110 s', ...);
it('rejects a bird token used for snow as wrong game', ...);
it('keeps the bird rule: 50 pipes need 50 × 1,222 ms', ...);
it('reads a run document without gameKey as bird', ...);
it('rejects 100,000 for snow and 1,000 for bird as invalid score', ...);
```

Emulator: `startRun({ gameKey: 'snow' })` then `submitScore` after the wait writes `leaderboards/snow` and `scores/snow_all/entries/{uid}` and leaves `leaderboards/bird` alone; `startRun({})` stores `bird`; `startRun({ gameKey: 'chess' })` answers `invalid-argument`.

`snowRules.test.ts` also pins `BONUS_PER_KICKER` to `Math.max(...TRICK_BONUS)` (on `main` since PR #176).

- [ ] **Step 2:** `pnpm test functions/src/__tests__/snowRules.test.ts functions/src/__tests__/runs.test.ts` → FAIL (`maxSnowScore` is not defined).
- [ ] **Step 3: Implement.** `snowRules.ts` holds the §3 formula with its own constants (`GRACE_MS = 10_000`, `BONUS_PER_KICKER = 80`). `runs.ts` keeps `MIN_MS_PER_PIPE` and exports `GAME_RULES`. `index.ts` accepts a game with `isGameKey` (from `runs.ts`, the keys of `GAME_RULES`), validates the score against the game's `maxScore`, and `startRun` stores `gameKey` (missing → `bird`, anything else unknown → `invalid-argument`).
- [ ] **Step 4:** `pnpm lint && pnpm test && pnpm knip && pnpm check:size && pnpm --dir functions run build` → green. The emulator suite runs in CI (`functions-emulator` job).
- [ ] **Step 5:** Commit `feat(functions): per-game score rules and a snow plausibility limit`. PR: the §3 table, the old-client case, no screenshots (no UI).

### Task 2: Game-neutral ranking flow on the client

**Files:**
- Create: `src/ui/gameRanking.ts` (from `src/ui/birdRanking.ts`, deleted), `src/core/gameBoards.ts`
- Modify: `packages/life-core/src/leaderboard.ts` (`qualifies`, `submissionFor` take `maxScore`), `src/firebase.ts` (`startRunOnline(gameKey)`), `src/scenes/BirdScene.ts`, `tools/harness/fakeFirebase.ts`
- Test: `src/__tests__/gameRanking.test.ts` (moved from the Bird ranking test), `packages/life-core` leaderboard tests, `src/__tests__/gameBoards.test.ts`

**Interfaces:**
- Consumes: `startRun({ gameKey })` from Task 1.
- Produces: `interface GameBoard { gameKey: 'bird' | 'snow'; title: string; maxScore: number; format(score: number): string; scene: string }`; `GAME_BOARDS: Record<'bird' | 'snow', GameBoard>` (`bird`: 999, `String`; `snow`: 99,999, `formatMetres`); `class RankingFlow { constructor(board: GameBoard, view: RankingView, runs: Runs) }` with `run(score, current)` unchanged; `startRunOnline(gameKey: string): Promise<StartedRun>`; `submissionFor(entries, uid, score, storedName, maxScore)`; `qualifies(entries, score, uid, maxScore)`

- [ ] **Step 1: Failing tests.** The moved Bird tests construct `new RankingFlow(GAME_BOARDS.bird, view, runs)` and assert the same calls as today (`fetchTop('bird')`, `submitScoreOnline('bird', …)`). New: `a snow flow fetches and submits under 'snow'`; `submissionFor` skips 1,000 for a max of 999 and ranks 1,240 for a max of 99,999; `GAME_BOARDS.snow.format(1240)` is `'1,240 m'`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** Move, add the parameter, pass `GAME_BOARDS.bird` from `BirdScene`. `BirdScene` calls `runTicket(() => startRunOnline('bird'))`.
- [ ] **Step 4:** All checks green. `pnpm shots` and compare `game`, `result` and `ranking` with the shots from `main`: identical apart from animation timing.
- [ ] **Step 5:** Commit `refactor(ranking): make the ranking flow game-neutral`. PR states that 青鳥 is unchanged and shows the identical shots.

### Task 3: Ranking on the 白銀 result sheet

**Files:**
- Create: `src/ui/snowBoard.ts` (the sheet's 5 rows and status line as a `RankingView`)
- Modify: `src/core/snow/screens.ts` (`Screen` gains `board: boolean`), `src/ui/snowSheetLayout.ts` (5 rows of 28 px under the lines), `src/ui/snowSheets.ts`, `src/scenes/SnowScene.ts`, `tools/harness/snowScenarios.ts`, `scenarioNames.ts`, `fakeFirebase.ts`
- Test: `src/__tests__/snowScreens.test.ts`, `snowSheetLayout.test.ts`, `snowBoard.test.ts`, `snowRanking.test.ts`

**Interfaces:**
- Consumes: `RankingFlow`, `GAME_BOARDS.snow`, `runTicket`, `startRunOnline` (Task 2); `scoreOf(ride)` (#176).
- Produces: `snowBoardView(rows: BoardRows): RankingView` where `render(entries, highlight)` paints rank, name and `formatMetres(score)` and colours the highlighted row `#ffd76a`, and `status(text)` shows one line in place of the rows; `SnowSheetLayout` gains `boardYs: number[]`
- Harness scenarios `snow-result-ranked` (own row highlighted), `snow-result-board-failed`

- [ ] **Step 1: Failing tests.**

```ts
it('asks for a snow token when a run starts and a new one on retry', ...);
it('shows the top 5 on the result sheet and highlights the own row after a ranked submit', ...);
it('formats board scores as metres: 2,140 m', ...);
it('shows the status line when the run token fails', ...);            // ランキングを取得できませんでした
it('drops a late board when a new run has started', ...);
it('does not submit a run of 0 m', ...);                                // submissionFor → skip
it('keeps the sheet top at or below the middle of the screen with 2 lines and the board', () => {
  expect(snowSheetLayout(resultWithBoard).top).toBe(476);
});
it('title, loading, paused and failed sheets have no board rows', ...);
```

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** `SnowScene` holds `runs = runTicket(() => startRunOnline('snow'))`, calls `runs.next()` in the same place it starts a ride, and on entering `result` calls `ranking.run(score, () => this.stillCurrent(run))`. The board rows are drawn by `snowBoard.ts` into the sheet the result already builds; rows are placeholders (`1  ...`) until the board arrives, so the sheet does not change height. The name prompt is `promptName` as in 青鳥.
- [ ] **Step 4:** All checks green. `unslop-ui` on `snow-result`, `snow-result-tricks`, `snow-result-ranked`, `snow-result-board-failed` against the plan page: at most 4 type sizes on the sheet, one primary button, rows on the sheet's left and right edges, loading and error states present.
- [ ] **Step 5:** Commit `feat(snow): online ranking on the result sheet`. PR with before/after shots of the result sheet.

### Task 4: Game tabs on the Ranking screen

**Files:**
- Create: `src/core/rankingTabs.ts`
- Modify: `src/scenes/RankingScene.ts`, `src/core/rankingView.ts` (`rankingView(state, format)`), `src/scenes/SnowScene.ts` and `BirdScene.ts` (remember the game played last), `tools/harness/harness.ts`, `scenarioNames.ts`
- Test: `src/__tests__/rankingTabs.test.ts`, `rankingView.test.ts`

**Interfaces:**
- Consumes: `GAME_BOARDS` (Task 2), `visibleGames(games, debug)` from `src/games.ts`.
- Produces: `rankingTabs(visible: GameBoard[], lastPlayed: string | null): { tabs: { board: GameBoard; selected: boolean }[]; heading: string | null }` (`heading` is `'青鳥 トップ5'` when there is one tab, else `null`); `saveLastPlayed(gameKey)`, `loadLastPlayed()` on `aoharu:lastGame`
- Harness scenario `ranking-snow`; `ranking` unchanged

- [ ] **Step 1: Failing tests.**

```ts
it('shows no tabs with one visible game and keeps the heading 青鳥 トップ5', ...);
it('shows 青鳥 and 白銀 with debug, 青鳥 selected by default', ...);
it('opens on the game played last', ...);
it('falls back to 青鳥 when the game played last is not visible', ...);
it('formats 白銀 rows as 2,140 m and 青鳥 rows as 42', ...);
it('a tab tap loads that board and relabels the button 白銀であそぶ', ...);
```

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** Tabs are two `TYPE.title` labels in the heading row, the selected one in the sheet's ink colour with a 3 px `0xf5c242` bar under it, the other in the mute colour; `トップ5` is a `TYPE.label` caption at the right edge. A tap on the other tab reloads the board in place (the generation counter already drops a stale answer). The primary button starts the selected game.
- [ ] **Step 4:** All checks green. `unslop-ui` on `ranking` (pixel-identical to `main`) and `ranking-snow`; tab labels are at least 44 px tall as tap targets; the selected state differs by colour and by the bar.
- [ ] **Step 5:** Commit `feat(ranking): one tab per game`. PR with `ranking` before/after and `ranking-snow`.

### After Task 4: release (snowboard plan Task 4.1, not part of this plan's PRs)

Adds to that task: delete `leaderboards/snow` and every `scores/snow_*` collection (`npx firebase-tools firestore:delete`, run by the user or with their go) before the flag is dropped (R4).

## 7. Risks, out of scope, unverified

| Item | State |
|---|---|
| `startRun` cold-start time in production | **Not measured.** The 10 s grace is a judgement. If a cold start can exceed it, an honest run at the limit would be rejected, which needs a run within 10 s of the furthest possible distance, with every trick landed |
| The limit after a retune | Covered by the pin test (R5) |
| `runs` documents are never deleted | Existing behaviour, unchanged. One small document per started run. A Firestore TTL policy on a new `expireAt` field would fix it; not in this plan |
| Weekly board | Written, not shown (R2) |
| Friends' bests on the result sheet | Out (snowboard plan D8) |
| Result sheet over the richer stage 1 scene | The to-be shots use today's look. Re-shoot in Task 3 after stage 1 lands |
| App Check enforcement on the callables | Not enforced today (`onCall` has no `enforceAppCheck`); unchanged |
