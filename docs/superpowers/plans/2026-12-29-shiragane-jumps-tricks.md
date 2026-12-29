# 白銀 jump ramps and tricks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status (2026-12-29):** the orchestrator approved J1–J8 as recommended on 2026-12-29. Tasks 1 and 2 (gameplay) go ahead now, in parallel with 白銀 3D quality stage 1 (another worker). Task 3 (air poses, effects, sound) waits until quality stage 1's smoother-rider PR merges, because both change the rider. Phase 3 of the snowboard plan (ranking) stays paused and is not touched here.

**Goal:** Add kickers to the 白銀 course. Riding over one launches the rider, holding a side in the air spins the board, a clean landing adds bonus metres to the score, and a landing caught mid-rotation ends the run.

**Architecture:** Ramps are a pure function of `(seed, chunk index)` in `src/core/snow/`, like obstacles, and the generator clears a flight corridor and a landing pad behind each one. `stepRide` gains an airborne state (height, vertical speed, spin) inside the same fixed 1/60 s substeps, so runs stay deterministic. The three.js view only draws what the core says: one instanced wedge mesh, the rider's height and yaw, and a camera that follows the jump. Steering input is unchanged; the core reads the same `Steer` value as spin while airborne.

**Tech Stack:** Phaser 4.3.0, three 0.188.0, TypeScript 5.9, Vite 6.4.6, Vitest 4.1.12, Biome 2.5.11, pnpm 11.18.0. No new dependency.

**Spec:** this document (§1–§6). It extends `docs/superpowers/plans/2026-12-29-snowboard.md`, whose "Out of scope" listed tricks (concept C) and a hop pose. The user asked for both on 2026-12-29.

**Baseline:** origin/main `4a47064` ("白銀: adaptive pixel ratio and a debug fps readout (Task 2.3) (#172)"). Every number below was measured on 2026-12-29 against that commit and a throwaway prototype of this design (scratchpad copy, never committed).

## Global Constraints

- No code comments and no lint suppression. Red/green TDD for every task. Every implementer invokes `unslop-code` before writing code and before reporting done; every UI step invokes `unslop-ui` and shoots before and after with the harness.
- `pnpm lint`, `pnpm test`, `pnpm run build`, `pnpm knip`, `pnpm check:size` (400 lines per file) and `pnpm check:chunks` (snow chunk ≤ 200 kB gzip, no three in `main`) stay green.
- PRs and commits in English, one PR per task, opened against `main`, not merged by the worker. Commit with `git -c user.email=19848415+hokita@users.noreply.github.com commit`.
- `src/core/snow/*` imports neither Phaser nor three.
- Steering on the ground must behave exactly as today: `steerFrom`, `CARVE_*` and the touch and key bindings do not change.
- Every trick works with one thumb. No gesture other than holding the left or right half.
- Score stays an integer number of metres (D5 of the snowboard plan).
- UI copy is Japanese, short, mostly kana. Type scale `TYPE` only, at most 4 sizes on a screen, one accent (`#f5c242`).
- Play-field effects may use motion and respect `prefers-reduced-motion` (`still` in the view). The spin itself is game state and is always drawn.
- Original work: no trick names, art or course layout taken from an existing snowboard game. Tricks are named by their rotation in degrees.

## Review Focus

1. **A carve held across the lip.** A player dodging a tree rides onto a kicker still holding left. Expected: no spin starts until the thumb is lifted and pressed again. Test: Task 2 `a hold carried over the lip does not spin`.
2. **Thumb still down at touchdown.** Expected: a spin that lands within 30° of a half-turn is clean, and the carve resumes at once on the cleared pad. Test: Task 2 `landing with the side still held carves on the next step`.
3. **30 fps and 50 ms frames** (iOS Low Power Mode, a slow frame at the lip). Expected: the same takeoff and the same landing as at 60 fps. Test: Task 1 `one 50 ms step and three 1/60 s steps across the lip give the same ride`.
4. **App sent to background in mid-air.** Expected: the run pauses in the air and resumes the same jump. Test: Task 1 `hidden while airborne pauses and resume keeps height and vertical speed`.
5. **Both halves pressed in the air** (two thumbs, or ← and → together). Expected: steer is 0, so the board finishes to the nearest half-turn, the same as letting go. Test: Task 2 `both sides held counts as released`.

---

## 1. What changes for the player

| | As-is (`4a47064`) | To-be |
|---|---|---|
| Course | Trees and rocks only | A kicker every 80–200 m from 140 m on, 2.4 m wide, coral lip. Trees are cleared around the flight path and the landing |
| Riding over a kicker | n/a | The rider launches. Airtime 0.9 s at 140 m, 1.0 s at 500 m, 1.1 s at 1,000 m, 1.3 s from 1,983 m (top speed) |
| Input in the air | n/a | Hold left or right half (← → / A D): the board spins that way at 612°/s. Let go: it finishes to the nearest half-turn |
| Landing | n/a | Within 30° of a half-turn: clean. Otherwise the run ends with the existing crash |
| Score | `floor(distance)` | `floor(distance) + trick bonus`, still shown as `1,240 m` |
| HUD | Distance | Distance, the trick you would land now (`360`), and after landing `360 +20 m` for 1.4 s |
| Title hint | `画面の左右をおして まがる` | adds `ジャンプ中は おして スピン` |
| Result | `434 m すべった` | same heading, plus `きょり 414 m ＋ トリック 20 m` when the bonus is above 0 |

Images are on the plan page (as-is from an unmodified copy of `4a47064`, to-be from the prototype, both at 420×912 @2x, seed 7).

## 2. Controls

| State | Phone (one thumb) | Desktop | Effect |
|---|---|---|---|
| Ground | Hold left / right half | ← → or A D | Carve, unchanged |
| Kicker | Ride over it | same | Automatic takeoff |
| Air | Hold left / right half | ← → or A D | Spin left / right at 612°/s |
| Air | Let go, or both halves | no key, or both | Board turns to the nearest half-turn at 612°/s |
| Any | — | Space | Start, retry, resume (unchanged) |

A hold that started on the ground does not spin: the spin arms when the core sees `steer === 0` once in the air (immediately if the thumb was already up at the lip). Lateral speed is not steerable in the air; it decays at `CARVE_RELEASE` (20 m/s²), so the drift is at most 1.2 m.

## 3. Rules (starting tuning, from the prototype)

| Item | Value | Constant |
|---|---|---|
| Kicker | 2.4 m wide, 5 m long, lip 0.9 m high, quadratic profile | `RAMP_WIDTH`, `RAMP_LENGTH`, `RAMP_HEIGHT` |
| Placement | Chunks are grouped in blocks of 7 from chunk 5. Each block has one kicker in one of its first 4 chunks, picked by the seed. Lip at the chunk's middle, `x` = the lane centre clamped to ±3.5 m | `RAMP_PERIOD`, `RAMP_FIRST_CHUNK`, `RAMP_SLOTS`, `RAMP_MAX_X` |
| Takeoff | Crossing the lip line within the kicker's width, on the ground. `vy = 2.6 + 0.24·v`, start height 0.9 m | `LAUNCH_BASE`, `LAUNCH_PER_SPEED` |
| Gravity | 14 m/s² | `GRAVITY` |
| Forward speed | Same formula as on the ground, so `z(t)` does not depend on input | — |
| Spin | 612°/s while armed and held; released, toward the nearest half-turn at 612°/s. The board stops at 720° however long the side is held | `SPIN_RATE` |
| Clean landing | Spin within 30° of a half-turn at touchdown | `LAND_TOLERANCE` |
| Bad landing | `crashed = true`, no bonus for that jump. The ride keeps the landing angle in `missed`; the board stays at that angle through the 1.4 s crash tumble and the result sheet's first line is `スピンの とちゅうで ちゃくち` (PR #176 review, finding 1) | — |
| Bonus | 0 half-turns +0, 180 +10 m, 360 +20 m, 540 +40 m, 720 and above +80 m | `TRICK_BONUS` |
| Collisions in the air | Course edge only. Obstacles are checked again from the first step on the ground | — |
| Cleared zone | Within 3.2 m (plus the obstacle radius) of the kicker's `x`: trees from 11 m before the lip to the landing point plus 0.6 s of travel; rocks on the approach (to 1.5 m past the lip) and from 4 m before the landing point to the end of the pad. The pad end is measured to the obstacle's near edge plus the rider's radius, so nothing can be touched inside the 0.6 s (PR #174 review, finding 2). The pad end itself is conservative: the top speed the rider can reach by then, times airtime plus one 1/60 s substep plus 0.6 s, because the rider keeps accelerating in the air and touches down on a substep (PR #174, Codex). Rocks under the flight stay | `CORRIDOR_HALF`, `PAD_SECONDS`, `RIDER_R` |
| Kicker sides | The rider's height never jumps. Entering from the side climbs to the surface at 0.5 m per metre travelled (the surface's steepest slope is 0.36). Leaving the side at height becomes a fall from that height with vertical speed 0, through the air step. Crossing the lip inside the width while still climbing launches at full speed from the current height (PR #174 review, finding 1) | `RAMP_CLIMB_PER_SPEED` |
| Carve spray | None while airborne; chips already out fade (PR #174 review, finding 3) | — |

Reachable tricks, measured on the 720 retune PR (2026-12-29) with the side held until touchdown: at 10–12 m/s a press on the first airborne step lands a 540; from about 19 m/s (about 1,090 m) it lands a 720; at top speed (24 m/s, past about 1,980 m) a press up to 150 ms late lands the 720 and one 200 ms late does not. The user asked for that 100–150 ms window on 2026-12-29 (PR #176 review, finding 2); before, at 540°/s, the 720 needed the press on the first airborne step. `SPIN_RATE` went from 3π to 3.4π (540 → 612°/s), and the spin now stops at 720° so a full-flight hold at top speed cannot overshoot it. A hold that reaches touchdown between two tricks still ends the run, as before; letting go finishes to the nearest half-turn.

Because `z(t)` is independent of input, the generator knows the speed at each lip (`v = min(√(100 + 0.24·z), 24)`) and so the landing point, without simulating.

## 4. Score, and the paused Phase 3

- `distanceOf(ride) = floor(ride.z)`. `scoreOf(ride) = distanceOf(ride) + ride.bonus`. Local best (`saveBest('snow', score)`) stores the total.
- **D5 (integer metres, cap 99,999): unchanged.** A bonus is a whole number of metres.
- **D6 (time plausibility) must change when Phase 3 starts.** The planned rule `score ≤ elapsed_s × 24` would reject honest trick runs. Recommended replacement, not built now: the client submits `score` and `bonus`; the server checks `score − bonus ≤ elapsed_s × 24` and `bonus ≤ 80 × (floor((score − bonus − 130) / 140) + 1)` (one kicker per 140 m block, at most +80 each). That keeps the distance check as tight as planned.
- **D9 (ranking UI): unchanged.** Rows still read `1,240 m`.
- Bot tuning reads `distance`, not `score`, so difficulty targets do not move when bonus values are retuned.

## 5. Performance, bot, rollout

**Draw budget** (snowboard plan §2.3: under 50 calls, under 20k triangles). Desktop Chrome headless, pixel ratio 2, seed 7, `?debug=true` readout:

| Frame | As-is | Prototype |
|---|---|---|
| Dense course, 1,005 m | 9 calls, 10.4k tris | 11 calls, 9.4k tris (a kicker in view, fewer trees) |
| On a kicker, 419 m | — | 10 calls, 7.2k tris |

The prototype draws the kicker body and lip as two instanced meshes; Task 1 merges them into one with vertex colours, so the cost is +1 call and about 50 triangles per visible kicker (at most 2 in view). The landing burst reuses the 40-chip spray pool. The trick readout is one Phaser text. No new texture. Chunks: `slopeView` 157.8 → 158.3 kB gzip (Vite), `main` 497.0 → 498.4 kB gzip. **Not verified:** frame time on a real iPhone. The adaptive pixel ratio (Task 2.3 of the snowboard plan) is untouched; the user's device check after Task 3 covers a jump.

**Bot harness** (`src/core/snow/bot.ts`, seeds 1–50), unmodified bot on the prototype course:

| | As-is | Prototype | Test band |
|---|---|---|---|
| Instant bot, median distance | 1,228 m | 1,388 m | 600–1,500 m |
| Instant bot, shortest run | 64.2 s | 64.5 s | ≥ 40 s |
| 200 ms bot, median run | 64.1 s | 66.0 s | 60–90 s |
| Kickers taken / passed (instant) | — | 261 / 573, 0 bad landings | — |

The bands hold, with the instant median 112 m under its ceiling. If Task 1 lands above 1,500 m, lower `CORRIDOR_HALF` first, then `PAD_SECONDS`. Task 2 leaves the bot's look-ahead as it is (see Task 2 Step 3): over seeds 1–150 the bot lands no jump mid-rotation and earns no bonus.

**Headroom on top of quality stage 1.** Stage 1 (snow-capped trees, real shadows, standard materials, sky, tracks) lands before Task 3 and sets the new baseline; its budget is the other worker's to state. What this plan adds on top, with kickers casting and receiving shadows:

| | Without shadows (today) | With a shadow pass (stage 1) |
|---|---|---|
| Draw calls with a kicker in view | +1 | +2 (colour and shadow pass) |
| Triangles, 2 kickers in view | +0.1k | +0.2k |
| Textures, lights, render targets | 0 | 0 |
| Spin, landing burst, readout | 0 calls (rider yaw, the existing 40-chip pool, one Phaser text) | same |

Measured on a rough stand-in for stage 1 built in the prototype (1,024 px shadow map, standard materials, snow caps; not the other worker's design): the dense frame at 1,005 m drew 16 calls and 22.6k triangles without kickers and 20 calls and 22.8k with one, where the prototype kicker is two meshes (4 calls); Task 1 ships it as one mesh (2 calls). The stand-in already exceeds the 20k-triangle budget before kickers, because the shadow pass draws the forest a second time; that is a stage 1 sizing question, not a kicker cost.

Three things this plan needs from stage 1: the shadow camera must cover a rider up to 5 m above the snow (3.0 m apex plus her height) and a kicker 30 m ahead; snow tracks must stop while `ride.air !== null`; and once real shadows exist the blob-shadow drop from Task 1 (`shadowUnder`, `dropShadow`) is deleted with the blob. With real shadows the kicker reads by its own cast shadow and its coral lip, so its body can use the ground's snow material instead of the pale blue used today.

**Rollout.** 白銀 is `unreleased: true` (`src/games.ts`), so the menu shows it only with `?debug=true`. Each PR deploys on merge to `main` (`.github/workflows/deploy.yml`) and is visible only at `https://aoharu-34d5b0.web.app/?debug=true`. No extra flag. Task 1 alone is a complete state (kickers and straight jumps), so there is no half-working deploy between PRs.

## 6. Open decisions (recommended answer first)

| # | Decision | Recommended | Why | Trade-off |
|---|---|---|---|---|
| J1 | What starts a jump | **Riding over a kicker, automatically** | No new gesture; the thumb keeps steering up to the lip | No jump-timing skill, and no jump without a kicker. Alternative: hold both halves to crouch and release to pop, which needs two thumbs |
| J2 | Trick input | **Hold a side in the air to spin; letting go finishes to the nearest half-turn; a hold carried over the lip does not spin** | Same input as steering, one thumb, and the bot landed 261 of 261 jumps with it | One trick axis only. Re-pressing costs about 0.15 s of airtime. Alternatives: swipes (clash with a held carve), an on-screen trick button (needs a second thumb) |
| J3 | Trick set for v1 | **Spins only: 180, 360, 540, 720, either direction** | Small, readable from behind, needs no new pose rig | No grabs or flips. A grab would need a second input, so it is not one-handed; revisit after playtests |
| J4 | Bad landing | **More than 30° off a half-turn ends the run** | The orchestrator's brief asked for a crash on a bad landing (the user did not specify it); the finish-to-nearest rule makes it avoidable by letting go early | Harsh for a first try. Alternative: lose the bonus and keep riding, which removes the risk that makes a 540 worth more |
| J5 | How tricks score | **Bonus metres added to the one score (+10 / +20 / +40 / +80)** | Keeps D5's unit and the `1,240 m` board rows; at a median run about 10 kickers pass, so a 360 on each is worth about 16% of a score and a 540 on each about 33% | "Metres" stops meaning pure distance, and D6's server rule must change in Phase 3 (§4). Alternatives: a separate points score (changes D5 and the board), or unscored tricks (no reason to risk them) |
| J6 | Where kickers go | **On the safe lane, one per 140 m block, corridor and landing pad cleared** | Always reachable and always landable | Past about 1,100 m the lane is the only gap, so some kickers cannot be avoided (a straight jump is always safe). Clearing raised the bot's median distance by 13% |
| J7 | Obstacles while airborne | **No obstacle collisions in the air; rocks stay under the flight path, trees are cleared from it** | Flying over rocks is the visible reward for taking a kicker, and nothing is drawn passing through a tree | A kicker is a safe second. Alternative: trees still collide in the air, which punishes the 1.2 m drift the player cannot steer |
| J8 | Bonus for a straight jump | **+0 m** | A kicker should not be free points; only a spin pays | No feedback for a plain jump beyond the landing puff. Alternative: +5 m |

Small details decided as the recommended option (listed for review): the readout shows the rotation as a bare number (`360`); the landed line is `360 +20 m`; the result heading keeps `すべった` although the score now includes bonus metres; kicker body `0xdcebf7`, lip coral `0xf2667a` (the beanie colour); after a 180 or 540 the rider is drawn regular again on landing (no switch stance).

## 7. File map

| File | Responsibility |
|---|---|
| `src/core/snow/lane.ts` (new) | `laneCentre`, moved out of `course.ts` so ramps and obstacles share it |
| `src/core/snow/ramps.ts` (new) | Where kickers are, flight length, cleared zones, kicker surface height |
| `src/core/snow/air.ts` (new) | Takeoff, the airborne substep, touchdown |
| `src/core/snow/motion.ts` (new) | `approach` and the speed formula, shared by ground and air steps |
| `src/core/snow/tricks.ts` (new, Task 2) | Spin stepping, landing check, bonus table, readout text |
| `src/core/snow/ride.ts`, `course.ts`, `tuning.ts`, `bot.ts`, `flow.ts`, `screens.ts`, `spray.ts`, `riderPose.ts` | Modified |
| `src/snow3d/ramps.ts` (new) | Kicker instanced mesh |
| `src/snow3d/slopeView.ts`, `slopeLayout.ts`, `rider/buildRider.ts` | Rider height and yaw, camera, shadow |
| `src/ui/snowHud.ts`, `src/scenes/SnowScene.ts` | Trick readout |
| `src/audio/snowSfx.ts`, `snowAudio.ts` | Jump, landing and trick cues |
| `tools/harness/SlopeShotScene.ts`, `snowRides.ts` (new) | Deterministic stills of a given `Ride` |

## 8. Tasks (one PR each)

### Task 1: Kickers and straight jumps

**Files:**
- Create: `src/core/snow/lane.ts`, `src/core/snow/ramps.ts`, `src/core/snow/air.ts`, `src/core/snow/motion.ts`, `src/snow3d/ramps.ts`, `tools/harness/SlopeShotScene.ts`, `tools/harness/snowRides.ts`
- Modify: `src/core/snow/course.ts`, `ride.ts`, `tuning.ts`, `collide.ts` (unchanged API), `src/snow3d/slopeView.ts`, `slopeLayout.ts`, `rider/buildRider.ts`, `tools/harness/scenarioNames.ts`, `harness.ts`
- Test: `src/__tests__/snowRamps.test.ts`, `snowAir.test.ts`, `snowCourse.test.ts`, `snowRide.test.ts`, `snowBot.test.ts`, `snowSlopeLayout.test.ts`, `snowFlow.test.ts`, `harnessSnowRides.test.ts`

**Interfaces (produces):**
- `laneCentre(seed: number, index: number): number`
- `interface Ramp { readonly x: number; readonly z: number }` (`z` is the lip)
- `rampAt(seed: number, index: number): Ramp | null`, `visibleRamps(seed: number, z: number): Ramp[]`
- `speedAtZ(z: number): number`, `launchSpeed(v: number): number`, `airSeconds(v: number): number`, `landingZ(ramp: Ramp): number`
- `clearsObstacle(ramp: Ramp, obstacle: Obstacle): boolean`, `rampHeightAt(ramp: Ramp, x: number, z: number): number`
- `Ride` gains `y: number` and `air: Air | null` with `interface Air { vy: number }`; `initialRide` sets `y: 0, air: null`
- `leavesLip(ramp: Ramp, fromZ: number, x: number, z: number): boolean`, `takeoff(ride: Ride): Ride`, `airStep(ride: Ride, air: Air, dt: number): Ride` in `air.ts`; `approach` and `speedAt(seconds)` in `motion.ts`
- `shadowUnder(ride: Ride): { drop: number; scale: number }`, `riderPitch(ride: Ride): number` in `slopeLayout.ts`; `RiderView.dropShadow(under)`
- `createRamps(): InstancedMesh`, `placeRamps(mesh: InstancedMesh, ramps: readonly Ramp[]): void`
- `kickerRide(seed: number, sinceTakeoffMs: number): Ride` (harness: steers onto the first kicker and returns the ride that many ms from takeoff)
- Harness scenarios `snow-ramp`, `snow-air`

- [ ] **Step 1: Failing core tests.**

```ts
it('places one kicker per 7-chunk block from chunk 5, in its first 4 chunks', () => {
  for (const seed of [1, 7, 42]) {
    for (let block = 0; block < 20; block++) {
      const found = [0, 1, 2, 3, 4, 5, 6].filter((i) => rampAt(seed, 5 + block * 7 + i) !== null);
      expect(found).toHaveLength(1);
      expect(found[0]).toBeLessThan(4);
    }
    expect([0, 1, 2, 3, 4].every((i) => rampAt(seed, i) === null)).toBe(true);
  }
});
it('puts the lip mid-chunk on the lane, at most 3.5 m off centre', () => {
  const ramp = rampAt(7, firstRampChunk(7)); // test helper: lowest index with a kicker
  expect(ramp.z).toBe(chunkStart(firstRampChunk(7)) + 10);
  expect(Math.abs(ramp.x)).toBeLessThanOrEqual(3.5);
});
it('flies 0.86 s at 10 m/s and 1.29 s at 24 m/s', () => {
  expect(airSeconds(10)).toBeCloseTo(0.863, 2);
  expect(airSeconds(24)).toBeCloseTo(1.294, 2);
});
it('leaves no tree within 3.2 m of the kicker line that the rider could touch from 11 m before the lip to the pad end', ...);
it('leaves no rock on the approach or the landing pad, and keeps rocks under the flight', ...);
it('still keeps a 2.4 m gap in every chunk for seeds 1-200, indices 0-80', ...);
it('takes off when the lip is crossed inside the kicker width, and not 1.3 m to the side', () => {
  const ramp = rampAt(7, firstRampChunk(7));
  const before = { ...initialRide(7), x: ramp.x, z: ramp.z - 0.05, t: 10, v: 11.2 };
  expect(stepRide(before, 0, STEP_MS).air).toEqual({ vy: expect.closeTo(2.6 + 0.24 * 11.2, 1) });
  expect(stepRide({ ...before, x: ramp.x + 1.3 }, 0, STEP_MS).air).toBeNull();
});
it('lands after airSeconds(v) within one step, at y 0, not crashed', ...);
it('does not hit a rock it flies over, and hits it when the same line is ridden on the ground', ...);
it('crashes when it drifts past the course edge in the air', ...);
it('one 50 ms step and three 1/60 s steps across the lip give the same ride', ...);
it('decays lateral speed at 20 m/s² in the air whatever the steer', ...);
it('rides up the kicker surface: y is 0.9 * k² at fraction k of its length', ...);
```

`snowFlow.test.ts`: `hidden while airborne pauses and resume keeps height and vertical speed`.
`snowBot.test.ts`: the two existing band tests must pass unchanged.

- [ ] **Step 2:** `pnpm vitest run src/__tests__/snowRamps.test.ts src/__tests__/snowAir.test.ts` → FAIL (modules missing).
- [ ] **Step 3: Implement the core.** `ramps.ts` and `air.ts` with the §3 constants in `tuning.ts`. `buildChunk` filters its obstacles with `clearsObstacle` for the ramps of chunks `index − 3 … index + 1`. `substep` delegates to `airStep` while `ride.air !== null`, otherwise runs the ground step, sets `y` from `rampHeightAt`, and calls `takeoff` when `ride.z < ramp.z ≤ z` and `|x − ramp.x| ≤ RAMP_WIDTH / 2`. In Task 1 `airStep` ignores `steer` and every touchdown is clean.
- [ ] **Step 4:** Core tests PASS. If a bot band fails, tune `CORRIDOR_HALF` then `PAD_SECONDS` (§5) and record the new numbers in the PR.
- [ ] **Step 5: Failing view tests.** `snowSlopeLayout.test.ts`: `chaseCamera` of a ride at `y = 2` sits 1.0 m higher and aims 1.5 m higher than at `y = 0`, and is the same just before and just after the lip. `harnessSnowRides.test.ts`: `kickerRide(SNOW_SEEDS.jumps, AIR_SHOT_MS).air` is not null and `kickerRide(SNOW_SEEDS.jumps, RAMP_SHOT_MS)` has a kicker 10–20 m ahead.
- [ ] **Step 6: Implement the view.** `src/snow3d/ramps.ts`: one `InstancedMesh` (capacity 8) of an extruded quadratic wedge with the lip band in vertex colours. `slopeView.render` places `visibleRamps`, sets `rider.group.position.y = ride.y`, pitches the rider with the kicker slope, and keeps the blob shadow on the snow while airborne (shadow y offset `−ride.y / RIDER_SCALE`, shrinking with height). `SlopeShotScene` draws one given `Ride` with the production `createSlopeView` and HUD builders.
- [ ] **Step 7:** `pnpm test && pnpm lint && pnpm knip && pnpm check:size && pnpm run build && pnpm check:chunks` → all green. `pnpm shots` writes `snow-ramp.png` and `snow-air.png`; existing `snow-*` shots differ only where trees were cleared (list them in the PR).
- [ ] **Step 8:** Commit `feat(snow): kickers in the seeded course and straight jumps`. Open the PR with as-is/to-be shots of `snow-run` at the same seed, `snow-ramp`, `snow-air`, the bot table and the `?debug=true` draw numbers.

### Task 2: Spins, landing check, bonus score and HUD

**Files:**
- Create: `src/core/snow/tricks.ts`
- Modify: `src/core/snow/air.ts`, `ride.ts`, `bot.ts`, `flow.ts` (score), `screens.ts`, `src/ui/snowHud.ts`, `src/scenes/SnowScene.ts`, `src/snow3d/slopeView.ts` (yaw), `tools/harness/*` scenarios
- Test: `src/__tests__/snowTricks.test.ts`, `snowAir.test.ts`, `snowRide.test.ts`, `snowBot.test.ts`, `snowFlow.test.ts`, `snowScreens.test.ts`, `snowHud.test.ts`, `snowSheetLayout.test.ts`

**Interfaces:**
- Consumes: `Ride`, `Air`, `airStep`, `takeoff` from Task 1.
- Produces: `Air` becomes `{ vy: number; spin: number; armed: boolean; launched: boolean }` (`spin` in radians, negative for a right spin; `launched` is false for a fall off a kicker's side, which never spins). `Ride` gains `bonus: number`, `missed: number | null` (the spin of a landing that failed) and `landed: Landing | null` with `interface Landing { turns: number; bonus: number; t: number }`.
- `stepSpin(air: Air, steer: Steer, dt: number): Air`, `halfTurns(spin: number): number`, `landsClean(spin: number): boolean`, `trickBonus(turns: number): number`
- `distanceOf(ride: Ride): number`; `scoreOf(ride)` returns `distanceOf(ride) + ride.bonus`
- `type TrickTone = 'turning' | 'safe' | 'landed'`, `trickReadout(ride: Ride): { text: string; tone: TrickTone } | null`
- `addTrickHud(scene: Phaser.Scene): Phaser.GameObjects.Text`, `trickHudPainter(text): (readout: TrickReadout | null) => void`, which restyles the text only when the readout's text or tone changes (Phaser's `setColor` redraws and re-uploads the texture on every call)
- `BotRun` gains `distance: number`
- Harness scenarios `snow-spin`, `snow-spin-safe`, `snow-landed`, `snow-result-tricks`

- [ ] **Step 1: Failing tests.**

```ts
it('spins 612°/s toward the held side once armed', () => {
  const air = stepSpin({ vy: 0, spin: 0, armed: true }, 1, 0.5);
  expect(air.spin).toBeCloseTo(-Math.PI * 1.5);
});
it('a hold carried over the lip does not spin', ...);          // takeoff with steer 1 → armed false; steer 1 for 0.3 s → spin 0
it('arms on the first released step, then spins', ...);
it('both sides held counts as released', ...);                  // steer 0 from steerFrom
it('released, turns to the nearest half-turn and stops there', ...); // 250° → 180°, 280° → 360°
it('lands clean at 150°, 210° and 351°, and crashes at 149° and 211°', ...);
it('pays +0, +10, +20, +40, +80 for 0 to 4 half-turns and +80 beyond', ...);
it('adds the bonus to the score and leaves the distance alone', () => {
  expect(scoreOf({ ...ride, z: 414.9, bonus: 20 })).toBe(434);
  expect(distanceOf({ ...ride, z: 414.9, bonus: 20 })).toBe(414);
});
it('a bad landing sets crashed, adds no bonus and keeps the earlier bonus', ...);
it('landing with the side still held carves on the next step', ...);
it('reads "360" turning at 300°, "360" safe at 345°, nothing below 30°, "180" turning from 30° to 90°, and "360 +20 m" landed for 1.4 s', ...);
it('remembers the angle of a landing caught mid-rotation and names the cause on the result sheet', ...);
it('styles the readout text once while the same readout stays up', ...);
it('the bot never lands mid-rotation over seeds 1-50', ...);    // count bad landings === 0
it('keeps both bot bands, measured on distance', ...);
it('shows the spin hint on the title and the breakdown on the result only when bonus > 0', ...);
it('fits four title lines and three result lines inside the sheet', ...);
```

- [ ] **Step 2:** Run them → FAIL.
- [ ] **Step 3: Implement.** `airStep` calls `stepSpin`; touchdown uses `landsClean` and `trickBonus`, sets `landed`, and resets the rider's yaw (no switch stance). `bot.ts` gets no longer look-ahead. The bot does press in the air on a few seeds when a choice looks better after touchdown (instant bot, seeds 1–150: 37 pressed steps, the board turned 9° on 6 seeds, against a 30° window), and over those seeds it lands no jump mid-rotation and earns no bonus; the seeds 1–50 test counts bad landings and stays at 0. `flow.finish` uses `scoreOf`. Copy: `spinHint: 'ジャンプ中は おして スピン'`, `distance: 'きょり'`, `tricks: 'トリック'`; `SNOW_GLYPHS` gains `＋+`. HUD: readout at y 140 (34 px under the debug line), `TYPE.title` in `#f5c242` for `safe` and `landed`, `TYPE.label` in opaque white for `turning` (0.55 alpha was tried and was too faint on the sky) (size and colour both change, so the state is not colour-only). `slopeView` adds `ride.air.spin` to the pose yaw directly, not through `approachPose`.
- [ ] **Step 4:** All checks green as in Task 1 Step 7. `unslop-ui` audit on `snow-title`, `snow-spin`, `snow-spin-safe`, `snow-landed`, `snow-result-tricks`: contrast of the readout on sky ≥ 4.5:1 through its stroke, ≤ 4 font sizes, no layout shift when the readout appears.
- [ ] **Step 5:** Commit `feat(snow): spin tricks, landing check and bonus metres`. PR with before/after shots of the title and result sheets and the new HUD states, plus the bot table.

### Task 3: Air poses, landing effects and sound

**Files:**
- Modify: `src/core/snow/riderPose.ts`, `spray.ts`, `ambient.ts`, `src/snow3d/slopeLayout.ts`, `src/audio/snowSfx.ts`, `snowAudio.ts`, `src/scenes/SnowScene.ts`, `tools/harness/riderShots.ts`, `scenarioNames.ts`
- Test: `src/__tests__/snowRiderPose.test.ts`, `snowSpray.test.ts`, `snowAmbient.test.ts`, `snowAudio.test.ts`, `snowSlopeLayout.test.ts`

**Interfaces:**
- Consumes: `Ride.air`, `Ride.landed` (Tasks 1–2).
- Produces: `POSES.air`, `POSES.spin`; `landingDip(sinceLandedMs: number | null, still: boolean): Vec3`; `JUMP`, `LAND`, `TRICK: ToneSpec[][]` (index = half-turns 1–4); `rideCues(before: Ride, after: Ride): ToneSpec[][]`; `SnowAudio.rode(before: Ride, after: Ride): void`
- Harness scenarios `snow-rider-air`, `snow-rider-spin`, `snow-rider-landing-burst`

- [ ] **Step 1: Failing tests.** `riderPose` in the air with `|spin| < 0.3 rad` is `POSES.air` (pelvis 0.60, arms out) and above it `POSES.spin` (pelvis 0.56, arms in); on the ground it is unchanged. `stepSpray` emits 20 chips on the step `landed.t` changes and none with `still`. `landingDip` is 0 with `still`, 0 after 180 ms, and at most 0.12 m. `rideCues` returns `[JUMP]` on takeoff, `[LAND]` on a plain landing, `[LAND, TRICK[turns − 1]]` on a trick, and nothing on a bad landing (the phase change already plays `CRASH`). Every new `ToneSpec` gain ≤ 0.22 (the existing ceiling).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** Pose values start from the prototype (`air`: spine `[0, 0, −0.3]`, shoulders `[±1.5, 0, 0.5]`; `spin`: chest `[0, 0.75, −0.1]`, elbows `[0, 0, 1.3]`). Reduced motion keeps the spin and the height and drops the burst, the dip and the hair spring, as today.
- [ ] **Step 3b: Pitch at touchdown (PR #174 review, finding 4).** `riderPitch` is added after pose smoothing, so the rider goes from 0.346 rad nose-down to level in one frame on landing. Add a failing test that the pitch change between the last airborne frame and the first grounded frame is under 0.1 rad, then ease it inside the landing dip.
- [ ] **Step 3c: Ground cue on high jumps (note from the quality stage 1 worker, 2026-12-29).** With the chase camera from Task 1 the point under the rider leaves the screen from about 3.3 m up, and the highest jump peaks at about 3.4 m (top speed: 0.9 m lip + 8.36² ÷ (2 × 14)). Add a failing test that the point under the rider projects inside the frame at every height up to the peak, then pull the camera back or tilt it down with height. Agree the camera change with the stage 1 worker first, because the shadow camera follows the same view.
- [ ] **Step 4:** All checks green. `unslop-ui` on the three close-ups against the plan page images.
- [ ] **Step 5:** Commit `feat(snow): air and spin poses, landing burst and jump sounds`. PR with the close-ups.

### After Task 3: device check (user, no PR)

Task 3 starts only after quality stage 1's smoother-rider PR is on `main`, and is rebased onto it.


On an iPhone in Safari at `/?debug=true`: three runs with at least one 360. Report the fps readout during a jump, whether a one-thumb 360 is comfortable, and whether the 30° landing window feels fair. Tuning follow-ups go in one small PR.

## 9. Risks and what is not verified

| Risk | Mitigation |
|---|---|
| Spinning with the steering thumb feels like losing control | Carried holds do not spin (Review Focus 1); lateral drift is capped at 1.2 m; the pad is clear for 0.6 s |
| The landing window is too strict or too loose | One constant (`LAND_TOLERANCE`); device check asks about it |
| Kickers make the run easier | Bot bands are asserted in Tasks 1 and 2; two constants to pull back (§5) |
| The pale kicker is hard to see on snow | Coral lip; check `snow-ramp` at pixel ratio 1 in Task 1 |
| Readout contrast on the sky | Checked in Task 2 Step 4; fall back to white fill with the existing stroke |

**Out of scope:** grabs, flips, combos or multipliers, jumps without a kicker, switch stance, ranking and server rules (Phase 3), tilt control, music.

**Not verified:** iPhone frame time during a jump; how the spin feels under a real thumb (only scripted input was run); whether +10/+20/+40/+80 is the right size against real player distances (the bot does not trick); the title sheet with a fourth line (not prototyped); pose quality in motion (stills only).
