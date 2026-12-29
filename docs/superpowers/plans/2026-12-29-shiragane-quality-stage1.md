# 白銀 3D quality, stage 1: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a richer run view that holds 60 fps on iPhone:
- tiered snowy trees and snow-topped rocks
- textured snow with banks and board tracks
- a gradient sky with mountains
- real shadows
- a smoother rider

**Architecture:** everything stays code-only in `src/snow3d`.
- Props stay instanced, one draw call per mesh kind.
- Shadows come from one directional sun that follows the rider, tied to the existing adaptive pixel-ratio tiers.
- Every visual change is behind `?debug=true`: `createSlopeView` takes the query string, and `buildSlopeWorld(search)` picks the look through `lookFor(search)`. The last task turns the look on for everyone.

**Tech stack:** Three.js r188, Phaser 4.3, Vite, TypeScript, Vitest. No new dependencies, models or texture files.

**Spec:**
- t16's brief of 2026-12-29 (stage 1 scope).
- t5n's tricks constraints, relayed by t16 on 2026-12-29. Tricks #174 merged as 8142f68.
- The user's decisions relayed by t16 on 2026-12-29.
- Fable reviews of the plan and of #175, folded in below.

## User decisions (2026-12-29, relayed by t16)

| Decision | What it changes |
|---|---|
| Lean to the richer-looking option, not the cheaper one, as long as the iPhone gate can be met; slow phones get the quality tiers | Applies to stage 1 and every later visual change |
| MeshStandardMaterial where it helps the look, Lambert on the lowest tier | Task 4 |
| Banks: stronger now, with a steeper face and a shaded face, so they frame the course from the chase camera | Task 2: 0.8 m over 0.6 m, face shaded #aec4e0 by slope |
| Board track: keep it long; trim only points no camera ever draws | Task 2: 17 points (5.6 m), 2 m past the farthest point any camera draws (3.45 m) |
| Blob shadow stays visible in the air on every tier | Task 4 |
| Build shadows (task 4) next; the user checks on an iPhone right after it | Order: 2, 4, iPhone check, 3, 5, 6 |

## Decisions

| Decision | Why | Given up |
|---|---|---|
| MeshStandardMaterial on the snow ground, rocks and rider at pixel ratio 2 and 1.5; Lambert at ratio 1. **Decided by the user on 2026-12-29**, superseding my recommendation to stay on Lambert | Without an environment map, Standard measured +0.3 to 0.5 ms per frame with no visible gain: the frame differed from Lambert by a mean of 0.34/255 (plan review). So task 4 adds a small environment map built once from the sky colours (PMREM, no image file). Trees, tracks and sky stay Lambert/Basic | Fragment cost on the two higher tiers, measured in PR 4. Triangles don't change |
| Near trees (≤ 35 m ahead): 3 tiers plus a snow cap on the top tier, 38 tris, cast shadows. Far trees: 20 tris, the same top cap and apex, no shadows | The lower tiers' caps sat inside the tier above (#175 review), so they were dropped. A matching far cap keeps the 35 m swap quiet: pixels changing by more than 48/255 at a one-pair swap fell from 2,792 to 340 | Snow on the lower tiers. Rim bands would cost about +1.6k at the 8,000 m peak, shadow pass included, out of the kicker headroom |
| Rocks: displaced dodecahedron, 36 tris. Snow only on the top face (normal y > 0.8), colour #d5e1ee | Ground-white snow on every upward face erased the top half of a rock (#175 review); rocks end the run, so their outline matters most | A fuller snow cover |
| Shadows tied to pixel-ratio tiers: 2 → 1024², 1.5 → 512², 1 → off | The tiers already drop when frames are slow | Shadows on slow devices |
| The #174 blob shadow stays visible while airborne on every tier | From 3 m up the cast shadow leaves the phone screen (plan review), so the blob is the landing marker and the cast shadow is decoration | A double cue (blob and cast shadow) in the air on shadow tiers |
| Ground texture is a `DataTexture` from a pure pixel function, with linear magnification and mipmaps | Testable without a canvas; `DataTexture` defaults to nearest filtering, so the filters are set and tested | Canvas drawing helpers |

## Budget (measured 2026-12-29, 393×852 phone viewport, pixel ratio 2)

Sources and method:
- Calls and triangles: `renderer.info.render` via the `?debug=true` readout and the prototype harness.
- Render time: median of 60 GPU-synced renders in headless Chrome on a Mac.
- Headless rAF holds 60 fps even at 6× CPU throttle, so it can't gate. The iPhone with `?debug=true` is the gate.
- The plan review counted 8 calls today where I count 9, because my captures include the spray.

| Item | Draw calls | Triangles | Shadow pass | Notes |
|---|---|---|---|---|
| Today | 9 | 8.5k at 860 m, 10.2k at 8,000 m | none | 1.5 ms |
| T1 trees | 2 (same) | near 47 × 38 + far 88 × 20 = 3.5k at 860 m (today 5.1k) | near trees +1 call | |
| T1 rocks | 1 (same) | 9 × 36 = 0.3k at 860 m, ~1.0k at 8,000 m | +1 call | |
| T2 ground, banks | 1 (same) | 34 (today 2) | receives only | one vertex column per bank breakpoint |
| T2 board tracks | +1 | ≤ 32 | none | measured: +1 call |
| T3 sky, mountains | +1 | 400 | none | |
| T4 shadows | — | — | 1024² / 512² / off | +0.4 ms at ratio 2 in the prototype |
| T4 Standard on ground, rocks, rider | 0 | 0 | — | measured in PR 4 |
| T5 rider | 0 | body 2,572 → 2,744 (body + face + board ≤ 3,200, existing test) | body + board +2 calls | |
| **Stage 1, ratio 2** | **15** | **about 13.4k at 860 m, about 15.5k peak at 8,000 m** | included | to re-measure in PR 4 |
| Stage 1, ratio 1 | 12 | about 8.0k at 860 m | none | |

The totals come from the measured prototype (14.2k / 17.3k with 52-triangle near trees), less 14 triangles per near tree in both passes, 46 for the ground and 146 for the shorter track; PR 4 measures them.

**Headroom for kickers (t5n):** the budget is 20k triangles. Kickers add +2 calls and +0.2k, and the same again if they cast shadows: 19 calls, about 15.9k at the peak, which leaves **about 4.1k triangles** and 1 call under 20. Under the richer-look rule, that headroom is for looks that pass the iPhone gate, not a saving to keep.

## Tier fallbacks

| Pixel ratio | Shadows | Materials | Ground cue in the air |
|---|---|---|---|
| 2 (start on 3× phones) | 1024², box aligned to the course, 22 m × 45 m | Standard + environment map | blob shadow under the rider (#174 `dropShadow`) |
| 1.5 (first drop) | 512², same box | Standard + environment map | blob shadow |
| 1 (second drop) | off | Lambert | blob shadow |

On the ground the blob shows only at ratio 1; with shadows on, the cast shadow takes its place.

Switching shadows or materials changes shader programs, so the switch waits for `renderer.compileAsync(scene, camera)`. If a 2 → 1.5 trial fails, the next step tries shadows off at the original ratio before settling, because the shadow pass can be the cost that 1.5 doesn't remove (plan review finding 7).

## Global constraints

- iPhone 60 fps is the hard limit. Measure before and after each PR with the `?debug=true` readout and the headless run.
- No external models, texture files, new tools or dependencies.
- One PR per task, red/green TDD, unslop-code and unslop-ui.
- Checks: `pnpm lint`, `pnpm build` (runs `tsc --noEmit`), `pnpm test`, `check:size`, `check:chunks`.
- PR body: as-is/to-be screenshots, measured calls, triangles and fps. Do not merge; each PR gets a Fable pre-merge visual review.
- No code comments, no lint or type suppression. Commit with `git -c user.email=19848415+hokita@users.noreply.github.com`.
- Each PR rebases on the latest origin/main.

## Review focus

1. A tier change recompiles shaders; the compile must not land in the quality trial window (T4 test).
2. A rider up to 5 m in the air keeps an on-screen ground cue on every tier (T4 test).
3. Board tracks stop while the board is off the snow and restart on landing, without joining takeoff to landing (T2 test).
4. The no-flag look stays main's, and only `?debug=true` selects stage 1 (`snowCurrentLook.test.ts`, deleted in T6).
5. WebGL context loss rebuilds the ground texture, environment map and shadow map (manual check through the existing `onLost` path, listed in each PR).

---

### Task 1: tiered snowy trees and snow-topped rocks (#175)

**Files:** create `src/snow3d/propGeometry.ts`, `src/snow3d/look.ts`; modify `src/snow3d/slopeProps.ts`, `src/snow3d/slopeView.ts`, `src/scenes/SnowScene.ts`. Tests: `snowPropGeometry.test.ts`, `snowSlopeProps.test.ts`, `snowLook.test.ts`, `snowCurrentLook.test.ts`.

**Interfaces:**
- `nearTree()`, `farTree()`, `snowyRock()`, `plainTree()`, `plainRock()`: vertex-coloured `BufferGeometry`.
- `NEAR_TREE_TIERS`, `NEAR_TREES_M = 35`.
- `createForest(look)` returns `Forest { nearTrees, farTrees, rocks, nearMeters, rockSeat }`.
- `placeForest(forest, obstacles, riderZ)`.
- `lookFor(search): 'current' | 'stage1'`.
- `buildSlopeWorld(search)`; `createSlopeView(host, canvas, hooks, pixelRatio, search)`.

- [x] Tests:
  - near tree ≤ 38 triangles, no snow inside any tier, cap on the top tier
  - far tree ≤ 20, with the near tree's cap and apex
  - rock ≤ 36, deterministic and lumpy, snow exactly on faces with normal y > 0.8, in a blue-grey that isn't white
  - the near/far split at 35 m
  - the current look pinned to main's literal shapes, colours and rock seat
  - only `?debug=true` builds the stage 1 forest

### Task 2: snow texture, banks, board tracks (#177)

**Files:** create `src/snow3d/snowGround.ts`, `src/snow3d/boardTrack.ts`; modify `slopeView.ts`, `slopeProps.ts`, `tools/harness/RiderScene.ts`. Tests: `snowGround.test.ts`, `snowBoardTrack.test.ts`, `snowSlopeProps.test.ts`.

**Interfaces:**
- `bankHeight(x)`, `snowPixels()`, `SNOW_TEXTURE_SIZE = 256`, `groundOffset(z)`.
- `createSnowGround(look)` returns `{ mesh, follow(z), dispose() }`.
- `trackStart()`, `trackStep(track, { x, z, grounded })`, `trackStrip(track)` returns `{ positions, quads }`.
- `boardOnSnow(ride)`: not crashed, not airborne, at snow height.
- `createBoardTrack()`; `followRide(world, ride)` in `slopeView.ts` feeds the ground and track each frame.

- [x] Tests:
  - bank flat inside the course, 0.8 m peak reached within 0.6 m, never negative
  - the mesh meets every wall tree's trunk base (raycast) and draws the full peak
  - the bank face is shaded snow-blue; course and bank top stay white
  - the no-flag ground is main's flat untextured plane
  - a fixed point on the slope keeps its texture coordinate while the rider moves
  - texture deterministic, mostly white and seamless across and along; linear magnification and mipmaps
  - the same scroll at 0.5 m and 8,000.5 m
  - a track point every 0.35 m; the track reaches 1.5 to 3 m past the farthest point any camera draws
  - a 26 cm, 55 % opaque groove at snow height, fading in over the newest three points
  - uploaded only when a point is added
  - nothing laid while off the snow; a new piece on landing, with an empty joining quad
  - restarts with a new run
  - one-pass mesh, hidden while empty
  - nothing laid while climbing a kicker, airborne or crashed (`boardOnSnow`, `followRide`)

### Task 3: gradient sky and distant mountains

**Files:** create `src/snow3d/skyline.ts`; modify `slopeProps.ts`, `slopeView.ts`, `stage.ts` (exports `FAR_MARGIN`). Test: `snowSkyline.test.ts`.

**Interfaces:** `createSkyline(): Mesh`, `ridgeHeights(peaks, low, high, seed)`, `HORIZON`, `createSlopeScene(look)`.

- [ ] Tests:
  - ridge heights deterministic, valleys ≤ low < peaks ≤ high
  - fog off, no depth write, drawn first
  - every vertex within the far plane as seen from the chase camera (sky radius 114)
  - background and fog use the horizon colour in stage 1 and today's sky colour otherwise
  - ridge colours blend halfway toward the horizon, with bases at the horizon colour, so no ridge is darker than the fog colour by more than a set amount; far trees then read in front of the mountains (plan review finding 3)

### Task 4: shadows, Standard materials and tier fallbacks

**Files:** create `src/snow3d/shadows.ts`, `src/snow3d/materials.ts`; modify `stage.ts`, `slopeView.ts`, `quality.ts`, `slopeProps.ts`. Tests: `snowShadows.test.ts`, `snowMaterials.test.ts`, `snowQuality.test.ts`.

**Interfaces:**
- `shadowTier(ratio)` returns `{ enabled; mapSize: 512 | 1024; standard }`.
- `placeSun(sun, ride)`.
- `useStandard(meshes, enabled)` swaps between two materials built once per mesh.
- Casters: near trees, rocks within the box, rider body, board.

- [ ] Tests:
  - `shadowTier`: 2 → 1024 + Standard, 1.5 → 512 + Standard, 1 → off + Lambert
  - `useStandard` reuses the same two materials
  - the shadow camera's `up` follows the course and its box measures 22 m across by 45 m along, covering every caster from the rider to 35 m ahead across the course and walls (plan review finding 2)
  - while `ride.air` is set, the blob is visible on every tier, and its projected position through the chase camera is on screen at 1, 3 and 5 m (plan review finding 1)
  - the tier switch waits for `compileAsync`; `stepQuality` ignores the first frame after a change
  - a failed 2 → 1.5 trial tries shadows off at ratio 2 before settling
- [ ] Light: hemisphere sky tinted blue (0xcfe2ff) and a warm sun (0xfff3e0), raised so lit snow stays white; shadows then read as snow shade rather than grey (plan review finding 6).
- [ ] Add held harness scenarios for the run at 860 m, 2 m in the air, ratio 1, title and result, so each PR produces the same frames (plan review).
- [ ] PR: the same held frame at each tier with the ground colour measured, fps per tier, and the render-time cost of Standard against Lambert. The user's iPhone check happens right after this PR, before task 3.

**Note for t5n:** a point straight under the rider is below the screen from about 3.3 m up with #174's chase camera, so the camera needs more look-down in the air whatever the sun does.

### Task 5: smoother rider

**Files:** modify `src/snow3d/rider/parts.ts`, `rider/buildRider.ts`. Test: `snowRiderParts.test.ts`.

- [ ] Test: the body geometry is welded (fewer vertices than 3 × triangles) and smooth-shaded; the existing ≤ 3,200 test stays.
- [ ] Lathe 10 → 12 segments, capsules 6 → 7 radial, `mergeVertices` before `computeVertexNormals`.

### Task 6: turn the stage 1 look on for everyone

Only after the user's iPhone check with `?debug=true` passes.

- [ ] Test: `buildSlopeWorld('')` builds the stage 1 forest.
- [ ] Delete `look.ts`, the `current` shapes, `plainTree`, `plainRock` and `snowCurrentLook.test.ts`.
