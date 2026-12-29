# 白銀 3D quality, stage 1: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a richer run view that holds 60 fps on iPhone:
- tiered snowy trees and snow-topped rocks
- textured snow with banks and board tracks
- a gradient sky with mountains
- real shadows
- a new rider (on hold, being re-planned)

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
| MeshStandardMaterial where it helps the look, Lambert on the lowest tier | Task 4; superseded by decision 39 below |
| Banks: stronger now, with a steeper face and a shaded face, so they frame the course from the chase camera | Task 2: 0.8 m over 0.6 m, face shaded #aec4e0 by slope |
| Board track: keep it long; trim only points no camera ever draws | Task 2: 17 points (5.6 m), 2 m past the farthest point any camera draws (3.45 m) |
| Blob shadow stays visible in the air on every tier | Task 4 |
| Build shadows (task 4) next; the user checks on an iPhone right after it | Order: 2, 4, iPhone check, then the revised plan |
| (39) Lambert on every tier until textured models arrive | Standard twins and the sky environment map removed after #183 |
| (40) iPhone check of #183 with `?debug=true` **passed**: at 89 m, 60 fps, 33 ms max frame, ratio 2, 15 calls, 10.3k triangles, shadows visible | Stage 1 shadows hold the gate on the top tier; the measured 14.9k worst frame was not on screen in this check |
| Model review Q1: snow on each tier edge of the near trees (+14 tris per near tree) | Its own small PR after task 4; on hold with the other visual tasks until the plan is revised |
| Model review Q2: keep the rocks as built | Task 1 stands |
| Model review Q4/36: the 5.6 m board track is OK | Task 2 stands |
| Rider option B (code-made skinned rider) judged too low quality | Task 5 is on hold; the rider is being re-planned |
| New target for the whole scene: PS2-era quality (textured, smooth-shaded, not low-poly primitives) within iPhone 60 fps | Finish task 4; start no other visual task. A separate re-plan (aoharu-rider-plan) covers the rider and the scene, and this plan will be revised from it |

## Decisions

| Decision | Why | Given up |
|---|---|---|
| Lambert on every tier. **Decided by the user on 2026-12-29 (39)**, replacing their earlier Standard decision | #183 built Standard twins with a sky environment map; on these flat-shaded, vertex-coloured meshes it barely differed from Lambert (0.4 % of pixels by more than 24 levels) and cost about 1.1 ms GPU at ratio 2 on a Mac. Lower roughness washed colours out and let sky reflection fill the shadows on snow; a stronger environment turned shadows cyan. The Standard code was removed, not switched off | Standard's sky-tinted shade; it can return with textured, smooth models |
| Near trees (≤ 35 m ahead): 3 tiers plus a snow cap on the top tier, 38 tris, cast shadows. Far trees: 20 tris, the same top cap and apex, no shadows | The lower tiers' caps sat inside the tier above (#175 review), so they were dropped. A matching far cap keeps the 35 m swap quiet: pixels changing by more than 48/255 at a one-pair swap fell from 2,792 to 340 | Snow on the lower tiers. Rim bands would cost about +1.6k at the 8,000 m peak, shadow pass included, out of the kicker headroom |
| Rocks: displaced dodecahedron, 36 tris. Snow only on the top face (normal y > 0.8), colour #d5e1ee | Ground-white snow on every upward face erased the top half of a rock (#175 review); rocks end the run, so their outline matters most | A fuller snow cover |
| Shadow maps by pixel ratio: 2 → 1024², 1.5 and 1 → 512². Shadows come off only in the quality trial's shadows-off step: after a failed 2 → 1.5 trial, or when frames stay slow at ratio 1 | The tiers already drop when frames are slow, and the shadow pass can be the cost a lower ratio doesn't remove. Tying "off" to ratio 1 left 1× screens without shadows they could afford (#183 review) | Shadows on slow devices |
| Shadow box edges snap to whole texels in light space, and the box keeps one size (always tall enough for a rider 5 m up) | A box sliding with the rider rasterised casters at a new sub-texel offset each frame, so shadow edges crawled: 15k–19k pixels changed for a 1–40 cm shift at 1024² (#183 review). Snapped, the same shifts change about 200 | The box is about 0.1 m bigger to leave room for the snap |
| Soft edges: `shadow.radius` 2 at 1024² and 1 at 512² (the same width in metres), `normalBias` 0.03 | Steps about 8 px wide at 1024², dashes under the kicker lip (#183 review). Radius is a uniform in r188's PCF, so no shader changes; radius 3 showed grain from the five-sample disk | Slight screen-fixed grain at the edge |
| Tier switches never compile: every material variant compiles while the slope loads, and shadows go off by zeroing `shadow.intensity` and skipping the shadow pass (`shadowMap.autoUpdate = false`) | `compileAsync` mid-ride would still stall the frame that first uses a program; none of the switches here change a shader | The shadow-receiving shader code still runs at intensity 0 on the shadows-off step |
| Stage 1 light: sun 2.8, sky light 0.6 | Tuned with an environment map at 0.6 (#183); main's sky light 2.2 burnt the snow out. On Lambert the same levels measured lit snow 244,255,255 on the ratio 1 tier in #183 | Brighter fill in the shade |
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
| T5 rider | on hold | being re-planned | | |
| **Stage 1, ratio 2 (PR 4, measured)** | **13** | **11.8k at 860 m** (scene 6.9k + shadow pass 4.9k), **14.9k worst case** | included | 1.94 ms on Lambert (3.05 ms on the Standard it no longer uses) |
| Stage 1, ratio 1.5 (PR 4, measured) | 13 | 11.8k | 512² | 1.38 ms on Lambert |
| **iPhone, ratio 2 (user, 2026-12-29)** | **15** | **10.3k at 89 m** | 1024² | **60 fps, 33 ms max frame** |
| Stage 1, ratio 2, shadows off (PR 4, measured) | 9 | 6.9k | none | 2.51 ms |
| Stage 1, ratio 1 (PR 4, measured) | 13 | 11.8k | 512² | 1.15 ms |
| Stage 1, ratio 1, shadows off (PR 4, measured) | 9 | 6.9k | none | 0.91 ms |

PR 4 numbers: held `snow-held-run` frame, render time is the middle of three 200-frame runs, each frame synced with a 1-pixel readback, in Chrome on a Mac. Main measures 8 calls, 8.4k triangles and 1.47 ms on the same frame. The times rank the tiers; they are not iPhone times.

**Headroom for the PS2-level re-plan:**
- **Triangles:** the worst frame is 14.9k on the ratio 2 tier, so the headroom is about **5.1k**. Scanned: 60 seeds, every 25 m to 12,000 m, counting near trees, rocks and kickers twice because they cast. The worst was seed 56 at 11,425 m, and the median seed's worst is 14.5k. The scan matches the browser exactly at 4,000, 8,000 and 8,400 m.
- **Rider:** today 3,000 tris (body 2,572, face 280, board 132, blob 16). Body plus board (2,704) are drawn again in the shadow pass. A body of N triangles that casts with its full mesh adds 2 × (N − 2,572) to the worst frame: a 3k body gives 15.7k, a 6k body 21.7k, which is over budget. With a light mesh of about 2.6k for the shadow pass, a 6k body adds only N − 2,572, for 18.3k.
- **Textures:** they cost fragment time and memory, not triangles. Standard added about 1.1 ms over Lambert on this Mac at ratio 2 in #183, so texture-heavy materials need the iPhone check.

The PR 4 measurements include t5n's kickers, which cast and receive shadows.

## Tier fallbacks

| Pixel ratio | Shadows | Materials | Ground cue in the air |
|---|---|---|---|
| 2 (start on 3× phones) | 1024², box aligned to the course, fitted to the casters (19 m × 41 m at 860 m) | Lambert | blob shadow under the rider (#174 `dropShadow`) |
| 1.5 (first drop) | 512², same box | Lambert | blob shadow |
| 1 (second drop, or a 1× screen's start) | 512², same box | Lambert | blob shadow |
| Shadows-off step (last) | off | as the ratio | blob shadow |

On the ground the blob shows only after the shadows-off step; with shadows on, the cast shadow takes its place.

No tier switch compiles a shader: both material variants compile while the slope loads, and shadows go off through `shadow.intensity = 0` and `shadowMap.autoUpdate = false`. If a 2 → 1.5 trial fails, the next step tries shadows off at the original ratio before settling, because the shadow pass can be the cost that 1.5 doesn't remove (plan review finding 7). At ratio 1, sustained slow frames try shadows off directly, and shadows come back if that gains nothing.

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
5. WebGL context loss rebuilds the ground texture and shadow map (manual check through the existing `onLost` path, listed in each PR).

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

**Files:** create `src/snow3d/shadows.ts`, `materials.ts`, `environment.ts`, `slopeLighting.ts`; modify `stage.ts`, `slopeView.ts`, `slopeFrame.ts`, `quality.ts`, `slopeProps.ts`, `rider/buildRider.ts`, the harness. Tests: `snowShadows.test.ts`, `snowMaterials.test.ts`, `snowEnvironment.test.ts`, `snowQuality.test.ts`, `snowRiderShadow.test.ts`, `harnessHeldShots.test.ts`.

**Interfaces:**
- `renderTier(ratio, shadowsOff)` returns `{ ratio; shadowMap: 0 | 512 | 1024; standard }`.
- `createSun()`, `placeSun(sun, ride)`, `blobShown(ride, tier)`, `applyTier(rig, tier)`.
- `materialSwitch(meshes)` pairs each Lambert material with a Standard twin built once; `use(standard)`, `dispose()`.
- `skyDome()` is baked into the environment map by `stage.bakeEnvironment`.
- Casters: near trees (`shadowSide` DoubleSide), rocks, kickers, rider body and board. Receivers: ground and kickers.

- [x] Tests:
  - `renderTier`: 2 → 1024 + Standard, 1.5 → 512 + Standard, 1 → 512 + Lambert, shadows off → 0
  - a slow 1× screen turns shadows off, and gets them back and settles if that gains nothing
  - a slope point lands on the same sub-texel spot of the shadow map wherever the rider is, at 1024 and 512 px; the box is one size on the ground and in the air
  - edge blur 2 at 1024 px and the same width in metres at 512; a positive normal bias
  - wiring, through `slopeViewOn` and a fake stage: no lighting, shadow map, compile or sky light without the flag; shadow map on before compiling; one compile per material variant; sky light set and freed; every tier change applied; blob per `blobShown`; sun follows the ride; kickers cast and receive; a tier drop halves the map, and the box fits the new map on that frame. Each of the 9 wiring mutations in the #183 review, and 5 more, now fails a test
  - `materialSwitch` reuses the same two materials and refuses a mesh with no Lambert material
  - the shadow camera's `up` follows the course and its box covers every caster from 3 m behind the rider to 35 m ahead across the course and walls, a rider 5 m up included; area ≤ 24 m × 48 m (plan review finding 2)
  - while `ride.air` is set, the blob is visible on every tier, and it projects on screen through the chase camera at 1, 2 and 3 m (plan review finding 1)
  - `stepQuality` ignores the first frame after a change; a tier switch only swaps prebuilt materials and changes uniforms
  - a failed 2 → 1.5 trial tries shadows off at ratio 2 before settling
  - without the flag, main's lights and no casters
- [x] Light: hemisphere sky tinted blue (0xcfe2ff) and a warm sun (0xfff3e0), sun 2.8 / sky 0.6 / environment 0.6.
- [x] Held harness scenarios: `snow-held-run` (860 m), `snow-held-air` (2 m up), `snow-held-ratio1`, `snow-held-title`, plus the existing `snow-result-tricks`.
- [x] PR: the held frame at each tier with colours measured, calls, triangles and render time per tier, and Standard against Lambert. The user's iPhone check happens right after this PR.
- [x] iPhone check passed (decision 40). After it, Lambert on every tier (decision 39): `materials.ts`, `environment.ts`, `stage.bakeEnvironment` and `RenderTier.standard` removed; the scene compiles once at load.

**Note for t5n:** a point straight under the rider is below the screen from about 3.3 m up with #174's chase camera. The highest jump measured was 2.42 m (60 simulated runs, 113 jumps). The physics ceiling at top speed is about 3.4 m, so the blob can drop just off screen there.

### Task 5: rider (on hold)

**On hold, rider redesign being re-planned.** The user rejected rider option B and set a PS2-era target for the whole scene. No rider change gets built until a new rider plan is approved.

### Task 6: turn the stage 1 look on for everyone

Only after the user's iPhone check with `?debug=true` passes.

- [ ] Test: `buildSlopeWorld('')` builds the stage 1 forest.
- [ ] Delete `look.ts`, the `current` shapes, `plainTree`, `plainRock` and `snowCurrentLook.test.ts`.
