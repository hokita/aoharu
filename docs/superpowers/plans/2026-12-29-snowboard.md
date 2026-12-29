# 白銀 (3D snowboard) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Changed 2026-12-29 (second rider feedback):** the rider is now an adult woman snowboarder with a visible painted face, goggles that move up and down, a spring-driven ponytail and a fitted jacket. §1.4 is rewritten with new renders. D11 was re-checked and stays A, with new measurements (2,984 triangles, 5 rider draw calls, 154 kB chunk). Task 1.4, Task 2.1, sizes and risks are updated. Everything else is unchanged.

**Status (2026-12-29):** approved by the user on 2026-12-29 with the recommended answers for D1, D2, D3, D4, D7, D11 (rig in code with a painted face, the woman rider) and D12. D5, D6, D8, D9 and D10 stay open until their phases. Phase 1 is in progress, one PR per task in order.

**Goal:** Add a fourth menu entry, 白銀 (working title): an endless downhill snowboard run in real 3D. You steer around trees and rocks, a run lasts 1–3 minutes, and the score is metres travelled. It ships behind `unreleased` first and joins the existing 青鳥 leaderboard flow later.

**Architecture:** A deterministic, pure game core (`src/core/snow/`) owns the course, movement, collisions and score, and is tested with vitest. A Phaser `SnowScene` owns input, HUD, menus and flow, like every other scene. 3D drawing is a thin Three.js adapter in a lazily imported chunk. It draws into its own `<canvas>` placed **behind** the Phaser canvas, and Phaser runs with `transparent: true`. Phaser keeps all input and text, so no DOM overlay captures taps. Scores go through the existing `startRun` / `submitScore` callables, which get per-game rules.

**Tech Stack:** Phaser 4.3.0, three 0.188.0 (r188, `WebGLRenderer`, npm `time.modified` 2026-12-21), @types/three (dev), TypeScript 5.9, Vite 6.4.6, Vitest 4.1.12, Biome 2.5.11, pnpm 11.18.0, Firebase JS SDK 12.18.0, firebase-functions 7 on Node 24 (asia-northeast1).

**Spec:** this document (§0–§2 are the design record, §5 the decisions).

**Baseline:** origin/main `885f8c5` ("Friends sheet on glass and a ともだち menu link (redesign step 6 of 6) (#160)"). Facts checked on 2026-12-29.

## Global Constraints

- No code comments and no lint suppression (user CLAUDE.md). Red/green TDD for every task.
- Every implementer invokes `unslop-code` before writing code and before reporting done. Every UI task invokes `unslop-ui` and shoots before and after with the harness. No file over 400 lines (`pnpm check:size`), no function over about 40.
- PRs and commits are in English. Each PR goes through the Codex review loop, then a squash merge.
- `pnpm lint`, `pnpm test`, `pnpm run build`, `pnpm knip`, `pnpm --dir functions run build` and the emulator job stay green.
- **3D is allowed only inside the snow game's lazy chunk** (if D1 is approved). Nothing from `three` may appear in the `main` chunk. Other scenes stay 2D, which narrows renewal-plan line 23 ("Rendering stays 2D. Nothing 3D gets in") instead of dropping it.
- Original game: no name, character, course, art, music or look taken from an existing snowboard game. All geometry is procedural, all sounds are synthesized `ToneSpec`s like `src/audio/sfx.ts`, and new icons come from the already credited game-icons.net set (CC BY 3.0, `README.md:99`) or are drawn in code.
- Insets stay in scene coordinates (420×912, `src/gameConfig.ts`). The canvas stays full-bleed.
- Overlays toggle `disableInteractive()`/`setInteractive()` with their visibility.
- UI copy is Japanese and matches 青鳥's tone: short, mostly kana, and it uses the existing labels `もう一度`, `メニューへ`, `ランキング入り！`, `なまえを入力`. Use the type scale `TYPE` (13/16/20/28/36/48), at most 4 sizes per screen, one primary button (`0xf5c242`, label `#3d2c00`), and radius 12.
- Play-field effects (snow spray, crash shake) may use glow and motion. They respect `prefers-reduced-motion` (`src/ui/reducedMotion.ts`).

## Review Focus

1. **App sent to background mid-run** (iOS app switch, lock screen). Expected: the run pauses, and on return a pause sheet waits for a tap. There is no jump forward from one huge `dt`. Test: Task 1.1 `stepRide` clamps `dt` to 50 ms; Task 1.3 `visibilitychange → hidden` sets `paused`.
2. **Stale lazy chunk after a deploy.** An open tab from the previous deploy taps 白銀 and `import()` 404s on the old hashed file. Expected: `よみこめませんでした` plus `ページをよみこみなおす` (which reloads), never a frozen scene. Test: Task 1.3 `loadSlope` rejection → `failed` state.
3. **WebGL context lost** (iOS reclaims GPU memory with several tabs open). Expected: the run pauses and shows the same failed state with a retry. Test: Task 1.2 `webglcontextlost` → `onLost` callback.
4. **Two fast taps on the start button** (the double-tap bug fixed in #79 for the dice). Expected: one run starts and the second tap steers. Test: Task 1.3 `startRun` is idempotent while `phase === 'riding'`.
5. **Rotation or resize mid-run.** Expected: the 3D canvas keeps exactly the Phaser canvas's CSS rect, so the HUD and slope never drift apart. Test: Task 1.2 `mirrorRect` copies the Phaser canvas `getBoundingClientRect()` on `resize`.

---

## 0. Current state (origin/main 885f8c5, 2026-12-29)

| Area | Fact | Source |
|---|---|---|
| Games | 青鳥 (released), 人生ゲーム (`unreleased: true`) | `src/games.ts` |
| Menu | One plate per visible game, then a row of 3 links (ランキング, ともだち, アイデアをおくる). Unreleased games show only with `?debug=true` and carry a `開発中` tag | `src/scenes/MenuScene.ts`, `src/ui/menuPlates.ts`, `src/ui/menuPlateContent.ts:42` |
| Icon type | `icon: 'bird' \| 'die' \| 'disc'` | `src/games.ts:7` |
| Ranking | Bird only. `BIRD_KEY = 'bird'`, heading `青鳥 トップ5`, top 5 | `src/scenes/RankingScene.ts:15,51` |
| Score server | `GAME_KEYS = new Set(['bird'])`. `MAX_SCORE = 999` for every game. `runProblem` applies Bird's `MIN_MS_PER_PIPE` to every game. `startRun` stores `{uid, startedAt, used}` with no game | `functions/src/index.ts:20,58-63`, `functions/src/core.ts`, `functions/src/runs.ts` |
| Firestore rules | `leaderboards/{gameKey}` and `scores/{board}/entries/{uid}` are public-read and server-write, already generic per game | `firestore.rules:4-12` |
| Audio | Synthesized tones (`ToneSpec`), no audio files | `src/audio/sfx.ts` |
| Bundle | `main` 2,094.81 kB (491.27 kB gzip), `firebase` 933.28 kB (230.02 kB gzip), no code splitting. `dist/` is 3.7 MB with art | `pnpm run build` at 885f8c5 |
| Harness | `pnpm shots <dir>` captures every scenario at 420×912 @2x, including `menu` and `ranking` | `tools/harness/shots.ts`, `scenarioNames.ts` |
| Prior rule | Renewal plan Global Constraints: "Rendering stays 2D. Nothing 3D gets in: no WebGL 3D libraries and no Three.js." | `docs/superpowers/plans/2026-12-26-aoharu-renewal.md:23` |

## 1. The game

### 1.1 Concepts

| | A. 白銀: endless run (recommended) | B. Gate run against the clock | C. Trick run |
|---|---|---|---|
| A 1–3 min session | Speed rises from 10 to 24 m/s. Trees and rocks thicken. You weave until you hit one. Each run is a new seeded course | A fixed 60–90 s course of gate pairs. A missed gate adds 3 s, and a crash ends the run | A 90 s course with kickers. Hold to crouch, release to jump, and swipe in the air to spin. Points for a clean landing, ×combo |
| Phone | Hold the left or right half of the screen to carve. Tilt is opt-in later (D4) | Same | Hold, release and swipe: three gestures on a small screen |
| Desktop | ← → or A D. Space starts and retries | Same | ← → and Space for jumps, ↑ ↓ to spin |
| Lose | Crash into an obstacle | Crash, or time runs out | Bad landing = combo lost. The run ends on time |
| Score | Metres, integer, higher is better | Time in ms, **lower** is better | Points, higher is better |
| Ranking fit | Fits the existing descending board as is | `applyBest` sorts descending, so the board needs ascending support | Fits, but a score is hard to check for plausibility |
| Why it would fail | A long run gets repetitive (mitigated by the speed ramp and course patterns) | Needs a designed course; replay value drops once learned | Controls and air physics take the most tuning; worst on phone |

Recommendation: **A**. It is the closest fit to 青鳥 (one input, instant retry, "どこまでも"). It reuses the leaderboard semantics and the run-token check without new sort orders. It is also the smallest playable slice. B's gates can come back as bonus flags in A (Phase 2, optional).

### 1.2 Rules for A (values are the starting tuning, revised in Task 2.2)

| Item | Value |
|---|---|
| Playable width | x ∈ [−6, 6] m. The edges are a tree line that ends the run like any tree |
| Forward speed | `v = min(10 + 0.12·t, 24)` m/s, with t in seconds since the start |
| Carve | Lateral speed toward the held side up to 7 m/s, accel 30 m/s², returns to 0 at 20 m/s² when released. The board yaw follows lateral speed (visual only) |
| Obstacles | Trees r = 0.6 m and rocks r = 0.8 m, generated in 20 m chunks from a seeded PRNG. The first 80 m after the runway stay clear, then 1 per chunk to 770 m, rising to 10 per chunk by 1,110 m (retuned in Task 2.2). Every chunk keeps at least one 2.4 m gap (generator invariant, tested) |
| Collision | Rider circle r = 0.4 m vs obstacle circles in the x–z plane |
| Score | `floor(distance in m)`. Shown as `1,240 m` |
| Timestep | Fixed 1/60 s steps, render interpolated, `dt` clamped to 50 ms (Review Focus 1) |
| Session estimate | 60–90 s at 600–1,500 m for a new player, 3 min for a strong one. **Not playtested.** Task 2.2 tuned it with a bot over seeds 1–50: with a 200 ms reaction delay the median run is 64 s; reacting instantly, the median is 1,228 m |

### 1.3 How it fits the collection

| Surface | Change |
|---|---|
| Menu | New plate `白銀`, tagline `山をくだれ、どこまでも` (mirrors 青鳥's `空をとべ、どこまでも`), accent `0x5ec8d8`, icon `board`. `開発中` tag while unreleased |
| Ranking | Two tabs at the top of the sheet, `青鳥` and `白銀`, reusing the lobby tab pattern (`src/core/lobbyTabs.ts`). The heading reads `白銀 トップ5`, rows show `1,240 m`, and the primary button is `白銀であそぶ` |
| Friends | Not in v1 (D8). Later: `ともだちのベスト` rows on the result sheet from `scores/snow_all/entries/{friendUid}` |
| Local best | `loadBest('snow')` / `saveBest('snow', m)` from `src/core/highScore.ts` |

### 1.4 The rider

Renders are on the plan page. They come from a throwaway prototype built in the scratchpad, never committed. The previous design (a chunky rider whose gaiter hid the face) is the as-is.

**Design (original, not based on any game or anime character):** an adult woman snowboarder, sporty and stylish, dressed in proper snow gear. She rides regular (left foot forward), so the chase camera sees her side and back. Her ponytail and scarf trail behind her.

| Element | Decision | Why |
|---|---|---|
| Proportions | Adult: head about 1/5.5 of standing height, narrower shoulders, slimmer limbs. A fitted jacket with a waist (lathe profile: hips 0.152, waist 0.128, chest 0.162) and slim pants. Ordinary snow-gear volume, no exaggerated proportions | Reads as an adult and is still legible at phone size |
| Face | Visible face from a 256×256 canvas texture on a patch of the head: brown eyes with highlights, lash line, thin brows, a light blush, a small smile, a hint of a nose. Head slightly oval (y 1.14, z 0.88) | Appealing at close-up, still a few dots at phone size. No image files |
| Goggles | Own bone. **Up on the beanie** on the title and result, **down over the eyes** while riding (0.7 rad pivot around the head centre) | Shows the face when the camera is close, covers it while riding |
| Hair | Dark brown `#3b2622`: back cap, fringe under the beanie, two side locks, and a **4-bone ponytail** with a yellow hair tie on the same damped spring as the scarf | The ponytail is now the main moving accent seen from the chase camera. 14:1 against snow |
| Jacket | `#2f6fd0` with a white zip and collar and a yellow `#f5c242` waistband | aoharu blue, 4.9:1 on snow. The waistband marks the waist |
| Pants, boots | `#1f2d4d` / `#16203a` | 13:1 on snow, so the legs read in a tuck |
| Beanie, mitts | Coral `#f2667a`, white pom | 3:1 on snow and strong against the sky. Marks the head and hands |
| Scarf | Short yellow scarf, 2 bones | A small second accent. The ponytail carries most of the motion |
| Board | Unchanged: ink base, yellow nose and tail, white paper plane | Echoes the menu art |

**Re-check of the build options with a face and hair (measured 2026-12-29):**

| | A. Procedural rig in code + face texture (recommended) | B. Commissioned glTF model | C. A plus toon shading and outlines |
|---|---|---|---|
| Rider triangles (incl. board and face) | **2,984** (was 2,076) | Per brief: ask for ≤ 4,000 with a face and hair | 2,984, plus the hull (about 5,600 drawn) |
| Rider draw calls | **5** (body, face, board, shadow, effects; was 4) | 3–5 | 7 |
| Whole frame (budget 50 / 20k) | **18 calls, 12.5k tris** in a carve | about the same | 18–20 calls, 15.0k tris |
| Download | Chunk 133 → **154 kB gzip** (+21 kB, measured; was +18) | `GLTFLoader` +27 kB gzip plus the model; a textured face and hair push it to an estimated 200–500 kB (**unverified**) | Same as A |
| Face quality | Painted 2D features on a low-poly head: clean and cute at a distance, flat close up. No expressions beyond pose | Best: modelled features, blendshape expressions if ordered | The outline breaks up around the face patch and hair (see the render). A cel look suits the painted face, but the noise outweighs it |
| Phone fps risk | Low | Low to medium | Medium |
| Work | ~450 lines (was ~350): adds the face texture, goggles bone and ponytail spring | Brief, review and integration. A female character with a face and hair sits at the upper end of the price ranges | A plus ~60 lines |
| Cost and licence | ¥0 | **Paid**: about ¥100k–150k+ (Lancers/CrowdWorks rates for a model, rig and animation; seller-advertised), with a written commercial licence or copyright transfer | ¥0 |

**Verdict: A stays recommended** (D11 unchanged). The face adds one draw call and 908 triangles and keeps well inside the budget. The face and hair narrow the gap to B, because faces are where hand-made work shows most. If you want a specific look that painted features can't reach, B is the route, with a paid brief. C is not better: its outline turns noisy around the face and hair.

**Poses and motion** (pose targets are pure data in `src/core/snow/riderPose.ts` and blend over 120 ms):

| State | Pose | Trigger |
|---|---|---|
| Title idle | Faces the camera three-quarters, goggles up, a small wave with the near hand at head height, slight hip shift, breathing, breath puffs to the side of the face every 2.5 s | `phase === 'title'` |
| Carve right / left | Toe-edge roll −0.38 rad or heel-edge roll +0.36 rad, goggles down, arms balancing, ponytail and spray trailing | `vx` (lean ∝ `vx / 7`) |
| Speed tuck | Pelvis drops 0.86 → 0.58, back bent, mitts by the knees | No steering for 0.6 s at `v ≥ 18 m/s` |
| Hop | Not in v1: the course has no bumps | n/a |
| Crash | 0.6 s tumble onto the back, arms up, a burst of snow, then settle | `ride.crashed` |
| Result | Confident stance: board planted upright, one mitt on its top edge, the other hand on her hip, goggles up, head tilted toward the camera | `phase === 'result'` |

Secondary motion: the ponytail (4 bones) and scarf (2 bones) share one damped spring driven by speed, steering and head tilt, capped so they never stand straight up. Spray is one pooled `InstancedMesh` of 40 chips, and breath puffs show on the title and result only. **Reduced motion:** the ponytail and scarf hold a fixed angle per speed, the wave and breathing stop, there is no spray, breath or camera shake, and the crash cuts straight to the settled pose.

**Camera:** to keep the rider readable at phone size, the rider is drawn at 1.3× (visual only; collision radius stays 0.4 m), and the chase camera moves from `(0, 7.5, 10) → (0, 0, −14)` to `(0, 5.6, 8.2) → (0, 0, −11)`. Title and result use a front three-quarter camera with the rider in the upper half, above the sheet.

**Colour variants (D12, default off for v1):** later, four outfit presets (jacket, beanie and mitts, scarf) picked on the title sheet and stored locally, with no server field. They only swap vertex colours, so there is no new draw call.

## 2. Tech

### 2.1 Options (measured 2026-12-29 with throwaway Vite 6.4.6 builds of one slope scene: ground, 70 instanced trees, flags, rocks, a rider)

| | Three.js r188 `WebGLRenderer` (recommended) | Babylon.js 9.40 (`@babylonjs/core` deep imports) | Phaser-only fake 3D |
|---|---|---|---|
| Added download, lazy | **540 kB raw / 133 kB gzip**, one chunk | **1,149 kB / 275 kB gzip** main chunk plus 25 shader and loader chunks (about 115 kB gzip more, loaded on demand) | about 0 (game code only) |
| vs today's first load (721 kB gzip) | +18%, paid only by players who open 白銀 | +38–54% | 0 |
| Look | Real perspective, fog, lighting, instancing | Same, plus a physics and inspector ecosystem we don't need | Road-style scaled sprites. It reads as "retro pseudo-3D", not 3D |
| Fit with Phaser | A second canvas behind Phaser; we own a ~150-line adapter | Same layering, heavier engine with its own loop | Native, no second canvas |
| Risk | Two WebGL contexts at once (Phaser + three) | Same, plus chunk-size regressions reported in 9.x (forum, 9.8.0) | Breaks the "3D" ask |

**Why not three's `WebGPURenderer`:** Safari 26 turns WebGPU on by default on iOS 26 (WebKit / web.dev, 2025-09), but older iPhones still need WebGL 2. `WebGLRenderer` covers both with one path and a smaller import. Revisit only if we need compute effects.

### 2.2 Layering and lazy loading

```
#app (background #8ed0ff, was Phaser backgroundColor)
 ├─ canvas.snow3d   ← three.js, z-index 0, pointer-events none, mirrors Phaser canvas rect
 └─ canvas (Phaser) ← transparent: true, z-index 1, all input and HUD
```

- `main.ts` sets `transparent: true` and moves `#8ed0ff` to CSS on `#app`. Task 1.2 proves the other scenes are unchanged: every existing harness scenario before and after, with a pixel diff of 0 or a listed exception.
- `SnowScene` calls `await import('../snow3d/slopeView')`, so Vite emits a separate chunk. A CI check fails if the `main` chunk contains `WebGLRenderer`.
- On scene shutdown the adapter calls `renderer.dispose()`, `forceContextLoss()` and removes the canvas, so returning to the menu frees the GPU.
- Rejected: drawing three into a Phaser texture (a GPU→CPU copy every frame is too slow on phones), and sharing Phaser's GL context (fragile shared GL state between two engines).

### 2.3 Performance target (mid-range iPhone, Safari)

- Target 60 fps, floor 30 fps. The budget is under 50 draw calls and under 20k triangles. The prototype draws **16 calls and 9.2k triangles** (`renderer.info`, desktop Chrome headless at 61 fps). With the §1.4 rider, face, spray and shadow it draws **18 calls and 12.5k triangles**. **That is not phone evidence.**
- Pixel ratio capped at 2. If the average frame time stays above 22 ms for 2 s, drop to 1.5, then 1. Antialias is on only at ratio ≥ 2.
- iOS Low Power Mode caps `requestAnimationFrame` at 30 fps. The fixed timestep keeps the game speed correct at any frame rate.
- **Unverified:** real iPhone numbers. Task 2.3 includes a device check by the user (no device here).

### 2.4 Assets, audio

- Geometry: procedural only (cones, cylinders, capsules, a displaced plane, `InstancedMesh`, the §1.4 rider rig), flat-shaded low-poly. The only textures are the board graphic and the face, both drawn into canvases at runtime. No model files or paid assets (unless D11 picks B).
- Audio: new `src/audio/snowSfx.ts` with `ToneSpec` cues for start, crash and new best. A carve hiss needs a filtered-noise voice, which `src/audio/player.ts` doesn't have yet: one small addition (Task 2.1). No music in v1.

### 2.5 Testing

| Layer | How |
|---|---|
| `src/core/snow/*` (course, ride, collide, score, tuning bot) | vitest, pure, seeded PRNG, no Phaser or three imports |
| `SnowScene` flow (phase machine, input mapping, failed and paused states) | vitest against an extracted `snowFlow` reducer, like `rankingView` / `friendsView` |
| Rider pose and IK (`riderPose.ts`, `legIk.ts`) | vitest, pure math (plain `{x, y, z}` vectors, no three) |
| `slopeView` adapter | Harness screenshots `snow-title`, `snow-run`, `snow-result`, `snow-failed`, plus `snow-rider-*` close-ups per pose (the CDP Chrome renders WebGL: the prototype rendered there) |
| Functions | vitest unit tests for `runProblem` per game, plus the emulator suite for `startRun({gameKey})` |
| Bundle | `scripts/checkChunks.ts`: `main` has no `three` code, and the snow chunk is under 200 kB gzip |

## 3. Server and anti-cheat

| Option | What it stops | Cost |
|---|---|---|
| **Run token + time plausibility (recommended)** | Replayed tokens, other users' tokens, and scores faster than physics allows (`score > elapsed_s × 24`) | Small: per-game rules, `gameKey` stored on the run |
| Deterministic replay on the server (input log + seed, shared core package like `life-core`) | Fabricated runs, unless someone writes a bot that plays legitimately | Large: float determinism across engines, payload limits, a new `packages/snow-core` |
| No server, local best only | Nothing | None, but then no ranking |

Realistic limit: a scripted client can still wait and then submit a plausible score. That is accepted for a hobby board, the same as 青鳥 today.

Changes: `GAME_RULES = { bird: { maxScore: 999, minMsPerPoint: MIN_MS_PER_PIPE }, snow: { maxScore: 99_999, minMsPerPoint: 42 } }` (1000/24 rounded up). `startRun({ gameKey })` stores the game, and a missing `gameKey` means `bird` so cached old Bird clients keep working. `submitScore` rejects a run whose stored game differs. No rules change.

## 4. Phased plan

| Phase | Ships | Size |
|---|---|---|
| 1 | Playable run behind `unreleased` (debug menu only), local best, no ranking, the §1.4 rider with its poses | 4 PRs, about 1,400 lines with tests |
| 2 | Polish: sound, spray, ponytail, scarf and breath motion, crash effects, tuning bot, adaptive quality, pause sheet | 3 PRs, about 800 lines |
| 3 | Ranking: per-game server rules, result-sheet ranking, Ranking tabs | 2 PRs, about 500 lines |
| 4 | Release: device check, drop the flag, glyph preload | 1 PR, about 50 lines |

### Phase 1: minimal playable run

### Task 1.1: Pure snow core

**Files:** Create `src/core/snow/random.ts`, `course.ts`, `ride.ts`, `collide.ts`, `tuning.ts`. Tests in `src/__tests__/snowCourse.test.ts`, `snowRide.test.ts`, `snowCollide.test.ts`.

**Interfaces (produces):**
- `seeded(seed: number): () => number`
- `chunkAt(seed: number, index: number): Obstacle[]` with `Obstacle = { x: number; z: number; r: number; kind: 'tree' | 'rock' }`
- `initialRide(seed: number): Ride` and `stepRide(ride: Ride, input: Steer, dtMs: number): Ride` with `Steer = -1 | 0 | 1`, `Ride = { t: number; x: number; vx: number; z: number; v: number; crashed: boolean; seed: number }`
- `scoreOf(ride: Ride): number` (floor of metres)
- The §1.2 constants live in `tuning.ts`.

- [ ] **Step 1: Failing tests.** `chunkAt(7, 3)` deep-equals `chunkAt(7, 3)`. Every chunk for seeds 1–200 and indices 0–80 has a gap ≥ 2.4 m inside [−6, 6]. Density at index 0 is 3 and at index 60 is 9. `stepRide` with `dtMs = 5000` advances no more than 50 ms of motion. `v` reaches 24 and stays there. Holding `1` for 1 s gives `vx` 7 and moves `x` right. A rider at `x = 6.1` is `crashed`. A tree at distance 0.99 m from the rider crashes and one at 1.01 m doesn't. `scoreOf` of `z = 1240.9` is `1240`.
- [ ] **Step 2:** `pnpm vitest run src/__tests__/snow*.test.ts`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement. `stepRide` runs fixed 1/60 s substeps.
- [ ] **Step 4:** PASS, plus `pnpm lint`, `pnpm knip`.
- [ ] **Step 5:** Commit `feat(snow): pure course, ride and collision core`.

### Task 1.2: 3D layer and slope view (lazy chunk)

**Files:** Create `src/snow3d/layer.ts` (canvas creation, `mirrorRect`, context-loss hook) and `src/snow3d/slopeView.ts` (scene, chase camera at `(0, 5.6, 8.2) → (0, 0, −11)`, instanced obstacles, a placeholder rider that Task 1.4 replaces, `render(ride, alpha)`, `dispose()`), plus `scripts/checkChunks.ts`. Modify `src/main.ts` (`transparent: true`), `index.html` (`#app` background `#8ed0ff`), `package.json` (`three@0.188.0`, `@types/three`, script `check:chunks`), `.github/workflows/ci.yml` (run `check:chunks` after build). Test `src/__tests__/snowLayer.test.ts`.

**Interfaces (produces):** `createSlopeView(host: HTMLElement, phaserCanvas: HTMLCanvasElement, hooks: { onLost(): void }): SlopeView` with `SlopeView = { render(ride: Ride, chunks: Obstacle[][]): void; dispose(): void }`, and `mirrorRect(source: DOMRect, target: HTMLCanvasElement): void`.

- [ ] **Step 1: Failing tests.** `mirrorRect` copies left, top, width and height into `style`. A dispatched `webglcontextlost` calls `onLost` once. `dispose()` removes the canvas from `host`. Use a fake canvas: jsdom has no WebGL, so the renderer factory is injected.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implement. Before flipping `transparent`, run `pnpm shots /tmp/before`. After it, run `pnpm shots /tmp/after` and diff every scenario.
- [ ] **Step 4:** PASS. `pnpm run build && pnpm check:chunks` → `main: no three`, `snow chunk ≤ 200 kB gzip`. Every harness scenario is unchanged.
- [ ] **Step 5:** Commit `feat(snow): lazy three.js slope layer behind the Phaser canvas`.

### Task 1.3: SnowScene, menu entry, harness scenarios

**Files:** Create `src/scenes/SnowScene.ts`, `src/core/snow/flow.ts` (phase machine), `src/ui/snowHud.ts`, `src/ui/snowSheets.ts` (title, result, paused, failed). Modify `src/games.ts` (entry plus `icon: 'board'`), `src/ui/menuPlateContent.ts` (board icon), `src/main.ts` (register the scene, add the snow glyphs in debug), `tools/harness/scenarioNames.ts` and `scenarios.ts` (`snow-title`, `snow-run`, `snow-result`, `snow-failed`). Tests `src/__tests__/snowFlow.test.ts`, `snowHud.test.ts`, and an update to `games.test.ts`.

**Interfaces:** Consumes Task 1.1 and 1.2. Produces `flow(state: SnowFlow, event: SnowEvent): SnowFlow` with phases `'loading' | 'failed' | 'title' | 'riding' | 'paused' | 'result'`, and `steerFrom(pointers: {x: number}[], keys: {left: boolean; right: boolean}): Steer` (left half = −1, right half = +1, both or none = 0).

Copy (fixed): title sheet `白銀`, `山をくだれ、どこまでも`, `画面の左右をおして まがる`, `ベスト 1,580 m` (hidden when there is no best), primary `すべる`. HUD: distance `1,240 m`. Result: `1,240 m すべった`, `ベスト 1,580 m` or `ベストこうしん！`, primary `もう一度`, link `メニューへ`. Loading: `よみこみ中…`. Failed: `よみこめませんでした`, primary `ページをよみこみなおす`. WebGL missing: `この端末では あそべません`, link `メニューへ`. Paused: `ひと休み`, primary `つづける`.

- [ ] **Step 1: Failing tests.** `flow(loading, loadFailed)` gives `failed`. A second `start` in `riding` is ignored. `hidden` in `riding` gives `paused`. A crash gives `result` with the score. `steerFrom([{x: 100}], none)` is −1, `[{x: 300}]` is 1, and both is 0. `visibleGames(GAMES, false)` excludes 白銀 and `visibleGames(GAMES, true)` includes it. The HUD formats `1240` as `1,240 m`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implement. The scene keeps no game rules, only wiring.
- [ ] **Step 4:** PASS. `pnpm shots` writes the 4 new scenarios. Manual: `pnpm dev`, `/?debug=true`, play a run on desktop and in Chrome device mode.
- [ ] **Step 5:** Commit `feat(snow): playable run behind the unreleased flag`.

### Task 1.4: Rider model and poses

**Files:** Create `src/snow3d/rider/parts.ts` (the §1.4 parts table and palette), `src/snow3d/rider/buildRider.ts` (skeleton, merge into one `SkinnedMesh`, board with canvas texture), `src/snow3d/rider/faceTexture.ts` (the 256×256 face drawn on a canvas, on a head patch), `src/snow3d/rider/applyPose.ts`, `src/core/snow/riderPose.ts` (pose targets and blend), `src/core/snow/legIk.ts` (2-bone IK on plain vectors). Modify `src/snow3d/slopeView.ts` (swap the placeholder, title and result cameras) and the harness (`snow-rider-idle`, `-carve-left`, `-carve-right`, `-tuck`, `-crash`, `-result` close-ups). Harness close-ups also add `snow-rider-face-title` and `snow-rider-face-result`. Tests `src/__tests__/snowRiderPose.test.ts`, `snowLegIk.test.ts`, `snowRiderParts.test.ts`.

**Interfaces:**
- Consumes `Ride` and `SnowFlow` phases (Tasks 1.1 and 1.3).
- Produces `riderPose(input: { phase: SnowPhase; ride: Ride; steerIdleMs: number; crashMs: number }): PoseTarget` with `PoseTarget = { roll: number; yaw: number; pelvisY: number; pelvisX: number; joints: Record<JointName, [number, number, number]>; wind: number; boardPlanted: boolean; gogglesUp: boolean }`.
- Produces `blendPose(a: PoseTarget, b: PoseTarget, k: number): PoseTarget` and `solveLeg(hip: Vec3, target: Vec3, length: number, forward: Vec3): { thighDir: Vec3; shinDir: Vec3 }`.
- `buildRider(palette: RiderPalette): RiderView` with `RiderView = { group: Object3D; apply(pose: PoseTarget, tMs: number): void; triangles: number }`.

- [ ] **Step 1: Failing tests.** `riderPose` with `vx = 7` gives `roll ≈ −0.38`, with `vx = −7` gives `roll ≈ +0.36`, and with `vx = 0` gives `0`. With no steering for 600 ms at `v = 18` it gives the tuck (`pelvisY 0.58`); at `v = 17` or 599 ms it doesn't. `crashed` with `crashMs = 0` gives the start of the tumble and at `crashMs ≥ 600` the settled crash pose. The `result` phase sets `boardPlanted: true`. `title` and `result` set `gogglesUp: true`, and `riding` and `crashed` set it to `false`. The title pose raises the near hand above the shoulder (the wave), and the result pose puts one hand at the hip and the other at the planted board's top edge (hand position within 5 cm of the target). `blendPose(a, b, 0)` equals `a` and at 1 equals `b`. `solveLeg` lands the ankle within 1 mm of the target for any reachable target, clamps an unreachable one to full extension without NaN, and always bends the knee toward `forward`. The parts table builds ≤ 3,200 triangles including the face patch, every part names an existing bone, and the face patch is the only textured rider part besides the board.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implement. Rigid skinning (one bone per part, weight 1), vertex colours, `MeshLambertMaterial({ flatShading: true })`, and a blob shadow (`CircleGeometry`, 16% ink).
- [ ] **Step 4:** PASS. The harness close-ups match the plan page renders. `renderer.info` in `?debug=true` shows ≤ 20 calls and ≤ 14k triangles in a carve.
- [ ] **Step 5:** Commit `feat(snow): rigged rider with face, goggles and carve, tuck, crash, title and result poses`.

**Phase 1 acceptance:** with `?debug=true` the menu shows 白銀 with `開発中`. A run starts, steers with touch halves and keys, ends on a crash and shows the result with the local best. `もう一度` restarts in under 1 s without reloading the chunk. `メニューへ` frees the 3D canvas. Without `debug`, nothing changes for players, and the `main` chunk grows by under 15 kB gzip.

### Phase 2: polish

### Task 2.1: Sound and play-field effects

Create `src/audio/snowSfx.ts` (`START`, `CRASH`, `NEW_BEST`) and add a noise voice to `src/audio/player.ts` for the carve hiss (gain follows `|vx|`). Snow spray from the board edge (one pooled `InstancedMesh` of 40 chips), the ponytail and scarf spring (`src/core/snow/trail.ts`: `stepTrail(state, wind, steer, headTilt, dtMs)` for the 4-bone ponytail and 2-bone scarf, damped and capped so neither points up), breath puffs on the title and result every 2.5 s, and a 200 ms crash shake. Reduced motion removes the spray, breath, shake and tumble, stops the wave and breathing, and holds the ponytail and scarf at a fixed angle per speed. Tests: `snowSfx` specs are inside the existing gain limits, the noise voice stops on scene shutdown, `stepTrail` stays within its angle caps for 10 s of random input and settles when the wind is 0, and reduced motion yields no spray or breath and a ponytail and scarf with no oscillation.

### Task 2.2: Tuning bot and difficulty

`src/core/snow/bot.ts`: a greedy steering bot over `chunkAt` and `stepRide`. Test: across seeds 1–50 the median bot distance falls between 600 and 1,500 m and the slowest run ends after at least 40 s. If it doesn't, tune `tuning.ts`. Optional bonus flags (B's gates) at +50 m each, behind a constant, only if D2's answer asks for them.

### Task 2.3: Adaptive quality, pause sheet, device check

`src/snow3d/quality.ts`: `nextPixelRatio(frameTimes: number[], current: number): number` (2 → 1.5 → 1 when the mean is > 22 ms over 120 frames, never back up mid-run). The pause sheet appears on `visibilitychange`. **User check on a real iPhone** in Safari: play 3 runs, report fps (shown with `?debug=true`) and any stutter. Phase 3 waits for this.

### Phase 3: ranking

### Task 3.1: Per-game score rules on the server

Modify `functions/src/runs.ts` (`GAME_RULES`, `runProblem(run, uid, gameKey, score, now)`), `functions/src/core.ts` (`isValidScore(v, max)`), `functions/src/index.ts` (`GAME_KEYS` from `GAME_RULES`, `startRun` reads an optional `gameKey`) and `functions/src/stored.ts` (`parseRun` reads `gameKey`, default `bird`). Tests: snow score 2,400 at 60 s passes and at 50 s is rejected `too fast`. A snow score of 100,000 is invalid. A Bird token used for snow is rejected `wrong game`. `startRun({})` stores `bird`. Emulator: `startRun({gameKey: 'snow'})` then `submitScore` writes `leaderboards/snow`. Deploy note: functions deploy before the client that sends `gameKey`. Bird keeps working either way.

### Task 3.2: Result-sheet ranking and Ranking tabs

Generalize `src/ui/birdRanking.ts` into `src/ui/gameRanking.ts` taking `gameKey` and a `format(score)`. Bird keeps its behaviour, and its tests move with it. `startRunOnline(gameKey)` in `src/firebase.ts`. `RankingScene` gets tabs `青鳥` / `白銀` (selected tab = last game played, else 青鳥), heading `{title} トップ5`, and `{title}であそぶ`. Tests: the tab view-model, the `1,240 m` row format, and Bird's ranking tests unchanged. Harness: `ranking` before/after plus a new `ranking-snow`.

### Phase 4: release

### Task 4.1: Release

After Task 2.3's device check and the user's go-ahead: remove `unreleased: true`, add the snow glyphs to the non-debug `document.fonts.load` string, and add the credit line for any new game-icons.net icon to the README. Harness `menu` before/after.

## 5. Decisions (recommended answer first)

| # | Decision | Recommended | Why | Trade-off |
|---|---|---|---|---|
| D1 | Allow 3D at all, given the renewal plan's "Rendering stays 2D" rule | **Yes, only inside 白銀's lazy chunk** | The ask is a 3D game. Lazy loading keeps the other games' download and renderer untouched | Revises an approved constraint. Two WebGL contexts during a snow run |
| D2 | Which game | **A: endless run, metres** | Closest to 青鳥, fits the current board and checks, smallest first slice | Less depth than tricks. Repetition risk handled by tuning |
| D3 | 3D tech | **Three.js r188 `WebGLRenderer`, lazy** | 133 kB gzip measured vs 275+ kB for Babylon. Covers iOS with and without WebGPU | We write the small adapter ourselves. Not "native" Phaser |
| D4 | Phone steering | **Hold the left/right half; tilt later as an opt-in** | No iOS permission prompt (`DeviceOrientationEvent.requestPermission` needs a gesture and HTTPS). Works the same on desktop with keys | Thumbs cover part of the lower slope. Tilt fans wait |
| D5 | Score unit and cap | **Integer metres, cap 99,999, per-game server rules** | Readable (`1,240 m`). Keeps `MAX_SCORE` 999 for Bird | Server code gets a per-game table |
| D6 | Anti-cheat depth | **Run token + time plausibility** | Same bar as 青鳥, about 100 lines | A patient scripted client can still post a plausible score |
| D7 | Name and tagline | **白銀 / 山をくだれ、どこまでも** | Two kanji like 青鳥. The tagline rhymes with 青鳥's | 白銀 is a common word: fine for a menu, weak for search |
| D8 | Friends in v1 | **No. Friends' bests on the result sheet later** | Ranking and friends both work today without it | Less social at launch |
| D9 | Ranking UI | **Tabs on the existing RankingScene** | One place for boards, reuses the lobby tab pattern | Ranking's layout changes for 青鳥 players too |
| D10 | Release gate | **After Phase 3 and the user's iPhone check** | Performance on phones is the main unknown | Release waits for a manual step |
| D11 | How to build the rider (re-checked for a face and hair) | **A: procedural rig in code with a painted face texture** (§1.4) | 5 draw calls and 2,984 triangles measured, chunk 154 kB gzip, ¥0. The toon outline (C) turns noisy around the face | Painted features are flatter than a modelled face. B (about ¥100k–150k+, paid) is the route if a specific look matters more |
| D12 | Colour variants or customization | **Off for v1; later 4 local presets** | Not needed to play; vertex-colour swaps add no draw calls | No personalization at launch |

Small details decided as the recommended option (listed for review): accent `0x5ec8d8`; the title uses a `すべる` button instead of tap-anywhere, because a tap on the slope also steers; no music in v1; distance shown with a thousands separator.

## 6. Cost (rates checked 2026-12-29, ¥161/$ from MUFG FX weekly 2026-12-21)

| Item | Per run | 1,000 runs/day | 10,000 runs/day |
|---|---|---|---|
| Firestore reads (board fetch 1 + submit transaction 4) | 5 | 5,000 (free: 50k/day) | 50,000 → at the free limit, about ¥0 |
| Firestore writes (run token 1 + token used 1 + up to 3 boards) | ≤ 5 | ≤ 5,000 (free: 20k/day) | ≤ 50,000 → 30k over × $0.115/100k ≈ ¥170/month |
| Function calls (`startRun`, `submitScore`) | 2 | 60k/month (free: 2M) | 600k/month, still free |
| Hosting transfer (snow chunk ≈ 170 kB gzip with game code: the prototype chunk with the rider measured 154 kB; cached after the first load) | first play only | 1,000 new players ≈ 0.17 GB (free 10 GB/month on Blaze) | shares the 10 GB/month with the rest of the site; 白銀 alone would fill it at about 59k first plays/month, then $0.15/GB |
| Hosting storage | about +0.6 MB per deploy | free up to 10 GB | same |

No paid asset, library or service (option B for the rider would be the only paid item, at about ¥100k–150k or more, and it is not recommended). three.js is MIT. Firestore Tokyo rates are the third-party figures already flagged in the renewal plan §0.8. Confirm them against the official Tokyo row.

## 7. Risks, out of scope, unverified

| Risk | Mitigation |
|---|---|
| iPhone frame rate unknown | Budget in §2.3, adaptive ratio (Task 2.3), user device check before release |
| `transparent: true` changes how other scenes look | Pixel diff of all harness scenarios in Task 1.2. Revert is one line |
| Stale chunk 404 after deploy | Failed state with reload (Review Focus 2) |
| Two WebGL contexts, context loss on iOS | `dispose()` + `forceContextLoss()` on shutdown, `onLost` → failed state |
| The run is boring after 3 tries | Bot-tuned ramp (Task 2.2), bonus flags optional |
| Rider unreadable at phone size or at a lower pixel ratio | 1.3× rider scale, closer chase camera, high-contrast jacket, pants and hair (4.9:1, 13:1 and 14:1 on snow); check at pixel ratio 1 in Task 2.3 |
| The face looks flat or off-model close up (painted features on a low-poly head) | The face is one canvas, so it is cheap to iterate; review the `snow-rider-face-*` shots with you before Phase 1 closes; B stays the fallback |
| The character drifts toward a sexualised or copied look as it is tuned | Fixed rules: adult proportions, ordinary snow-gear volume, poses limited to the §1.4 table, no reference to an existing character; the review checks the close-ups against them |
| Pose tuning takes longer than planned (stiff or odd poses) | Poses are data in `riderPose.ts`, reviewed through harness close-ups; the pose set is fixed at 6 for v1 |
| Skinning cost on older iPhones | One skinned draw with 22 bones; falls back to a fixed ride pose at pixel ratio 1 if frames stay slow |

**Out of scope:** multiplayer or ghost races, tricks (concept C), tilt control, music, character customization (D12), a hop pose (no bumps in v1), friends' boards, weekly board UI (weekly docs are already written server-side), WebGPU.

**Not verified:** real iPhone performance; Babylon's full lazy chunk set beyond the first scene; session length (no playtest); the Spark-plan transfer quota (360 MB/day on one localized pricing page only); whether three's `WebGPURenderer` falls back to WebGL 2 automatically (not needed with the recommended `WebGLRenderer`); option B's model size and the real quality of commissioned work (prices are seller-advertised listings); how the rider poses feel in motion (only still frames were rendered); how the painted face holds up at pixel ratio 1 on a real phone.
