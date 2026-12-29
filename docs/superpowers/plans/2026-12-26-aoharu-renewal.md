# aoharu Renewal (effects, online, ranking, friends) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep aoharu 2D. Add richer effects, a cheat-resistant turn-based online mode with several rooms and presence, rankings for both games and friends. Do the refactoring and code hygiene first wherever they lower the risk of those features: split files, remove type escapes and private-access tests, delete stale docs and dead exports, untrack generated files, and audit the console calls.

**Architecture:** Firebase stays the backend. The client stops writing game state: a callable Cloud Function owns turn order, dice and draw randomness, and every write to rooms, scores and friends. Players get a Firebase Anonymous Auth uid, with optional Google linking. Realtime Database is added only for presence (`onDisconnect`). Phaser 4's filters plus the existing tweens and particles provide the effects. No Rive or Spine.

**Tech Stack:** Phaser 3.90.0 → 4.3.x, TypeScript 5.9.3, Vite 6.4.6, Vitest 4.1.12, Biome 2.5.11, pnpm 11.18.0, Firebase JS SDK 12.18.0, firebase-functions 7.4.0 / firebase-admin 14.5.1 on Node 24 (gen2, asia-northeast1).

**Spec:** the 2026-12-26 renewal brief (goals: keep 2D, richer effects, stronger turn-based online, ranking and friends). This document doubles as its design record (§0–§3). Before a phase starts, write that phase's own spec under `docs/superpowers/specs/` and settle the decisions in §5 that block it.

**Baseline:** origin/main `0a18e7d02f25f8d4ae772a27a38b155490d6a0bf` (2026-12-22 11:39 +0900, "deps: bump semver to 7.8.6 … (#99)"). Every file:line below refers to that SHA. Facts were checked on 2026-12-26.

**Status (checked 2026-12-27 on origin/main `b169ac5`):** D1–D10 and D12–D20 approved 2026-12-27; D21 decided 2026-12-27 as a recommended implementation detail under the approved plan (host reset stays available); D11 awaits user confirmation. Merged: C0 (#100 `f5d8f08`, which kept `plans/2026-11-22-audit-checks.md` because it still lists open ops checks), 1.1 (#101 `3c93ee7`), 1.2 (#102 `3ca8aaf`), 1.3 (#103 `b169ac5`). Line numbers in unmerged tasks still refer to `0a18e7d`; re-locate them before starting.

## Global Constraints

- No code comments and no lint suppression. That rules out `biome-ignore`, `@ts-ignore`, `@ts-expect-error`, and rules turned off for one place (user CLAUDE.md).
- Red/green TDD: write a failing test first, then the minimal code, then refactor.
- PRs and commits are written in English. Each PR goes through the Codex review loop before it is squash-merged.
- `pnpm lint`, `pnpm test`, `pnpm run build`, `pnpm --dir functions run build` and the emulator job must stay green (`.github/workflows/ci.yml`).
- Rendering stays 2D. Nothing 3D gets in: no WebGL 3D libraries and no Three.js. One exception, approved 2026-12-29 (snowboard plan D1): 白銀 may use Three.js inside its own lazily loaded chunk, and nothing from `three` may reach the `main` chunk (`docs/superpowers/plans/2026-12-29-snowboard.md`).
- Inset safe areas inside the Phaser scene. The canvas stays full-bleed (memory: safe-area-handled-in-scene).
- Overlays must toggle `disableInteractive()`/`setInteractive()` along with their visibility, and DOM overlays must call `swallowGameInput` (memory).
- Production changes (enabling Auth or RTDB, enforcing App Check, budgets) are console or IaC steps that the user approves. No PR changes production config by itself.
- Every implementer and worker invokes `unslop-code` before writing code and before reporting done. No file grows past about 400 lines and no function past about 40.
- No type escapes (`as unknown`, `as any`, `@ts-*`). External data is parsed at the boundary. Tests use typed builders and fakes and never use bracket access to private members.
- Every client call that needs `request.auth` (callables, owner-only reads, RTDB writes) goes through `src/firebase.ts`, which awaits `currentUid()` first. No scene assumes another scene already signed in: a visitor can open Bird, Ranking or Friends without ever opening 人生ゲーム.
- The one directive kept is `rules_version = '2';` (`firestore.rules:1`), which the rules language requires.

## Review Focus

1. **Two tabs, one uid.** Anonymous Auth gives both tabs of one browser the same uid. Expected: the second tab joins as a spectator of the same seat and never double-acts. Test: PR 3.3, `lifeAction` rejects a duplicate `spin` with the same `expectedSeq`.
2. **Reconnect mid-reveal.** A player drops while `last.step < 2`. Expected (D20, D21): while the reveal shows, only the roller's advance and host reset pass; once `turnDeadline + 30_000` passes with the roller offline, any member may advance it, one step at a time (skip stays blocked until the reveal ends), and the returning player sees the current state with no replay loop. Test: PR 3.5, `stalledReveal` at the grace boundary.
3. **Old client after cutover.** A cached old bundle subscribes to `rooms/life` and tries `commitRoom`. Expected: the rules deny the write, the old UI shows `せつぞくできません` (`src/scenes/LifeScene.ts:902-913`) and doesn't crash. Test: PR 3.3 rules test, legacy write denied.
4. **Storage cleared.** An anonymous player clears storage and gets a new uid. Expected: friends and rank are gone, which the friends screen states up front (D5), and the old uid's scores stay as unlinked rows. Test: PR 5.1 view-model test for the guest banner.
5. **Effects on a low-end phone.** Particle bursts during the ceremony overlap the confetti. Expected: the live particle count stays under the budget and frames hold. Test: PR 2.2, `particleBudget` caps the emitters.
6. **Malformed or legacy room document.** A room document misses `names`, has `step: undefined`, or has a string where a number belongs, as old rooms and hand-edited documents do. Expected: `parseRoom` returns `null` or a normalized `Room`, and the scene shows `エラー` instead of throwing. Test: Task 1.5 moves today's 47 malformed-data cases onto `parseRoom(unknown)`.

---

## 0. Current state at 0a18e7d

### 0.1 Stack (versions in the lockfile, not the ranges)

| Item | package.json | pnpm-lock.yaml |
|---|---|---|
| phaser | `^3.80.0` (`package.json:17`) | **3.90.0** (`pnpm-lock.yaml:1308`). The brief's "3.80" is the range floor, not what ships. |
| firebase (web) | `^12.18.0` | 12.18.0 (`:1042`) |
| typescript | `^5.6.0` | 5.9.3 (`:1483`) |
| vite / vitest | `^6.4.6` / `^4.1.12` | 6.4.6 / 4.1.12 |
| @biomejs/biome | `^2.5.11` | 2.5.11 |
| firebase-functions / firebase-admin | `^7.4.0` / `^14.5.1` (`functions/package.json`) | 7.4.0 / 14.5.1 |
| Node | volta 26.13.1 (web), engines 24 (functions) | functions deployed on `nodejs24`, gen2 (`gcloud functions list`) |
| pnpm | `packageManager: pnpm@11.18.0` | n/a |

Build output: `main` 1,608 kB (378.7 kB gzip) and `firebase` 616 kB (161 kB gzip) (`pnpm run build`, 2026-12-26).

### 0.2 Scenes and the LifeScene hotspot

`src/main.ts:51` registers `[MenuScene, BirdScene, LifeScene, LifeLobbyScene]`. 人生ゲーム is `unreleased: true` (`src/games.ts:30`) and only shows with `?debug=true` (`src/core/debug.ts:2`).

| File | Lines |
|---|---|
| `src/scenes/LifeScene.ts` | **3,092** |
| `src/core/life/room.ts` | 575 |
| `src/core/life/state.ts` | 533 |
| `src/ui/lifeChrome.ts` | 500 |
| `src/scenes/BirdScene.ts` | 466 |
| `src/scenes/MenuScene.ts` | 426 |
| `src/scenes/LifeLobbyScene.ts` | 282 |

LifeScene responsibilities by range:

| Range | Responsibility |
|---|---|
| 1–297 | imports plus about 130 layout and timing constants |
| 298–419 | about 95 fields: 9 overlay containers, timers, net state |
| 432–576 | `create()`: buttons, `subscribeRoom` (555), stall ticker (561) |
| 836–1019 | **net plus turn queue**: `onRoom`, `drain`, `isSameTurn`, `playTurn` |
| 1020–1225 | rendering of tokens, stats, status, stall banner and turn banner |
| 1226–1270 | `commitOrRestore` (6 s stall restore) and `takeTurn` (**client RNG at 1258–1259**) |
| 1271–1440 | dice tumble, throw and walk animation |
| 1441–1942 | reveal, splash, stage advance, job, exam, card and rest animations |
| 1943–2093 | result screen and rank ceremony |
| 2155–3091 | panel builders (event, status, job, exam, result, hand, pause) and active toggles |

Effects inventory: LifeScene has 31 tween or particle call sites, MenuScene 11 and `lifeChrome.ts` 6. There are 4 particle emitters: exam burst `LifeScene.ts:1846`, `starBurst` 2209, `puffBurst` 2217 and `confetti` 2538. There is 1 geometry mask (749). There are 0 shaders, 0 pre/post FX, 0 camera effects and 0 physics. BirdScene has 0 tweens.

### 0.3 Online sync: the single `rooms/life` document

- **Shape** (`src/core/life/room.ts:28-35`): `{phase:'lobby'|'playing', seats:(clientId|null)[4], names:(string|null)[4], owners:clientId[], state:LifeState|null, version:int}`.
- **Who writes:** every client writes the whole document through `runTransaction` (`src/firebase.ts:89-98`). The transaction rejects the write if `version` moved. Writers: lobby claim, release, start and reset (`LifeLobbyScene.ts:98,105,249,267,278`), turn actions (`LifeScene.ts:1241`) and reset from the result screen or pause menu (`LifeScene.ts:2528,2569,2842`).
- **Write frequency:** one write per action. A turn is `spin` plus up to two `advance` reveal steps (`state.ts:505,525-533`), plus job, exam, card and rest actions. Model estimate: about 95 writes per player per game (5 stages × 29 squares ÷ 3.5 average roll ≈ 41 spins, plus about 50 advances, plus about 5 others), so **about 380 writes for a 4-player game**.
- **Conflicts:** optimistic version check only. A rejected write calls `restore()` (`LifeScene.ts:1226-1250`). The lobby just logs (`LifeLobbyScene.ts:275-280`).
- **Turn ownership:** checked **only on the client** (`isMyTurn`, `room.ts:248-253`). The rules check shape and `version == old+1` and nothing else (`firestore.rules:9-45`).
- **Randomness:** the client rolls (`Math.random`, `LifeScene.ts:1258-1259,2487,2993`), so a modified client picks its own rolls and card draws.
- **Disconnects:** no presence. `tableStalled` shows a "waiting on X" banner after 10 s with no change (`src/ui/lifeStall.ts:1-17`). The only way out is リセット, which anyone can press at any time.
- **Identity in the room:** `clientId` is a random UUID in localStorage (`src/core/clientId.ts`).

### 0.4 Leaderboard (青鳥 only)

- Storage is `leaderboards/{gameKey}.entries[]`, top 5 of `{name, score, at}` (`functions/src/core.ts:1-18`).
- The write path is the callable `submitScore` (`functions/src/index.ts:16-40`, `maxInstances: 1`). It validates `gameKey ∈ {'bird'}`, `score` as an integer 1–999 and the name at 1–10 code points with control characters stripped. Firestore rules deny client writes (`firestore.rules:4-7`).
- Anti-cheat: none beyond the range check. There is no auth and no run token, `enforceAppCheck` is not set, and any caller can post 999. Names aren't unique, so anyone can post as anyone.
- Reads: `fetchTop` on the menu (`MenuScene.ts:361-365`) and at game start (`BirdScene.ts:133`). The live board has 5 entries (screenshot `asis-ranking-live.png`).

### 0.5 Auth and identity

- **No Firebase Auth anywhere.** The project's Identity Toolkit config returns `CONFIGURATION_NOT_FOUND`, which means Auth was never set up (admin v2 `projects/aoharu-34d5b0/config`, 2026-12-26).
- A player is a localStorage `aoharu:clientId` UUID (`src/core/clientId.ts:1-22`) plus a free-text name (`aoharu:life:name`, `src/core/playerName.ts:1`).
- What follows for ranking and friends: no stable or verifiable identity exists, rules can't say "only you", and clearing storage starts a new player.

### 0.6 Rules

| Path | Allows | Gap |
|---|---|---|
| `leaderboards/{gameKey}` (`:4-7`) | read by anyone, no client writes | unauthenticated reads with no cap (cost) |
| `rooms/life` (`:9-15`) | read by anyone; anyone may create or update if the shape is valid and `version+1`; no delete | **anyone can rewrite seats, owners and state, or reset** |
| `suggestions/{id}` (`:47-50, 52-65`) | create only, text 1–40, enum stage and tier, `createdAt == request.time` | no rate limit (spam costs writes) |
| everything else (`:67-69`) | denied | n/a |

There are no Storage or RTDB rules files (`firebase.json`). The RTDB Management API is disabled on the project, so no RTDB instance is in use.

### 0.7 Cloud Functions and the platform

- `submitScore` is gen2 on nodejs24, Cloud Run service `submitscore` revision `submitscore-00012-von`, base image `serverless-runtimes/google-24-full/runtimes/nodejs24` (`gcloud run services describe`, 2026-12-26).
- For context only: the nightly `deployed-image` job (`.github/workflows/audit-nightly.yml`, Trivy HIGH/CRITICAL) fails on known Go stdlib CVEs in the buildpacks launcher inside that image. Nothing in this plan changes that, but every new function adds another image the job must scan (see R9).
- **App Check:** enforcement is `UNENFORCED` for both Firestore and Identity Toolkit (`firebaseappcheck v1 services`, 2026-12-26). The client initializes reCAPTCHA Enterprise (`src/firebase.ts:29-42`).
- Billing is enabled (Blaze). Whether a budget alert exists is **unknown**: the Budget API can't be read with the current credentials. PR #18 ("Drop stopBilling; keep maxInstances and use a native spend cap", 2026-08-29) suggests a spend cap was set in the console, so check it before acting on D11.

### 0.8 Measured usage and cost exposure

Measured (Cloud Monitoring, 42 days to 2026-12-26): **8 Firestore document reads, 0 writes, 1 `submitscore` request**.

| Scenario (assumptions) | Reads/day | Writes/day | Firestore $/month |
|---|---|---|---|
| Today (measured) | 0.2 | 0 | $0 |
| Launch: 20 four-player games plus 200 bird sessions per day | 40,420 | 8,020 | $0 (inside the 50k reads / 20k writes daily free tier) |
| 10x: 200 games plus 2,000 sessions per day | 404,200 | 80,200 | about $6.1 ($4.0 reads + $2.1 writes) |
| Abuse: one script reading `leaderboards/bird` 50 times a second | 4.3 M | 0 | about $49 |

Model: about 2,000 reads and 400 writes per 4-player game. Each of about 400 commits costs 1 transaction read, 1 write, and 4 listener reads. A bird session costs about 2.1 reads. Rates: free tier 50,000 reads, 20,000 writes and 20,000 deletes per day ([Firestore pricing](https://cloud.google.com/firestore/pricing), checked 2026-12-26). Tokyo rates of $0.038 per 100k reads and $0.115 per 100k writes come from a third party ([dev.to, data as of 2025-07-09](https://dev.to/apstndb/is-spanner-really-that-expensive-the-surprising-break-even-point-with-firestore-2ma9)). **Confirm them against the official Tokyo row.**

### 0.9 Tests and CI

- 50 web test files with **1,416 passing tests** (`vitest run --dir src`). Functions have 3 files with **34 tests**, plus an emulator suite (`functions/src/__tests__/submitScore.emulator.ts`) run in CI with `firebase-tools@15.28.2 emulators:exec`. Test runs: 2026-12-26.
- Tests mock `phaser` (9 files, for example `src/__tests__/lifeStatus.test.ts:25`) and call scene methods on stub objects.
- **There are no Firestore rules tests.**
- CI (`ci.yml`) runs lint, test, build and the functions typecheck, then functions on Node 24, the emulator job, `pnpm audit --prod`, and the action-pin checker. `deploy.yml` deploys hosting, functions and rules on push to main. The nightly audit adds the dev audit, the deployed-image SBOM scan and the runtime check.

### 0.10 Code hygiene baseline (the seven unslop items plus the vite reference)

Each count below was checked on 0a18e7d on 2026-12-26 with the command shown.

| # | Item | User's number | Verified | Command / source |
|---|---|---|---|---|
| 1 | Large files | LifeScene 3092 | **3,092** ✔. Source files over 400 lines: `LifeScene.ts` 3,092, `room.ts` 575, `state.ts` 533, `lifeChrome.ts` 500, `BirdScene.ts` 466, `board.ts` 458, `MenuScene.ts` 426. Test files over 400: `lifeStatus.test.ts` **3,227**, `lifeState.test.ts` **2,035**, `lifeRoom.test.ts` **1,759**, `lifeEvent.test.ts` **412** (next is `scripts/audit/__tests__/runtime.test.ts` at 395). 38 functions run over 40 lines: the longest are `isRenderable` at **292** (`room.ts:262-553`), `LifeScene.create` 144 (`:432-575`) and `reduce` 107 (`state.ts:408-514`). | `wc -l`; TypeScript AST scan over `git ls-files '*.ts'` |
| 2 | `as unknown` | 57 | **57** ✔ (54 `as unknown as` and 3 plain `as unknown`/`as unknown[]`). By class: **production global access 2**, **external-data fixtures 47**, **test convenience 8** (table below). | `git grep -n "as unknown" -- '*.ts'` |
| 3 | Bracket access to private members | ~104 | **104** private-member accesses in 8 files: `lifeStatus.test.ts` 86, `rewardOverlay` 4, `lifeLobbyRouting` 3, `lifeStall` 3, `lifeLobbyPrompt` 3, `rankingFlow` 3, `lifeBgmRecovery` 1, `menuBoards` 1. There are 10 more data-key brackets (`['last']`, `['stats']` and so on) that `biome check --write` rewrites. The override is `biome.json:25-35`. | regex `[\w)]\['name'\]` over the test dirs, matched against the `private` members of `src/scenes`, `src/ui` (114 hits in all) |
| 4 | Stale docs | n/a | 31 files under `docs/superpowers/` (19 plans, 12 specs). **30 are implemented** (each maps to merged PRs #3–#99). Keeper: this plan. Nothing outside `docs/` refers to them: `git grep "docs/" -- ':!docs/'` is empty, and there is no CLAUDE.md or AGENTS.md. The only links are plan → spec inside `docs/`. | `git grep`, `git log` |
| 5 | Tracked generated files | `.pyc` | 1 file: `.github/scripts/__pycache__/test_check_action_pins.cpython-310.pyc` (added in #84). `.gitignore` has no `__pycache__/`, `*.pyc` or `.DS_Store`. `git ls-files -ci --exclude-standard -x '__pycache__/' -x '*.pyc' -x '.DS_Store'` lists exactly that file. | `git ls-files` |
| 6 | `console.*` | 12 | **12** ✔. 7 in `scripts/audit` (CLI output, consumed by `audit-nightly.yml`) and 5 browser `console.warn` calls. Keep or remove for each is in the table below. | `git grep -nE "console\." -- '*.ts' ':!*__tests__*'` |
| 7 | Dead code | n/a | Tool: **knip 6.58.0** (ts-prune is in maintenance mode and points to knip; [ts-prune README](https://github.com/nadeesha/ts-prune)). Dry run with explicit entries: **0 unused files, 0 unused dependencies, 10 unused exports and 3 unused exported types**. All 13 are still used inside their own file, so the fix is to drop `export`, not delete code. Production mode (`--production`) adds **57 exports and 2 types used only by tests**; Task 1.6 deals with those. | `pnpm dlx knip@6.58.0 --config knip.json --no-progress` and the same with `--production` |
| – | Vite reference | n/a | `src/vite-env.d.ts:1` is the only directive. Deleting the file and adding `"types": ["vite/client", "node"]` to `tsconfig.json` passes `tsc --noEmit`, `biome check` and 1,416 tests, verified in this worktree and then reverted. 0 source comments remain. | `pnpm exec tsc --noEmit` |

`as unknown` by class:

| Class | Count | Where | Replacement |
|---|---|---|---|
| Production global access | 2 | `src/firebase.ts:32` (`FIREBASE_APPCHECK_DEBUG_TOKEN`), `src/main.ts:56` (`window.game`) | `Object.assign(self, { FIREBASE_APPCHECK_DEBUG_TOKEN: true })` and `Object.assign(window, { game })`. Verified: `tsc` passes. Task C0. |
| External-data fixtures (malformed or legacy Firestore documents fed to validators) | 47 | `lifeRoom.test.ts` 28, `lifeState.test.ts` 7, `lifeEvent.test.ts` 6, `lifeStatus.test.ts` 4, `lifeCards.test.ts:64` 1, `lifeTheme.test.ts:142` 1 | The validators take typed input (`isRenderable(room: Room)` `room.ts:262`, `revealStep(log: TurnLog)` `state.ts:518`, `othersLine` `lifeEvent.ts:12`, `turnKind` `:70`, `eventCue` `:103`, `dieIcon` `lifeTheme.ts:80`, `isMatchLive`, `nameAt`), so tests cast garbage into those types. They become parsers over `unknown` (`parseRoom`, `parseTurnLog`, `parseEvent`), called at the boundary where there are 4 more unchecked casts today: `src/firebase.ts:54,82,90` and `functions/src/index.ts:35`. Tests then pass raw literals with no cast. Task 1.5. |
| Test convenience | 8 | `lifeChrome.test.ts:32-34,51-53` (6 scene stubs), `lifeStall.test.ts:129`, `lifeStatus.test.ts:898` | Narrow `popIn` and `restOverlay` parameters to the members they use (`Pick<Phaser.Scene, 'tweens'>`, and so on) so fakes fit without casts. The 2 widenings become type annotations. Task 1.6. |

`console.*` keep or remove:

| Call | Verdict | Reason |
|---|---|---|
| `scripts/audit/runtime-check.ts:5,11,46,47` | keep (4) | CLI interface. `::warning::` and `::error::` are GitHub annotations read by `audit-nightly.yml`. |
| `scripts/audit/runtime-repository.ts:5,10,12` | keep (3) | `:10` is the stdout that the workflow captures (`REPOSITORY=$(node …)`); the others are usage and error text. |
| `src/survey/main.ts:198` | remove | The UI already says `おくれませんでした…` (`:199`), and the warn reaches nobody. |
| `src/scenes/LifeScene.ts:1246` | remove | `restore()` already re-enables the controls. The error moves into `RoomSession`'s error callback (Task 1.2). |
| `src/scenes/LifeScene.ts:2570` | remove | The reset failure is silent apart from the warn, so add a visible `せつぞくできません` state through `RoomSession` (Task 1.2). |
| `src/scenes/LifeLobbyScene.ts:279` | remove | Same as above, in the lobby (Task 1.2). |
| `src/firebase.ts:41` | remove (D17) | App Check init failure. No log collection exists, so the warn only shows in devtools. Later calls already fail visibly. |

## 1. Comparisons and recommendations

### 1.1 Phaser 4 vs staying on Phaser 3

| | Stay on 3.90.0 | Upgrade to 4.3.x |
|---|---|---|
| Status | 3.90 (2025-05-23) is "very likely the last v3"; only browser-break fixes are promised ([phaser.io](https://phaser.io/news/2025/05/phaser-v390-released)) | 4.0.0 shipped 2026-04-10; 4.3.0 shipped 2026-12-10 ([changelog](https://raw.githubusercontent.com/phaserjs/phaser/HEAD/changelog/v4/4.0/CHANGELOG-v4.0.0.md), [4.3.0](https://newreleases.io/project/npm/phaser/release/4.3.0)) |
| Effects | v3 preFX/postFX | One filter system on any object or camera (glow, blur, masks) ([migration guide](https://raw.githubusercontent.com/phaserjs/phaser/HEAD/changelog/v4/4.0/MIGRATION-GUIDE.md)) |
| Breaking changes that hit this code | none | 1 `createGeometryMask` (`LifeScene.ts:749`) becomes the mask filter; 7 `setTint(` call sites need checking under the new tint modes; 7 `generateTexture` and 2 `textures.createCanvas` call sites need checking under the new renderer. No pipelines, FX, physics or compressed textures are used. |
| Plugins | none used | none used. If Spine is ever added, `spine-phaser-v4` needs Phaser ≥ 4.2.1 ([esotericsoftware](https://esotericsoftware.com/spine-phaser)). |
| Effort and risk | 0 now; growing drift | about 1 PR. The risk is pixel differences in the procedural textures, which harness screenshots catch. |

**Recommendation: upgrade to Phaser 4, after the LifeScene split and before the effects work** (PR 2.1). The effects goal is the main reason: building them on v3 FX means building them twice. The trade-off is one PR of renderer risk on a frozen-but-stable v3 codebase.

### 1.2 Rive vs Spine vs Phaser built-ins

| | Rive | Spine | Built-ins (tweens, particles, v4 filters, sprite sheets) |
|---|---|---|---|
| Phaser runtime | none official; the documented path is an offscreen canvas copied into a texture, with input mapped by hand ([Phaser forum](https://phaser.discourse.group/t/phaser-need-rive-animator-support/13132)) | official `spine-phaser-v4` 4.3.13 | built in |
| Cost | free tier puts a Rive splash on runtime exports. Paid plans are about $9–$120 per seat per month, from third-party listings ([rive.app/pricing](https://rive.app/pricing)). | Editor about $69 Essential, and Professional listed as $369 on the official page vs $379 in third-party listings ([purchase](https://esotericsoftware.com/spine-purchase)). Shipping a game needs a license. | $0 |
| Bundle | the WASM runtime is about 1.67 MB uncompressed (the table's labels are garbled; [runtime sizes](https://rive.app/docs/runtimes/runtime-sizes.md)) | runtime plus atlas per character | +0 |
| Workflow fit | needs an animator and the Rive editor | needs rigged art. Today's art is SVG icons (`public/life-icons/*.svg`). | code-driven, testable as pure "cue plans" |

**Recommendation: neither for now. Use Phaser built-ins.** No animator exists, there is no rigged character art, and the effects asked for (impacts, bursts, glows, transitions) are what tweens, particles and filters do. The trade-off is no skeletal character animation. If animated portraits become a goal, Spine is the one to pick, since it has an official v4 runtime (D2).

### 1.3 Firestore vs Realtime Database vs a WebSocket service

| | Firestore + callable Functions (+ RTDB presence) | Realtime Database only | Colyseus (self-hosted on Cloud Run, or Colyseus Cloud) |
|---|---|---|---|
| Latency for turn-based | listener fan-out within about a second; cold starts add seconds unless `minInstances ≥ 1` (D8) | lower | lowest (live socket) |
| Presence | not native; the official pattern is RTDB `onDisconnect` mirrored into Firestore ([guide](https://firebase.google.com/docs/firestore/solutions/presence)) | native `onDisconnect` ([docs](https://firebase.google.com/docs/database/web/offline-capabilities)) | native (socket lifetime) |
| Rooms and matchmaking | documents plus queries with `limit` | paths, weak queries | built-in rooms; filter-based matchmaking ([third-party review](https://gsb.supercraft.host/blog/colyseus-vs-managed-backend/)) |
| Ranking and friends | queries, `in` lookups, already in use | awkward ordering and pagination | needs a separate database anyway |
| Cost model | per operation; $0 at launch scale (§0.8) | 10 GB/month downloads free then about $1/GB, $5/GB stored ([pricing](https://firebase.google.com/pricing)) | Cloud Run Tier 1 at about $0.000018–0.000024 per vCPU-s, sockets capped at 60 min per request ([websockets](https://docs.cloud.google.com/run/docs/triggering/websockets)); Colyseus Cloud from $15/month ([pricing](https://www.colyseus.io/pricing)) |
| Security | rules plus Auth plus App Check. All writes go through functions. | rules plus Auth | your own auth glue for Firebase tokens |
| Ops | none new | a second database to migrate | a server to deploy, scale, reconnect and patch, plus another image for the nightly audit |
| Fit with today | high (same SDK, rules, emulator CI) | rewrite of the sync layer | rewrite plus new infrastructure |

**Recommendation: stay on Firestore. Move authority into a callable `lifeAction` function, and add RTDB only for presence.** Four-player turn-based play doesn't need sockets, and ranking and friends need Firestore queries anyway. The trade-off is about 1 s of fan-out latency and possible cold starts, which D8 covers.

## 2. Target architecture

```
client (Phaser 4) --callable lifeAction{roomId, action, expectedSeq}--> Cloud Function (auth uid, App Check)
      ^                                                                    | tx: read room, check turn owner,
      | onSnapshot rooms/{roomId} (read-only to clients)                   |     server RNG, reduce(), seq+1
      |                                                                    v
      +------------------------------------------------------------- Firestore rooms/{roomId}
client --RTDB status/{uid}/connections/{pushId} + onDisconnect().remove()--> RTDB --(mirror: online while any connection exists)--> Firestore presence/{uid}
match end -> function writes scores/{game}/{period}/{uid} and the top-N cache doc
friends   -> callable addFriend / respondFriend -> users/{uid}/friends/{fid}
```

Data model (new):

| Path | Writer | Readers |
|---|---|---|
| `users/{uid}` `{name, friendCode, createdAt, legacyClientId?}` | function | self; name and code readable by friends |
| `friendCodes/{code}` → `{uid}` | function | none (lookups happen in a function) |
| `users/{uid}/friends/{fid}` `{since}` and `users/{uid}/requests/{fid}` | function | self |
| `rooms/{roomId}` = today's Room plus `{code, hostUid, members[], seq, turnDeadline, updatedAt}` | function | members, and the open lobby list |
| `presence/{uid}` `{state: 'online' \| 'offline', seq}` | function (presence mirror) | any signed-in user (`lifeAction` reads the members' docs; room members and friends watch them) |
| `leaderboards/{game}` `{entries[]}` (top-N cache, **same shape as today**) | function | anyone |
| `scores/{game}_{period}/entries/{uid}` `{name, best, at}` with period `all` or `2026-W52` | function | anyone (`limit`-ed queries) |

## 3. Phased plan (PR-sized)

Phases C0, 0, 1 and 2 ship without Auth. Phase 3 is the identity and authority cutover. Phases 4 and 5 depend on Phase 3.

### 3.0 Sequencing

```mermaid
graph LR
  C0[C0 hygiene] --> T16
  P01[0.1 rules tests] --> P33
  P02[0.2 harness] --> P11 & P12 & P13 & P14
  P11[1.1 turnPlan] --> T16
  P12[1.2 RoomSession] --> T16
  P12 --> P33
  P13[1.3 LifeFx] --> T16
  P13 --> P22
  P14[1.4 panels] --> T16
  P14 --> P21
  P15[1.5 parseRoom] --> T16
  P15 --> P31
  P17[1.7 split other >400 files] --> T16
  T16[1.6 typed fakes + drop useLiteralKeys override] --> P21
  P21[2.1 Phaser 4] --> P22[2.2 fx pass 1] --> P23[2.3 fx pass 2]
  P31[3.1 life-core] --> P33
  P32[3.2 Anonymous Auth] --> P33
  P33[3.3 lifeAction cutover] --> P34[3.4 lobby] & P35[3.5 presence] & P36[3.6 App Check]
  P32 --> P41[4.1 best per uid] --> P42[4.2 run token]
  P41 --> P43[4.3 RankingScene]
  P33 --> P43
  P32 --> P51[5.1 friends core] --> P52[5.2 friends screen]
  P34 --> P52
```

| PR | Prerequisites | Can run in parallel with | Risk | Verification (red first) | Rollback |
|---|---|---|---|---|---|
| C0 hygiene (merged #100 `f5d8f08`) | none | 0.1, 0.2 | low | CI `hygiene` job red on the tracked `.pyc` before `git rm --cached`; `tsc`, lint, 1,416 tests, build; knip clean | revert |
| 0.1 rules tests | none | C0, 0.2 | low | new emulator tests | revert |
| 0.2 harness | none | C0, 0.1 | low | `harnessScenarios.test.ts` | revert |
| 1.1 turnPlan (merged #101 `3c93ee7`) | 0.2 | 1.2–1.5, 1.7 | med | `turnPlan.test.ts`, harness shots | revert |
| 1.2 RoomSession (merged #102 `3ca8aaf`) | 0.2 | 1.1, 1.3–1.5, 1.7 | med | `roomSession.test.ts` (restore at 6,000 ms, stall at 10,000 ms, error state) | revert |
| 1.3 LifeFx (merged #103 `b169ac5`) | 0.2 | 1.1, 1.2, 1.4, 1.5, 1.7 | med | `lifeFx.test.ts` (alpha and scale at rest) | revert |
| 1.4 panels | 0.2 | 1.1–1.3, 1.5, 1.7 | med | `lifePanels.test.ts` (interactivity toggles) | revert |
| 1.5 parseRoom | none | all of Phase 1 | med | the 47 malformed cases run against `parseRoom(unknown)` | revert |
| 1.7 split other files | none | all of Phase 1 | low | existing tests stay green; `wc -l` under 400 | revert |
| 1.6 typed fakes, override removal, size gate | 1.1–1.5, 1.7, C0 | 3.2 | low | `biome check` red after deleting the `biome.json:25-35` override, green once 0 brackets remain; `git grep "as unknown"` returns 0; file-size gate passes | revert |
| 2.1 Phaser 4 | 1.4, 1.6 | 3.1, 3.2 | med-high | `Phaser.VERSION` test plus harness shots | revert (previous bundle) |
| 2.2 / 2.3 fx | 2.1, 1.3 | Phase 3 | low | `fxPlan.test.ts` | revert |
| 3.1 life-core | 1.5 | Phase 2 | med | functions import `reduce` and `parseRoom` | revert |
| 3.2 Anonymous Auth | console step | Phases 1 and 2 | med | `auth.test.ts` | revert |
| 3.3 cutover | 0.1, 1.2, 3.1, 3.2 | 2.2, 2.3 | **high** | lifeAction unit, emulator and rules tests | revert (rules and client ship together) |
| 3.4 / 3.5 / 3.6 | 3.3 | each other | low / med / med | `lobbyView`, `canSkip`, emulator App Check | revert / flag |
| 4.1 → 4.2, 4.3 | 3.2 (4.3 also needs 3.3) | Phase 5 | med | `applyBest`, run token, `periodKey` | revert |
| 5.1 → 5.2 | 3.2 (5.2 also needs 3.4) | Phase 4 | med | friends unit and rules tests | revert |

**A separate small cleanup PR ahead of the plan: still recommended (D14), as C0 below.** It changes no behaviour. In files that Phase 1 rewrites, it only drops `export` keywords (`LifeScene.ts:173`, `lifeChrome.ts:9,12`), and it removes noise from every later diff. The test-hygiene items (bracket access, test casts, the override and the test file splits) are **not** in C0. They need the Phase 1 seams first, because 86 of the 104 bracket accesses reach into `LifeScene` through `lifeStatus.test.ts`.

### Task C0: Repo hygiene (no behaviour change) (merged #100 `f5d8f08`)

**Files:** Delete `.github/scripts/__pycache__/test_check_action_pins.cpython-310.pyc`, `src/vite-env.d.ts`, and the 30 implemented docs (every file in `docs/superpowers/{plans,specs}/` except `plans/2026-12-26-aoharu-renewal.md`). Modify `.gitignore` (`__pycache__/`, `*.pyc`, `.DS_Store`, `coverage/`), `tsconfig.json` (`"types": ["vite/client", "node"]`), `src/firebase.ts:32-33` and `src/main.ts:56` (`Object.assign`), and `src/survey/main.ts:198` (delete the warn). Drop `export` from the 13 knip findings: `functions/src/core.ts:1-3`, `src/core/leaderboard.ts:2`, `src/core/life/romance.ts:4`, `src/core/tuning.ts:21`, `src/scenes/LifeScene.ts:173`, `src/ui/lifeChrome.ts:9,12`, `src/ui/menuLayout.ts:12`, `src/audio/music.ts:16`, `src/ui/lifeEvent.ts:27`, `src/ui/nameInput.ts:5`. Create `knip.json`. Modify `package.json` (devDependency `knip@6.58.0`, script `"knip": "knip --no-progress"`) and `.github/workflows/ci.yml` (new `hygiene` job).

- [x] **Step 1: Failing check.** Add the `hygiene` job with two steps: `test -z "$(git ls-files -ci --exclude-standard)"` (it fails while the `.pyc` is tracked under the new `.gitignore`) and `pnpm knip`, which fails on the 13 exports.
- [x] **Step 2:** Push to a draft branch, or run both commands locally. Expected: both fail and list the `.pyc` and the 13 exports.
- [x] **Step 3:** `git rm --cached` the `.pyc`, drop the 13 `export` keywords, apply the vite and `Object.assign` changes, delete the survey warn, and `git rm` the 30 docs.
- [x] **Step 4:** `pnpm lint && pnpm test && pnpm run build && pnpm --dir functions run build && pnpm knip` and the `git ls-files -ci` check all pass. `git grep -n "as unknown" -- src/firebase.ts src/main.ts` returns nothing.
- [x] **Step 5:** Commit as separate commits in one PR: `chore: untrack generated files and guard in CI`, `chore: drop vite-env reference for tsconfig types`, `refactor: remove the production as-unknown casts`, `chore: drop unused exports and add knip`, `docs: remove implemented plans and specs`.

Risk: low. Rollback: revert. Migration: none. Cost: $0. Deleting the docs loses no information that git history and PRs #3–#99 don't hold (D16).

### Phase 0: safety net

### Task 0.1: Firestore rules tests that pin today's rules

**Files:** Create `rules/__tests__/firestore.rules.emulator.ts`. Modify `vitest.emulator.config.ts:5` (add the `rules/**/*.emulator.ts` include), `package.json` (devDependency `@firebase/rules-unit-testing`), and `.github/workflows/ci.yml:96` (`--only functions,firestore` already starts Firestore, so no change is needed there).

- [ ] **Step 1: Write the failing tests.** Cover the current behaviour, including the gaps, so later PRs flip them on purpose:
```ts
it('denies client writes to leaderboards', () => assertFails(setDoc(doc(anon, 'leaderboards/bird'), { entries: [] })));
it('allows any client to reset rooms/life today', () => assertSucceeds(setDoc(doc(anon, 'rooms/life'), { ...emptyRoom, version: 2 })));
it('rejects a suggestion longer than 40 chars', () => assertFails(addDoc(collection(anon, 'suggestions'), { ...validSuggestion, text: 'x'.repeat(41) })));
```
- [ ] **Step 2:** Run `npx firebase-tools@15.28.2 emulators:exec --only firestore --project demo-aoharu "pnpm test:emulator"`. Expected: FAIL (the module is missing).
- [ ] **Step 3:** Add the dependency and the include, then write the rest of the cases (all four match blocks).
- [ ] **Step 4:** Re-run. Expected: PASS. CI's `functions-emulator` job runs the tests.
- [ ] **Step 5:** Commit `test: pin current Firestore rules with emulator tests`.

Risk: low. Rollback: revert. Migration: none. Cost: $0.

### Task 0.2: Scenario harness for visual checks

**Files:** Create `tools/harness/index.html`, `tools/harness/harness.ts`, `tools/harness/fakeFirebase.ts`, `tools/harness/vite.config.ts`, `tools/harness/scenarios.ts` and `src/__tests__/harnessScenarios.test.ts`. Modify `package.json` (scripts `harness`, `shots`) and `biome.json:8` (add `tools/**` to `files.includes`).

**Interfaces:** Produces `scenarioRoom(name: 'lobby' | 'game' | 'event' | 'result'): Room` from `tools/harness/scenarios.ts`. Phases 1 and 2 use it for before/after screenshots.

- [ ] **Step 1: Failing test.** `expect(isRenderable(scenarioRoom('game'))).toBe(true)`, `expect(scenarioRoom('lobby').seats.filter(Boolean)).toHaveLength(3)`, and `expect(scenarioRoom('result').state?.finished).toBe(true)`.
- [ ] **Step 2:** Run `pnpm vitest run src/__tests__/harnessScenarios.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Build `scenarioRoom` from `createRoom`, `claimSeat`, `startMatch`, `applySpin` and `applyAdvance` (`src/core/life/room.ts`). Alias `../firebase` to the fake module in the harness Vite config. A working prototype of this harness produced the as-is images on the plan page; it was not committed.
- [ ] **Step 4:** PASS. `pnpm shots` writes PNGs of the 4 scenarios at 420×912.
- [ ] **Step 5:** Commit `test: add life scenario harness for screenshots`.

Risk: low. Rollback: revert. Migration: none. Cost: $0.

### Task 0.3 (ops, user-approved, no PR): guardrails

A budget alert at $5/month (D11), a check of App Check metrics in the console, and registering the dev App Check debug token (memory: appcheck-debug-token-unregistered). Do these before Phase 3 enforces App Check.

### Phase 1: refactor LifeScene (3,092 lines → under 400) and the code-hygiene items

Every task keeps behaviour unchanged, which the existing 1,416 tests and harness screenshots before and after confirm. Each task also moves the matching cases out of `lifeStatus.test.ts` (3,227 lines) into the new module's own test file, rewritten against the module's public API, and deletes the bracket accesses it replaces. The 86 bracket accesses in `lifeStatus.test.ts` are spread over Tasks 1.1–1.4. The other 18, in 7 files, go in Task 1.6.

### Task 1.1: Pure turn-animation classifier (merged #101 `3c93ee7`)

**Files:** Create `src/core/life/turnPlan.ts` and `src/__tests__/turnPlan.test.ts`. Modify `src/scenes/LifeScene.ts:932-1018`.

**Interfaces:** Produces `turnPlan(log: TurnLog, drawn: TurnLog | null, drawnStage: number, stage: number): 'final' | 'reveal' | 'card' | 'bought' | 'rest' | 'job' | 'exam' | 'walk'`.

- [x] **Step 1: Failing test.** For a `log` with `card` set, expect `'card'`. For `bought` with `roll === 0`, expect `'bought'`. For the same turn with `step 2`, expect `'final'`. For the same turn with `step 0`, expect `'reveal'`. For a plain spin, expect `'walk'`.
- [x] **Step 2:** `pnpm vitest run src/__tests__/turnPlan.test.ts` fails.
- [x] **Step 3:** Move the `isSameTurn` and branch order from `LifeScene.ts:932-1018` into `turnPlan`. `playTurn` then switches on the result.
- [x] **Step 4:** PASS, and the full `pnpm test` passes.
- [x] **Step 5:** Commit `refactor(life): extract turn animation classifier`.

### Task 1.2: Room session (net boundary) (merged #102 `3ca8aaf`)

**Files:** Create `src/net/roomSession.ts` and `src/__tests__/roomSession.test.ts`. Modify `src/scenes/LifeScene.ts:836-931,1149-1176,1226-1250` and `src/scenes/LifeLobbyScene.ts:127-131,275-280`.

**Interfaces:** Produces `interface RoomBackend { subscribe(onRoom: (r: Room | null) => void, onError: (e: Error) => void): () => void; commit(next: Room, expectedVersion: number): Promise<boolean> }` and `createRoomSession(backend: RoomBackend, clock: () => number): RoomSession` with `commitOrRestore(next: Room, restore: () => void): void`, `stalled(waitingOnOther: boolean, animating: boolean, queued: number): boolean`, and `dispose(): void`. Phase 3 swaps the backend for `lifeAction`.

- [x] **Step 1: Failing tests.** `restore` is called once when `commit` resolves `false`. `restore` is called after 6,000 ms when the version hasn't moved (`COMMIT_STALLED_MS`, `LifeScene.ts:205`). `restore` is not called when a newer version arrives first. `stalled` becomes true at 10,000 ms (`STALL_MS`, `lifeStall.ts:1`).
- [x] **Steps 2–4:** fail, implement with a fake backend and clock, pass. `RoomSession` takes an `onFailure(kind: 'commit' | 'reset')` callback. The scenes render `せつぞくできません` from it, which replaces the three `console.warn` calls at `LifeScene.ts:1246,2570` and `LifeLobbyScene.ts:279`. Test: the reset failure calls `onFailure('reset')`.
- [x] **Step 5:** Commit `refactor(life): move room sync into RoomSession`.

### Task 1.3: Effects module (merged #103 `b169ac5`)

**Files:** Create `src/ui/life/fx.ts` and `src/__tests__/lifeFx.test.ts`. Modify `LifeScene.ts:1271-1440` (dice and walk), `1703-1750` (splash), `2010-2093` (ceremony), and the emitters at `1846,2209,2217,2538`.

**Interfaces:** Produces `createLifeFx(scene: Phaser.Scene, layers: { board: Container; overlay: Container }): LifeFx` with `throwDie(roll: number, done: () => void)`, `walk(token: Image, squares: number[], player: number, done: () => void)`, `burst(kind: 'star' | 'puff' | 'exam', x: number, y: number)`, `confetti(on: boolean)` and `stopAll()`. Also produces the pure `walkPath(from: number, to: number, player: number): {x: number; y: number}[]`.

- [x] **Step 1: Failing test.** `walkPath(3, 6, 0)` has length 3 and ends at `tokenCenter(6, 0)`. `stopAll` kills every tween it started (stub scene; memory: killTweensOf strands properties, so assert that alpha and scale end at rest).
- [x] **Steps 2–5:** fail, move the code, pass, commit `refactor(life): extract effects into LifeFx`.

### Task 1.4: Overlay panels

**Files:** Create `src/ui/life/panels/{event,status,hand,job,exam,result,pause}.ts` and `src/__tests__/lifePanels.test.ts`. Modify `LifeScene.ts:2155-2590,2588-3091`.

**Interfaces:** Each panel exports `create(scene, deps): Panel` with `Panel = { container: Container; setActive(active: boolean): void; render(view: unknown): void }`.

- [ ] **Step 1: Failing test.** `setActive(false)` calls `disableInteractive()` on every button in the panel, and `setActive(true)` restores `setInteractive()` (memory: phaser-hidden-container-input).
- [ ] **Steps 2–5:** fail, move one panel per commit, pass, commit `refactor(life): split overlay panels`. Move the about 130 layout constants (`LifeScene.ts:171-296`) into `src/ui/life/layout.ts`. Done when `wc -l src/scenes/LifeScene.ts` is under 400.

### Task 1.5: Parse external data at the boundary

**Files:** Create `src/core/life/parse.ts` and `src/__tests__/lifeParse.test.ts`. Modify `src/core/life/room.ts:262-553` (`isRenderable`, 292 lines, becomes per-type guards), `src/core/life/state.ts:518` (`revealStep`), `src/ui/lifeEvent.ts:12,70,103`, `src/ui/lifeTheme.ts:80`, `src/firebase.ts:54,82,90` and `functions/src/index.ts:35`. Split `lifeRoom.test.ts` (1,759 lines) into `lifeRoomTransitions.test.ts` and `lifeParse.test.ts`.

**Interfaces:** Produces `parseRoom(data: unknown): Room | null`, `parsePlayer(data: unknown, playerCount: number): Player | null`, `parseTurnLog(data: unknown, playerCount: number): TurnLog | null`, `parseEvent(data: unknown): LifeEvent | null` and `parseEntries(data: unknown): Entry[]`. Each guard stays under 40 lines. Task 3.1 moves them into `life-core` so `lifeAction` uses the same code.

- [ ] **Step 1: Failing tests.** The 47 malformed-data cases listed in §0.10 are rewritten with no cast, for example `expect(parseRoom({ ...createRoom(), names: [42, null, null, null] })).toEqual({ ...createRoom(), names: [null, null, null, null] })`, `expect(parseRoom(null)).toBeNull()` and `expect(parseTurnLog({ player: 0, roll: 1, from: 0, to: 1, event: null }, 1)?.step).toBe(2)`. Add `subscribeRoom` emitting `null` for `{ phase: 'playing', state: 'x' }` (fake snapshot).
- [ ] **Step 2:** `pnpm vitest run src/__tests__/lifeParse.test.ts` fails because the module is missing.
- [ ] **Step 3:** Move each `isRenderable` block into its guard. `isRenderable(room)` becomes `parseRoom(room) !== null` until callers switch. `firebase.ts` calls `parseRoom(snap.data())` and `parseEntries(snap.data()?.entries)` instead of the `as Room` / `as Entry[]` casts.
- [ ] **Step 4:** Pass. `git grep -n "as unknown" -- src/__tests__/lifeRoom* src/__tests__/lifeState* src/__tests__/lifeEvent* src/__tests__/lifeCards* src/__tests__/lifeTheme*` returns nothing.
- [ ] **Step 5:** Commit `refactor(life): parse room documents at the boundary`.

### Task 1.6: Typed fakes, no private access, override removed

**Prerequisites:** Tasks 1.1–1.5 and 1.7 have landed.

**Files:** Modify `biome.json:25-35` (delete the `overrides` entry), `src/ui/lifeChrome.ts` (`popIn` and `restOverlay` take `Pick<…>` parameter types), `src/__tests__/lifeChrome.test.ts`, `lifeStall.test.ts`, `rewardOverlay.test.ts`, `lifeLobbyRouting.test.ts`, `lifeLobbyPrompt.test.ts`, `rankingFlow.test.ts`, `lifeBgmRecovery.test.ts` and `menuBoards.test.ts` (the remaining 18 bracket accesses, through extracted seams: `rankingFlow` and `rewardOverlay` move to `src/ui/birdOverlays.ts` from Task 1.7, and `toggleSeat` moves to `src/core/life/lobbyActions.ts`). Commit `knip.json` production-mode findings as a review list.

- [ ] **Step 1: Failing check.** Delete the override. `pnpm lint` fails with `useLiteralKeys` at every remaining bracket.
- [ ] **Step 2:** Confirm the failure list matches the 18 private-member and 10 data-key sites.
- [ ] **Step 3:** Run `biome check --write` for the data keys. Rewrite each private poke against a public seam, and narrow the `lifeChrome` parameter types so the 6 stub casts and 2 widenings go.
- [ ] **Step 4:** `pnpm lint && pnpm test` pass. `git grep -nE "as unknown" -- '*.ts'` returns **0**. The bracket regex from §0.10 finds 0 private-member hits. Go through `pnpm knip --production`: for each of the 57 test-only exports, test through behaviour and drop the `export`, or keep it because a test legitimately asserts the constant (for example `STALL_MS`, `REWARD_SCORE`), listing each kept one in the PR.
- [ ] **Step 5:** Add the CI step `node scripts/checkFileSize.ts 400 src functions/src scripts`, which must report nothing. Commit `test: use public seams and typed fakes; remove the useLiteralKeys override; gate file size`.

### Task 1.7: Split the remaining files over 400 lines

**Files:** `src/ui/lifeChrome.ts` (500) becomes `lifeChrome.ts` (buttons, press effect) plus `lifeBackdrop.ts` (`buildCampus` `:181-231` and the sky). `src/scenes/BirdScene.ts` (466) gets `src/ui/birdOverlays.ts` (`buildGameOverUi` `:400-465`, `buildRewardUi` `:304-347`, the ranking flow `:196-230`). `src/scenes/MenuScene.ts` (426) gets `src/ui/menuRanking.ts` (`buildRanking` `:217-279`, `loadBoard` `:361-396`). `src/core/life/board.ts` (458) splits stage tables from logic. `src/core/life/state.ts` (533) becomes `reduce` plus one file per action (`spin`, `card`, `exam`, `rest`, `buy`). `lifeState.test.ts` (2,035) splits along the same lines.

- [ ] **Step 1: Failing test.** Write `scripts/__tests__/checkFileSize.test.ts`: `overLimit(files, 400)` returns a 401-line fixture and not a 400-line one.
- [ ] **Step 2:** It fails because `scripts/checkFileSize.ts` is missing.
- [ ] **Step 3:** Implement `overLimit(paths: string[], max: number): { path: string; lines: number }[]`. Then split one file per commit, with tests green after each.
- [ ] **Step 4:** `node scripts/checkFileSize.ts 400` reports none of the files this task owns. Task 1.6 turns the check into a CI gate once 1.1–1.5 are in, so no allowlist is ever needed.
- [ ] **Step 5:** Commit `refactor: split files over 400 lines`.

Phase 1 risk: medium (behaviour drift). Rollback: revert per task. Migration: none. Cost: $0.

### Phase 2: engine and effects

### Task 2.1: Phaser 4 upgrade (blocked by D1)

**Files:** Modify `package.json:17` (`"phaser": "^4.3.0"`), `pnpm-lock.yaml`, `src/ui/life/panels/status.ts` (the portrait mask that was `LifeScene.ts:749` becomes the v4 mask filter), the `setTint` call sites, and `src/main.ts:41-52` if config keys changed.

- [ ] **Step 1: Failing test.** In `src/__tests__/gameConfig.test.ts`, assert `Phaser.VERSION.startsWith('4.')` (real import, not the mock).
- [ ] **Step 2:** Fails on 3.90.0.
- [ ] **Step 3:** Bump the version, fix the compile errors, and apply the mask filter as the [migration guide](https://raw.githubusercontent.com/phaserjs/phaser/HEAD/changelog/v4/4.0/MIGRATION-GUIDE.md) describes.
- [ ] **Step 4:** `pnpm test && pnpm run build` pass. `pnpm shots` matches the 0.2 baseline by eye, with any differences listed in the PR. Record the new bundle size against 1,608 kB / 378.7 kB gzip.
- [ ] **Step 5:** Commit `deps: upgrade Phaser to 4.3`.

Risk: medium-high (renderer). Rollback: revert the PR. Hosting serves the previous bundle on redeploy. Migration: none. Cost: Hosting bytes change by the bundle delta.

### Task 2.2: Effect cues, pass 1 (dice impact, landing glow, event card)

**Files:** Create `src/ui/life/fxPlan.ts` and `src/__tests__/fxPlan.test.ts`. Modify `src/ui/life/fx.ts`.

**Interfaces:** Produces `fxPlan(log: TurnLog, reducedMotion: boolean): FxCue[]` with `FxCue = { kind: 'shake' | 'dust' | 'glow' | 'burst' | 'flip' | 'deltaChip'; tier?: Tier; stat?: StatKey; amount?: number }`, and `particleBudget(active: number, requested: number): number` with a cap of `MAX_LIVE_PARTICLES = 120`.

- [ ] **Step 1: Failing tests.** A `terrible` tier yields `shake` and a red `glow`. With `reducedMotion` true, no `shake` or `burst` cues appear. `particleBudget(100, 50) === 20`. Each stat delta in `event.effects` yields one `deltaChip`.
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(life): richer landing and event effects`. Read `prefers-reduced-motion` with `matchMedia`.

### Task 2.3: Effect cues, pass 2 (stage transition, ceremony, ambient petals)

Same pattern: `fxPlan` gains `stageWipe`, `podium` and `ambient` cues. Test: the ceremony emits at most `MAX_LIVE_PARTICLES` and the ambient cue is off when `reducedMotion` is true. Commit `feat(life): stage and ceremony effects`.

Phase 2 migration: none. Cost: $0 server-side.

### Phase 3: identity and authoritative online

### Task 3.1: Shared life core for functions (blocked by D6)

**Files:** Move `src/core/life/*.ts` and `src/core/leaderboard.ts` to `packages/life-core/src/`. Modify `pnpm-workspace.yaml:1-2` (add `packages/*`), the imports in `src/**`, `functions/package.json` (dependency `"@aoharu/life-core": "workspace:*"`) and `functions/tsconfig.json`.

- [ ] **Step 1: Failing test.** `functions/src/__tests__/lifeCore.test.ts` imports `reduce` from `@aoharu/life-core` and asserts that a spin moves a player.
- [ ] **Steps 2–5:** fail, move the files and keep the web tests green, pass, commit `refactor: share life core with functions`.

Risk: medium (the functions bundle and deploy must include the workspace package, which the emulator job and a `firebase deploy --only functions` dry run verify). Rollback: revert.

### Task 3.2: Anonymous Auth on the client (blocked by D5; console step: enable the Anonymous provider)

**Files:** Create `src/auth.ts` and `src/__tests__/auth.test.ts`. Modify `src/firebase.ts:20-50` (`getAuth`, `connectAuthEmulator`), `src/scenes/LifeScene.ts:433` and `src/scenes/LifeLobbyScene.ts:71` (`getClientId()` becomes `await currentUid()`), and `firebase.json` (auth emulator on port 9099).

**Interfaces:** Produces `currentUid(): Promise<string>` (it signs in anonymously once and caches the in-flight promise, so concurrent callers share one sign-in), `legacyClientId(): string | null` (reads `aoharu:clientId` without minting one), and `callAuthed<Req, Res>(name: string, data: Req): Promise<Res>` in `src/firebase.ts`, which awaits `currentUid()` and then invokes `httpsCallable`. Every later callable (`lifeAction`, `submitScore`, `startRun`, the friends functions) goes through `callAuthed`.

- [ ] **Step 1: Failing test.** With a mocked `firebase/auth`, `currentUid()` calls `signInAnonymously` once across two concurrent calls and returns the uid. `legacyClientId()` returns the stored UUID or `null`. On a freshly imported module, `callAuthed('x', {})` resolves `signInAnonymously` before the mocked `httpsCallable` function is invoked.
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat: anonymous Firebase Auth identity`.

Migration: the first sign-in records `legacyClientId` in `users/{uid}` (Task 5.1). Old clients keep working until Task 3.3 changes the rules. Cost: Anonymous Auth is Tier 1, with a free allowance of about 50k MAU ([Identity Platform pricing](https://cloud.google.com/identity-platform/pricing)), so $0.

### Task 3.3: `lifeAction` callable and multi-room data (cutover)

**Files:** Create `functions/src/lifeAction.ts`, `functions/src/__tests__/lifeAction.test.ts` and `functions/src/__tests__/lifeAction.emulator.ts`. Modify `functions/src/index.ts` (export), `firestore.rules:9-45` (rooms become client read-only), `rules/__tests__/firestore.rules.emulator.ts` (flip the "anyone can reset" case to `assertFails`), `src/firebase.ts:74-98` (`RoomBackend` implemented by the callable; `subscribeRoom` awaits `currentUid()` before `onSnapshot`, because room reads now require auth), and `src/net/roomSession.ts`.

**Interfaces:** Produces `lifeAction({ roomId: string; expectedSeq: number; action: { type: 'create' } | { type: 'join'; code: string; seat: number; name: string } | { type: 'leave' } | { type: 'start' } | { type: 'spin' } | { type: 'advance' } | { type: 'choose'; job: string } | { type: 'exam' } | { type: 'buy' } | { type: 'play'; card: string; target?: number; face?: number } | { type: 'rest' } | { type: 'skip' } | { type: 'reset' } }): { seq: number }`. The server draws `roll` and `draw` with `crypto.randomInt` and `crypto.getRandomValues`. Also produces `authorize(room: Room | null, uid: string, action: LifeAction): boolean` in `functions/src/lifeAction.ts`, built from the life-core predicates below. `room` is `null` only when no document exists at `roomId`, and then only `create` can pass.

**Membership is per action too.** `create` and `join` are how a uid becomes a member, so they skip the membership prerequisite: `create` requires that no document exists at `roomId` (with `expectedSeq: 0`) and makes the caller `hostUid` and the first member; `join` requires `phase === 'lobby'` and a free `seat`. Every other action requires `members.includes(uid)`. `reset` returns the room to the lobby and keeps `code`, `hostUid`, `members` and seats, so the same group can start again; it clears `state` and `turnDeadline`, and `seq` keeps counting up, never back to 0, so a client holding a pre-reset `expectedSeq` gets `aborted` instead of acting on the new match. `leave` removes the member; if the leaver is the host, `hostUid` passes to the earliest remaining member, so `reset` always has someone who may call it, and a room left with no members is deleted. A member who leaves mid-match counts as offline for `stalledReveal` and `canSkip` (Task 3.5), so leaving while still connected can't stall the table.

**Authorization is per action, not "caller owns `state.turn`".** A spin that draws an event already moves `turn` to the next player while the reveal is still at `step: 0` (`src/core/life/state.ts:495,505` at `b169ac5`), and today only the roller may advance that reveal (`canAdvance`, `src/core/life/room.ts:227-234`). A blanket turn-owner check would reject the roller's two reveal advances and stall the game. The same pending reveal also has to block everyone else: a spin that ends a stage sets `turn: 0` (`state.ts:479-495` at `b169ac5`), and `mustChoose`/`mustExam` (`state.ts:151-157,188-194`) don't look at `last.step`, while their reducers overwrite `last` (`chooseJob`, `state.ts:159-184`). Player 0 could erase the roller's reveal. So `authorize` first applies one shared guard, `noPendingReveal(room): boolean` (`room.state.last` is null or `revealStep(last) >= 2`), to every action except the roller's `advance` (plus the stalled path from Task 3.5, D21), host `reset`, and the lobby actions `create`/`join`/`leave`, which don't touch `state`. Today `canRest` and `canUseCards` carry this check on their own (`state.ts:371`, `room.ts:196-197`); `noPendingReveal` replaces those copies so no action can miss it. Then each action reuses the check the client applies today, with the uid in place of the clientId:

| Action | Allowed when | Source at `b169ac5` |
|---|---|---|
| `spin` | `noPendingReveal` and `isMyTurn` | `room.ts:248-253`; today's client spin gate lacks the reveal guard |
| `advance` | `canAdvance` (owner of `last.player` while `revealStep(last) < 2`); or `stalledReveal` (Task 3.5, D21) | `room.ts:227-234` |
| `choose` / `exam` / `rest` | `noPendingReveal` and `mustChooseJob` / `mustExamNow` / `canRestNow` | `room.ts:211-219,188-191` |
| `buy` / `play` | `noPendingReveal` and `canUseCards` | `room.ts:193-199` |
| `start` | member and `canStart` | `room.ts:127` |
| `create` | no document at `roomId`, `expectedSeq: 0`; no membership needed | this task |
| `join` | `phase === 'lobby'` and `seat` free; no membership needed | Task 3.4 lobby |
| `leave` | member | this task (host hand-off above) |
| `skip` | `noPendingReveal` and `canSkip` (Task 3.5); `failed-precondition` until 3.5 merges | Task 3.5 |
| `reset` | member and `uid === hostUid` | this task |

- [ ] **Step 1: Failing tests (unit, with the reducer from `@aoharu/life-core`).**
```ts
it('rejects a spin from a uid that does not own the turn', async () => expect(run(uidB, { type: 'spin' })).rejects.toThrow('permission-denied'));
it('ignores client-supplied roll', async () => { const r = await run(uidA, { type: 'spin', roll: 6 } as never); expect(r.state.last.roll).toBeGreaterThanOrEqual(1); expect(r.state.last.roll).toBeLessThanOrEqual(6); expect(rng).toHaveBeenCalled(); });
it('rejects a stale expectedSeq', async () => expect(run(uidA, { type: 'spin' }, { expectedSeq: 0 })).rejects.toThrow('aborted'));
it('only the host may reset', async () => expect(run(uidB, { type: 'reset' })).rejects.toThrow('permission-denied'));
it('creates a room that does not exist yet', async () => { const r = await run(uidA, { type: 'create' }, { room: null, expectedSeq: 0 }); expect(r.hostUid).toBe(uidA); expect(r.members).toEqual([uidA]); });
it('rejects create on an existing room', async () => expect(run(uidB, { type: 'create' })).rejects.toThrow('already-exists'));
it('lets a nonmember join a free seat in the lobby', async () => { const r = await run(uidC, { type: 'join', code: lobby.code, seat: 2, name: 'あお' }, { room: lobby }); expect(r.members).toContain(uidC); });
it('rejects join once the match has started', async () => expect(run(uidC, { type: 'join', code: playing.code, seat: 3, name: 'あお' }, { room: playing })).rejects.toThrow('failed-precondition'));
it('rejects a spin from a nonmember', async () => expect(run(uidC, { type: 'spin' }, { room: playingWithTurnOnSeatOf(uidC) })).rejects.toThrow('permission-denied'));
it('hands the host to the earliest remaining member when the host leaves', async () => { const r = await run(uidA, { type: 'leave' }); expect(r.hostUid).toBe(uidB); await expect(run(uidB, { type: 'reset' })).resolves.toBeDefined(); });
it('lets the roller advance both reveal steps after an event spin', async () => { const r = await run(uidA, { type: 'spin' }, { rng: drawsEvent }); expect(r.state.turn).toBe(1); expect(r.state.last.step).toBe(0); await expect(run(uidA, { type: 'advance' })).resolves.toMatchObject({ seq: 2 }); await expect(run(uidA, { type: 'advance' })).resolves.toMatchObject({ seq: 3 }); });
it('rejects the next player advancing the roller\'s reveal', async () => { await run(uidA, { type: 'spin' }, { rng: drawsEvent }); await expect(run(uidB, { type: 'advance' })).rejects.toThrow('permission-denied'); });
it('rejects the next player spinning while the reveal is pending', async () => { await run(uidA, { type: 'spin' }, { rng: drawsEvent }); await expect(run(uidB, { type: 'spin' })).rejects.toThrow('permission-denied'); });
it('rejects choose and exam during a stage-transition reveal, then accepts them', async () => { await run(uidA, { type: 'spin' }, { room: allButAAtGoal(UNIVERSITY_STAGE - 1), rng: drawsEvent }); await expect(run(uid0, { type: 'exam' })).rejects.toThrow('permission-denied'); await run(uidA, { type: 'advance' }); await expect(run(uid0, { type: 'exam' })).rejects.toThrow('permission-denied'); await run(uidA, { type: 'advance' }); await expect(run(uid0, { type: 'exam' })).resolves.toBeDefined(); });
it('rejects choose during a reveal into the job stage, then accepts it', async () => { await run(uidA, { type: 'spin' }, { room: allButAAtGoal(JOB_STAGE - 1), rng: drawsEvent }); await expect(run(uid0, { type: 'choose', job: anyOpenJob })).rejects.toThrow('permission-denied'); await run(uidA, { type: 'advance' }); await run(uidA, { type: 'advance' }); await expect(run(uid0, { type: 'choose', job: anyOpenJob })).resolves.toBeDefined(); });
it.each(['spin', 'rest', 'buy', 'play', 'skip'])('rejects %s from any player while a reveal is pending', async (type) => { await run(uidA, { type: 'spin' }, { rng: drawsEvent }); for (const uid of [uidA, uidB, uid0]) await expect(run(uid, actionOf(type))).rejects.toThrow(/permission-denied|failed-precondition/); });
```
`playingWithTurnOnSeatOf(uid)` builds a room whose `owners[turn]` is `uid` but whose `members` omit it, so only the membership check can reject the spin. `allButAAtGoal(stage)` builds a room at `stage` where every player except the roller A (seat 1) is at the goal, so A's event spin advances the stage and sets `turn: 0` (`uid0` owns seat 0).
`drawsEvent` is a stubbed RNG whose roll lands on an event stop; pick the values the way `lifeState.test.ts` does (see the merged-pool note on draw indices).
On a fresh module, the room subscription signs in before `onSnapshot` attaches (client test in `src/__tests__/firebase.test.ts`).
- [ ] **Step 2:** `pnpm exec vitest run functions/src` fails.
- [ ] **Step 3:** Implement it as a transaction: read the room (`null` if missing), check `expectedSeq` (0 for a missing room), then `authorize(room, uid, action)` (the table above, which owns the membership check, so `create` and `join` aren't rejected before it runs), call `reduce`, then write `seq+1` and `updatedAt`. Rules: `rooms/{roomId}` allows `read: if request.auth != null` and `write: if false`. `rooms/life` gets `write: if false`.
- [ ] **Step 4:** Unit, emulator and rules tests pass.
- [ ] **Step 5:** Commit `feat(life): server-authoritative lifeAction and per-room documents`.

Risk: **high** (cutover). Rollback: revert the PR. That restores the old rules and client together, because `deploy.yml` ships both in one run. Migration: `rooms/life` is ephemeral and saw 0 writes in 42 days, so the deploy resets it (D7) and leaves it read-only for cached old bundles, which then show `せつぞくできません`. Cost: about 380 invocations per game, 2.28 M per month at 10x. The first 2 M are free, then about $0.40 per million, so about $0.11. Reads and writes per commit are unchanged (§0.8).

### Task 3.4: Lobby with codes, open rooms and invites (UI)

**Files:** Modify `src/scenes/LifeLobbyScene.ts` (room list plus a code entry) and `src/firebase.ts` (`watchLobby(onChange)`, which awaits `currentUid()` because `rooms/{roomId}` reads require auth). Create `src/core/life/lobbyView.ts` and `src/__tests__/lobbyView.test.ts`.

**Interfaces:** Produces `lobbyView(rooms: RoomSummary[], friends: Set<string>, now: number): { friendRooms; openRooms; }`. It sorts friend rooms first and drops rooms idle for more than 1 h.

- [ ] **Step 1: Failing test.** A room with `updatedAt` older than now − 3,600,000 ms is excluded. Friend rooms come first. The query is capped at `limit(20)`, asserted on the query builder. On a fresh module, `watchLobby` signs in before subscribing.
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(life): room lobby with codes`.

Cost: the lobby listener reads up to 20 documents, plus 1 read per change.

### Task 3.5: Presence, turn deadline and skip (blocked by D4)

**Files:** Create `src/net/presence.ts`, `functions/src/presenceMirror.ts`, `functions/src/__tests__/presenceMirror.test.ts`, `src/core/life/deadline.ts`, `src/__tests__/deadline.test.ts` and `database.rules.json`. Modify the reducer in `packages/life-core` (moved there in Task 3.1; today `src/core/life/state.ts`) to add `turnCount`, its `parseRoom` (a missing `turnCount` parses as 0), `functions/src/lifeAction.ts` (write `turnDeadline` through `nextDeadline`; `skip` and the stalled-reveal `advance` in `authorize`), `firebase.json` (database rules plus the emulator), `firestore.rules` and the rules tests (`presence/{uid}`), `src/ui/lifeStall.ts` (replaced by presence plus the deadline), and the turn banner in the status panel.

**Interfaces:** Produces `canSkip(room: Room, now: number, presence: Record<string, 'online' | 'offline'>): boolean` (always false while a reveal is pending), `stalledReveal(room: Room, now: number, presence: Record<string, 'online' | 'offline'>): boolean` (D21: a reveal is pending, `now >= turnDeadline + STALL_GRACE_MS` with `STALL_GRACE_MS = 30_000`, the same grace `canSkip` gives an online owner, and the owner of `last.player` is offline or no longer a member; `authorize` then lets any member `advance`, which completes the reveal in order, one step per call, so reveals never overlap), `TURN_SECONDS = 60`, `nextDeadline(before: Room, after: Room, now: number): number | null` in `src/core/life/deadline.ts` (the only writer of `turnDeadline`; `lifeAction` calls it on every commit), `presenceOf(connections: unknown): 'online' | 'offline'` and `applyObservation(stored: {state: 'online' | 'offline', seq: number} | undefined, observed: {state: 'online' | 'offline', seq: number}): {state: 'online' | 'offline', seq: number} | null` (null means drop) in `functions/src/presenceMirror.ts`.

**Deadline writes:** resetting `turnDeadline` on every commit would break recovery: the first stalled-reveal advance (step 0 → 1) would push the deadline out again, so the second step would wait another full timeout. Card plays would also let a turn owner extend their own turn indefinitely. `nextDeadline` therefore returns, in this order: `null` when `after.phase !== 'playing'` (lobby, after `reset`); `now + TURN_SECONDS * 1000` when the commit moves the room from `lobby` to `playing` (`start`, including the first match after a `reset`), because a fresh match has no reveal and `turnCount: 0`, so neither rule below would fire and the first player would inherit a stale or missing deadline; `now + TURN_SECONDS * 1000` for a commit that starts a new reveal (the reveal's own deadline) or increments `turnCount`.

**Turn completion is counted, not inferred from `turn`.** When every other player is at the stage goal, `nextTurn` returns the same index (`state.ts:138-144` at `b169ac5`), so a finished turn leaves `turn` unchanged and an index comparison would leave the last player skippable right after their turn. `LifeState` gains `turnCount: number`, a monotonic integer starting at 0 and never wrapped (unlike `seq`, which wraps at `SEQ_CEILING`, `state.ts:129-132`). The reducer increments it exactly once per finished turn: a spin with no event, `rest`, `choose`, `exam`, `skip`, and the advance that completes a reveal (step reaching 2; the event spin itself doesn't count, because the turn finishes when its result is fully revealed). `buy`, `play` and a reveal advance that leaves the reveal pending don't touch it. So the completing advance starts the next owner's full turn, the first recovery advance keeps the stalled deadline, and card plays can't extend a turn. Every other commit returns `before.turnDeadline` unchanged.

**Presence model:** one uid can have several connections (two tabs share one Anonymous Auth uid), so a single `status/{uid}` flag would let one tab's disconnect mark the player offline while the other tab is still playing, and `canSkip` would skip an active player. `presence.ts` takes its uid from an awaited `currentUid()`, because the RTDB rules require auth. Each connection instead adds `status/{uid}/connections/{pushId}` (`push()` when `.info/connected` turns true) with `onDisconnect().remove()`, Firebase's documented per-connection pattern ([guide](https://firebase.google.com/docs/database/web/offline-capabilities#sample_presence_app)). The uid is online while any connection exists. The mirror is an RTDB `onValueWritten` trigger on `status/{uid}/connections/{pushId}` and writes `offline` only when the last connection is gone.

**Where the mirror writes:** the trigger knows only the uid, not which room the player is in, so it can't target a room document. It writes one top-level `presence/{uid}` document instead. `lifeAction` reads the members' `presence/{uid}` documents inside its transaction (at most 4 reads) to build the `presence` record for `canSkip` and `stalledReveal`; the Life scene watches its members' documents; the friends screen (Task 5.2) watches its friends' documents. The rule is `read: if request.auth != null` (an opaque uid plus online/offline) and `write: if false`.

**Versioned mirror:** re-reading alone is not enough, because two handlers can overlap: handler A (a disconnect) reads no connections, handler B (a new tab) reads one and writes `online`, then A finishes and writes its stale `offline`. So every add and remove also bumps a per-uid counter `status/{uid}/seq` in the same atomic multi-path update on `status/{uid}`: `update({['connections/' + id]: true, seq: increment(1)})` on connect, and `onDisconnect().update({['connections/' + id]: null, seq: increment(1)})` for the disconnect. The handler reads `status/{uid}` once, so connections and seq come from one snapshot, and computes `{state: presenceOf(connections), seq}`. The Firestore write is a transaction that stores `presence/{uid} = {state, seq}` only if `applyObservation` returns non-null, which happens when `seq` is greater than the stored seq. Older observations are dropped, so the newest RTDB state wins whatever order the handlers finish in. `canSkip` receives the `state` values. `database.rules.json` lets a uid write only under its own `status/{uid}`, and `seq` must be a number greater than its previous value.

- [ ] **Step 1: Failing tests.**
  - `canSkip` is false at `turnDeadline - 1` and true at `turnDeadline` when the current owner is offline or no longer a member. It is false for an online owner until `turnDeadline + 30_000`. It is false when the room is finished. It is false while a reveal is pending, even past the deadline.
  - `stalledReveal`: with `last.step` 0 and the roller offline, false at `turnDeadline + 29_999` and true at `turnDeadline + 30_000`; false at any time while the roller is online and still a member; true after the grace when the roller left the room while still connected; false when no reveal is pending. In `lifeAction`, a non-roller's `advance` is rejected before the grace ends and accepted after it. With the clock held at `turnDeadline + 30_000`, two recovery advances both succeed (`step` 0 → 1 → 2) without the clock moving; a third is rejected because no reveal is pending, and the completing advance sets `turnDeadline` to `now + 60_000` for the next owner.
  - Match start: a lobby created at `t0` that waits `t0 + 120_000` before `start` gets `turnDeadline = t0 + 180_000`, and `canSkip` for the first player is false at `t0 + 120_001`. `reset` sets `phase: 'lobby'`, `state: null`, `turnDeadline: null`; a second `start` at `t1` gets `t1 + 60_000` and `turnCount: 0`, and `seq` keeps increasing across the reset.
  - `nextDeadline` table: an event spin (reveal starts) → `now + 60_000`; an advance 0 → 1 → unchanged; an advance 1 → 2 → `now + 60_000`; a spin with no event → `now + 60_000`; `rest`, `choose`, `exam`, `skip` → `now + 60_000`; `buy` or `play` → unchanged.
  - Last player short of the goal (every other player at the goal, so `nextTurn` returns the same index and `turn` stays put): a spin with no event and a `rest` each increment `turnCount` and refresh the deadline to `now + 60_000`; `buy` and `play` leave `turnCount` and the deadline unchanged; `canSkip` is false at the old deadline after the refreshed turn.
  - Reducer: `turnCount` goes up by exactly 1 for each turn-ending action above, by 0 for `buy`, `play` and an advance 0 → 1, and by 1 (not 2) across an event spin plus its two advances.
  - `presenceOf`: `null` and `{}` → `'offline'`; `{a: true}` → `'online'`; `{a: true, b: true}` → `'online'`.
  - Two connections, one disconnects (RTDB emulator, `presenceMirror.test.ts`): connections `a` and `b` for uid `u1` mirror `online`. Removing `a` leaves `presence/u1 == 'online'`, and `canSkip` stays false at `turnDeadline` for `u1`. Removing `b` then mirrors `offline`.
  - `applyObservation`: undefined stored → applies; observed seq 4 over stored seq 3 → applies; seq 3 over stored seq 4 → null; equal seq → null.
  - Reversed completion order (Firestore emulator, `presenceMirror.test.ts`): handler A observes `{connections: {}, seq: 3}` (offline) and handler B observes `{connections: {b: true}, seq: 4}` (online). Commit B's transaction first, then A's. Expected: `presence/u1` is `{state: 'online', seq: 4}`, and `canSkip` is false at `turnDeadline` for `u1`.
  - Disconnect bumps seq (RTDB emulator): after a client with connection `a` goes offline, `status/u1/connections` is empty and `status/u1/seq` went up by one.
- [ ] **Steps 2–5:** fail, implement (per-connection `push()` plus `onDisconnect().remove()` in `presence.ts`; plus the `seq` increment in the same multi-path update and its `onDisconnect().update`; the mirror reads `status/{uid}` once and writes `presence/{uid}` in a Firestore transaction guarded by `applyObservation`), pass, commit `feat(life): presence and turn deadline`.

Cost: RTDB data is a few bytes per status change, inside the 10 GB/month free download allowance. The mirror function adds 2 invocations per connect or disconnect.

### Task 3.6: Enforce App Check (blocked by D10)

**Files:** Modify `functions/src/index.ts:16` and `functions/src/lifeAction.ts` (`enforceAppCheck: true`). The console step is turning on Firestore and RTDB enforcement.

- [ ] **Step 1: Failing test.** In the emulator test, a call with no App Check token gets `unauthenticated`.
- [ ] **Steps 2–5:** implement, pass, commit `feat: enforce App Check on callables`.

Risk: medium (locks out unregistered dev tokens). Rollback: flip the flag back.

### Phase 4: ranking

### Task 4.1: Per-player scores keyed by uid, with a legacy-compatible top-N cache

**Files:** Modify `functions/src/core.ts` (`applyScore` keyed by uid; `periodKey`), `functions/src/index.ts:16-40` (require `request.auth`; write the per-player docs), `firestore.rules` and the rules tests (`scores/**` readable by anyone, written by no client), `src/firebase.ts:52-72` (`submitScoreOnline` calls `callAuthed`, so it awaits `currentUid()` itself), and `src/scenes/BirdScene.ts:196-232` (`runRankingFlow`).

**Every eligible run is recorded, not only top-five runs.** Today `runRankingFlow` returns at `BirdScene.ts:215` when `!qualifies(entries, score)`, before `submitScoreOnline` (`:221`), and `submitScore` writes only `leaderboards/bird` (`functions/src/index.ts:31-38`). The weekly and friends boards and the pinned `mine` row (Task 4.3) need a row for every player, so `runRankingFlow` submits every run whose score passes `isValidScore` (1 to `MAX_SCORE`, `functions/src/core.ts:21-23`) and, after Task 4.2, carries a valid `runId`. The name comes from `loadPlayerName()` (`src/core/playerName.ts`). The prompt appears only when no name is stored or when the run qualifies for the top five (today's prompt), and the entered name is saved with `savePlayerName`. In one transaction the function keeps the higher of the stored and new `best` in `scores/bird_all/entries/{uid}` and `scores/bird_{periodKey(now)}/entries/{uid}`, with the period computed on the server, not from the client clock. It updates the legacy `leaderboards/bird` top-five cache separately through `applyBest`, only when the run qualifies. Today Bird submits straight from `BirdScene.ts:221` through `submitScoreOnline` (`src/firebase.ts:60`), and Task 3.2 signs in only from the Life scenes, so without this a visitor who only plays Bird would be rejected.

**Interfaces:** Produces `applyBest(entries: Entry[], candidate: Entry & { uid: string }): { entries: Entry[]; qualified: boolean }`, `periodKey(date: Date): string` (ISO weeks in Asia/Tokyo, such as `'2026-W52'`; moved here from Task 4.3 because the weekly doc is written here first), and `submitScore` returns `{ entries: Entry[]; qualified: boolean; best: number }`. Each uid holds at most one row. Legacy rows without a uid are kept until they are pushed out.

- [ ] **Step 1: Failing tests.** The same uid posting 10 and then 20 leaves one row with 20. The same uid posting 20 and then 10 keeps 20 with `qualified: false`. The 5 legacy rows `{name, score, at}` survive a merge. Personal best below the global cutoff: with the top five at 40–80 and a uid whose stored best is 10, a run of 25 writes `best: 25` to both `scores/bird_all/entries/{uid}` and the current week's doc, leaves `leaderboards/bird` unchanged, and returns `qualified: false`. A later run of 15 leaves both at 25. On the client, a non-qualifying run with a stored name calls `submitScoreOnline` without prompting. `periodKey(new Date('2026-12-27T15:30:00Z'))` is `'2026-W53'`, and the week crosses the year at the Tokyo midnight boundary, so pin both sides. Bird-only visitor: on a freshly imported `src/firebase.ts` with mocked auth and functions and no prior `currentUid()` call, `submitScoreOnline('bird', 12, 'あお')` signs in anonymously before the callable runs, and resolves. In the emulator test, a `submitScore` call without auth gets `unauthenticated`.
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(ranking): one best score per player`.

Migration: the existing `leaderboards/bird.entries` keep their shape. Old clients read them unchanged (D9). Cached old bundles call `submitScore` without auth and get `unauthenticated`, which their UI already shows as `とうろくに失敗しました` (`BirdScene.ts:229`). Cost: one `submitScore` call per Bird run instead of per top-five run, plus 2 reads and up to 2 writes; at the measured traffic this stays inside the free tier, and `maxInstances: 1` (`functions/src/index.ts:16`) still bounds the abuse cost.

### Task 4.2: Bird run token (plausibility)

**Files:** Create `functions/src/startRun.ts`. Modify `functions/src/index.ts`, `src/firebase.ts` (`startRunOnline()` through `callAuthed`) and `src/scenes/BirdScene.ts:221`.

**Interfaces:** `startRun(): { runId: string }` stores `runs/{runId}` as `{uid, startedAt}`. `submitScore({ runId, score, name })` rejects when `now - startedAt < score * MIN_MS_PER_PIPE`. Take `MIN_MS_PER_PIPE` from `src/core/tuning.ts` (pipe spacing divided by scroll speed).

- [ ] **Step 1: Failing test.** A score of 50 submitted 2 s after `startRun` is rejected. A reused `runId` is rejected. On a fresh module, `startRunOnline()` signs in before calling `startRun`.
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(ranking): run tokens for bird scores`.

Cost: +1 write and +1 read per run, which is negligible against the free tier. `submitScore` marks `runs/{runId}` used in the same transaction that writes the scores, so a retry can't double-submit. Cached old bundles send no `runId` and are rejected from this PR on.

### Task 4.3: Life results, weekly and friends boards, and RankingScene

**Files:** Modify `functions/src/lifeAction.ts` (write `rankPlayers` totals, `room.ts:562-575`, to `scores/life_all/entries/{uid}` and `scores/life_{periodKey(now)}/entries/{uid}`, keeping each player's higher `best`, in the same transaction as the commit where `before.state.finished` is false and `after.state.finished` is true, so retries and later commits never write results twice). Create `src/scenes/RankingScene.ts`, `src/core/rankingView.ts` and `src/__tests__/rankingView.test.ts`. Modify `src/main.ts:51`, `src/scenes/MenuScene.ts` and `src/firebase.ts` (`fetchRanking(game, period)`, which awaits `currentUid()` because the friends board reads the owner-only `users/{uid}/friends` and `mine` needs the uid; the public top-N stays readable without auth).

**Interfaces:** Consumes `periodKey` from Task 4.1. Produces `rankingView(rows: Row[], me: string): { top3; rest; mine: Row | null }`.

- [ ] **Step 1: Failing tests.** The commit that finishes a match writes one row per member to the all-time and weekly Life docs; a further commit on the finished room, or a retried finishing call that hits `aborted`, writes nothing more. `mine` is pinned when the player ranks outside the top 50. The friends board uses chunks of at most 30 uids per `in` query. Opening Ranking from the menu on a fresh module signs in before the friends query runs.
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(ranking): ranking screen with weekly and friends boards`.

Cost: the screen reads up to 50 rows, plus `ceil(friends/30)` queries.

### Phase 5: friends

### Task 5.1: Profiles and friend codes

**Files:** Create `functions/src/friends.ts` (`ensureProfile`, `addFriend`, `respondFriend`, `removeFriend`) and `functions/src/__tests__/friends.test.ts`. Modify `firestore.rules` (users, friends and requests can only be read by their owner, and nobody writes them from a client), the rules tests, and `src/firebase.ts` (client wrappers for the four callables through `callAuthed`).

**Interfaces:** `ensureProfile({ name, legacyClientId? }): { friendCode: string }` makes an 8-character code from an alphabet without 0, O, 1 or I. `addFriend({ code })` creates `users/{target}/requests/{me}`. `respondFriend({ from, accept })` creates both `friends` documents in one transaction. The cap is `MAX_FRIENDS = 50`.

- [ ] **Step 1: Failing tests.** Adding yourself is rejected. A duplicate request is idempotent. Accepting makes both sides list each other. The 51st friend is rejected. A rules test checks that uid A can't read `users/B/friends`. On a fresh module, `addFriendOnline(code)` signs in before calling `addFriend`.
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(friends): profiles, codes and requests`.

### Task 5.2: Friends screen, invites and account linking (blocked by D5)

**Files:** Create `src/scenes/FriendsScene.ts`, `src/core/friendsView.ts` and `src/__tests__/friendsView.test.ts`. Modify `src/auth.ts` (`linkWithGoogle()` through `linkWithPopup`, keeping the uid) and `src/firebase.ts` (`watchFriends(onChange)`, which awaits `currentUid()` before subscribing to `users/{uid}/friends` and to each friend's `presence/{fid}` from Task 3.5, so "online first" has data). Opening Friends calls `ensureProfile({ name: loadPlayerName(), legacyClientId: legacyClientId() })` first, so the screen always has the player's friend code and a profile exists before any request.

- [ ] **Step 1: Failing test.** Opening Friends calls `ensureProfile` before rendering the friend code. `friendsView` puts online friends first (from `presence/{fid}`) and shows the guest banner only while `user.isAnonymous`. Opening Friends straight from the menu on a fresh module signs in before `watchFriends` subscribes. An invite produces the share text `あおはる 人生ゲーム コード XXXX` and calls `navigator.share`, falling back to the clipboard.
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(friends): friends screen and invites`.

Cost: 1 listener on your own friends subcollection (at most 50 documents).

## 4. Risks

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | Cutover (3.3) breaks old cached clients | high | low (unreleased game) | the rules deny old writes with a clear error, and old and new ship in one deploy |
| R2 | Phaser 4 renderer changes procedural textures | medium | medium | harness screenshots before and after (0.2), one PR, easy revert |
| R3 | Cold starts make turns feel slow | medium | medium | D8 (`minInstances: 1` on `lifeAction` costs about one idle instance) and an optimistic "rolling…" animation |
| R4 | Refactor drift in LifeScene | medium | medium | 1,416 existing tests, small tasks, harness |
| R5 | Anonymous players lose friends or rank when storage is cleared | high | medium | Google linking (5.2) and an up-front banner |
| R6 | App Check enforcement locks out dev or legit users | low | high | register the debug token first and watch the metrics for 7 days (D10) |
| R7 | Abuse reads drive cost (unauthenticated reads with no cap) | low | medium | Auth on reads, App Check, a budget alert (0.3) |
| R8 | Tokyo rates in §0.8 are third-party | n/a | low | confirm on the official page before budgeting |
| R9 | Each new function is another image for the nightly Trivy job, which already fails on buildpacks Go CVEs | high | low | group callables in one codebase and extend `deployed-image` to loop over the services |
| R10 | Friend names and room names expose offensive text | medium | medium | reuse `sanitizeName`, and decide on a word filter (D12) |
| R11 | Rewriting 104 private-access tests against seams silently drops coverage | medium | medium | move cases one-for-one per task, compare test counts in each PR (1,416 today), check that no `it(` disappears without a replacement |
| R12 | knip misreads dynamic use (Phaser scene keys, texture keys) as dead | low | low | knip only drops `export`; nothing is deleted without a failing build or test to prove it's unused |
| R13 | Deleted docs held rationale someone still needs | low | low | git history and PR bodies keep it; README keeps the operational how-to |

## 5. Decisions (recommended answer first)

| # | Decision | Recommended | Why | Trade-off | Status |
|---|---|---|---|---|---|
| D1 | Phaser 4? | **Yes, after Phase 1** | v3 is frozen at 3.90; v4 filters are the effects toolkit; little exposure (1 mask, 7 tints) | one PR of renderer risk | approved 2026-12-27 |
| D2 | Rive or Spine? | **Neither for now** | no rigged art or animator; built-ins cover the requested effects | no skeletal characters; Spine if that changes | approved 2026-12-27 |
| D3 | Online backend | **Firestore + callable functions** | fits ranking and friends queries, no new ops, $0 at launch scale | about 1 s fan-out latency, cold starts | approved 2026-12-27 |
| D4 | Presence | **RTDB per-connection `onDisconnect()` plus a per-uid `seq`** | official pattern, server-side disconnect detection; a second tab can't mark the player offline, and a stale mirror write is dropped | a second database in the project | approved 2026-12-27 |
| D5 | Identity | **Anonymous Auth + optional Google linking** | no sign-up friction, stable uid, linking keeps the uid | guests can lose data | approved 2026-12-27 |
| D6 | Sharing the reducer with functions | **pnpm workspace package `packages/life-core`** | one source of truth, already a pnpm workspace (`pnpm-workspace.yaml`) | deploy packaging must be checked | approved 2026-12-27 |
| D7 | Existing `rooms/life` at cutover | **Reset it and make it read-only** | ephemeral, 0 writes in 42 days | an in-progress game is lost (none expected) | approved 2026-12-27 |
| D8 | `minInstances` for `lifeAction` | **0 at launch, 1 if p95 latency exceeds 1.5 s** | no idle cost until it's needed | the first turn after idle is slow | approved 2026-12-27 |
| D9 | Legacy 青鳥 entries (5 rows, no uid) | **Keep until displaced** | no visible reset for players | they can never be claimed | approved 2026-12-27 |
| D10 | App Check enforcement | **After the debug token is registered and 7 days of metrics** | avoids a lockout | abuse stays possible meanwhile | approved 2026-12-27 |
| D11 | Budget alert | **$5/month alert on the project, if the spend cap from PR #18 doesn't already cover it** | 10x is about $6/month, so an alert means abuse or a bug | email noise if growth is real | awaiting user confirmation (conflicts with the standing no-budgets rule) |
| D12 | Name moderation | **Existing sanitizer plus a small blocklist; no free-text chat** | friends and ranking show names to strangers | blocklists miss things | approved 2026-12-27 |
| D13 | Release 人生ゲーム from `?debug=true` | **After Phase 3** | the current room is unsafe in public (§0.3) | online play waits for the cutover | approved 2026-12-27 |
| D14 | A separate cleanup PR ahead of the plan? | **Yes: C0** (untrack the `.pyc` + `.gitignore` + CI check, vite reference, the 2 production casts, 13 `export`s + knip in CI, the 30 stale docs, the survey warn) | no behaviour change, independent of every phase, removes noise from later diffs | the test-hygiene items wait for the Phase 1 seams (Task 1.6) | approved 2026-12-27 |
| D15 | How to parse room documents | **Hand-written guards in `life-core`, each under 40 lines** | reuses today's `isRenderable` checks, no new dependency in the client bundle or functions, one implementation for client and server | more lines than a schema library such as valibot or zod | approved 2026-12-27 |
| D16 | Stale docs | **Delete all 30 implemented plans and specs** | nothing links to them outside `docs/`; git and PRs #3–#99 keep them | rationale lives only in history (README keeps the how-to) | approved 2026-12-27 |
| D17 | Browser `console.warn` | **Remove all 5; keep the 7 CLI outputs in `scripts/audit`** | no log collection exists, so the warns reach nobody; failures become visible UI states | less devtools detail until a real logger such as Sentry is chosen | approved 2026-12-27 |
| D18 | Dead-code gate | **knip 6.58.0 in CI (default mode); production mode as a review list** | catches new unused exports mechanically | `knip.json` to maintain | approved 2026-12-27 |
| D19 | File-size limit | **CI gate at 400 lines after Task 1.6** | stops the next 3,000-line scene | some cohesive data tables need splitting too (`board.ts`) | approved 2026-12-27 |
| D20 | The next player's actions while a reveal is showing | **Reject them: only the roller's reveal steps and host reset pass** (`noPendingReveal`, Task 3.3) | the turn has already moved on and choose/exam reducers overwrite `last`, so an early action erases the reveal | the next player waits for the roller's two reveal steps; spin gains a reveal guard today's client lacks | approved 2026-12-27 (user decision) |
| D21 | A stalled reveal (roller offline past `turnDeadline` + 30 s grace) | **Any member may advance it** (`stalledReveal`, Task 3.5) | the turn has moved on, so otherwise only host reset frees the table; advancing completes the reveal in order and never overlaps reveals, so it is consistent with D20 | other players can finish an offline roller's reveal after 90 s in total | decided 2026-12-27 as a recommended implementation detail under the approved plan (host reset stays available) |
