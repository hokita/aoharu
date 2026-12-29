# 白銀 3D quality, stage 1: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a richer run view (snowy tiered trees, displaced rocks, textured snow with banks and board tracks, a gradient sky with mountains, real shadows, a smoother rider) that holds 60 fps on iPhone.

**Architecture:** everything stays code-only in `src/snow3d`. Props stay instanced (one draw call per mesh kind). Shadows come from one directional sun that follows the rider and are tied to the existing adaptive pixel-ratio tiers. Every visual change is behind `isDebug()` (`?debug=true`) until the last task turns it on for everyone.

**Tech stack:** Three.js r188, Phaser 4.3, Vite, TypeScript, Vitest. No new dependencies, models or texture files.

**Spec:** t16's brief of 2026-12-29 (stage 1 scope) and t5n's tricks constraints (relayed by t16 on 2026-12-29). Plan page with as-is/to-be screenshots: see the artifact link in the report.

## Decisions

| Decision | Why | Given up |
|---|---|---|
| MeshStandardMaterial on the snow ground, rocks and rider at pixel ratio 2 and 1.5; Lambert at ratio 1. **Decided by the user on 2026-12-29**, superseding my recommendation to stay on Lambert | My prototype measured +0.3 to 0.5 ms per frame (+20 to 25 %) for Standard on the ground and board, with no visible gain because nothing in the scene was reflected. To make it pay off, task 4 adds a small environment map generated once from the scene's own sky colours (PMREM, no image file), so snow and rocks pick up soft sky light. Trees, tracks and the sky stay Lambert/Basic | Fragment cost on the two higher tiers; measured in task 4's PR against the 60 fps limit. Triangles don't change |
| Trees split into near (≤ 35 m ahead, 52 tris, cast shadows) and far (20 tris, no shadows) instanced meshes | The tiered tree costs 52 tris; the far 88 of ~135 trees are under 40 px tall and inside fog. The split cut trees from 7.0k to 4.2k tris and halved shadow-casting trees | A tiered silhouette in the far rows |
| Rocks: dodecahedron (36 tris), vertex-displaced, snow on up-facing faces | 80-tri rocks pushed the 8,000 m peak to 19.5k with shadows; at 36 tris the peak is 17.3k and the rocks still read as snowy rocks | Rounder rock outlines |
| Shadows tied to pixel-ratio tiers: 2 → 1024 map, 1.5 → 512, 1 → off, blob shadow back | The tiers already drop when frames are slow; a separate shadow tier would need its own trial logic | Shadows on slow devices |
| Ground texture as a `DataTexture` from a pure pixel function | Testable in Vitest without a canvas; restored on context loss like any texture | Canvas drawing helpers |

## Budget (measured 2026-12-29, 393×852 phone viewport, pixel ratio 2)

Sources: `renderer.info.render` via the `?debug=true` readout and the prototype harness; render time is the median of 60 GPU-synced renders (render + 1 px `readPixels`) in headless Chrome on a Mac. Headless rAF stays at 60 fps even at 6× CPU throttle, so it cannot gate; the iPhone with `?debug=true` is the gate.

| Item | Draw calls | Triangles | Shadow pass | Notes |
|---|---|---|---|---|
| As-is total | 9 | 8.5k at 860 m, 10.2k at 8,000 m | none | 1.5 ms |
| T1 trees | 2 (same as now) | near 47 × 52 + far 88 × 20 = 4.2k at 860 m (was 5.1k) | near trees +1 call, +2.4k | |
| T1 rocks | 1 (same) | 9 × 36 = 0.3k at 860 m, ~1.0k at 8,000 m | +1 call, same tris | |
| T2 ground, banks | 1 (same) | 80 (was 2) | receives only | 256 px DataTexture |
| T2 board tracks | +1 | ≤ 180 | none | |
| T3 sky, mountains | +1 | ~400 | none | fog off, depthWrite off |
| T4 sun shadows | — | — | 1024² (ratio 2), 512² (1.5), off (1) | +0.4 ms at ratio 2 |
| T4 Standard on ground, rocks, rider | 0 | 0 | — | prototype: +0.3 to 0.5 ms for ground + board; measured again in PR 4 with the env map |
| T5 rider | 0 | body 2,572 → 2,744 (body + face + board ≤ 3,200, existing test) | body + board +2 calls, +2.9k | blob shadow hidden while shadows are on |
| **To-be total, ratio 2** | **15** | **14.2k at 860 m, 17.3k peak (8,000 m)** | included | 1.9 to 2.1 ms |
| To-be total, ratio 1 | 12 | 8.6k at 860 m | none | ~1.7 ms |

**Headroom for kickers (t5n):** budget 20k triangles. Kickers add +2 calls and +0.2k triangles, and the same again if they cast shadows: 19 calls and 17.7k peak. That leaves **2.3k triangles** and 1 call under 20. Any stage 1 task that goes past its row above must cut elsewhere before merging.

## Tier fallbacks

| Pixel ratio | Shadows | Rider ground cue |
|---|---|---|
| 2 (start on 3× phones) | 1024² PCF, sun box ±16 m × ±30 m | real shadow |
| 1.5 (first drop) | 512² PCF | real shadow |
| 1 (second drop) | off (`castShadow` false on the sun); Lambert materials | blob shadow, lowered to the snow in the air by #174's `dropShadow` |

Switching shadows or materials changes shader programs, so the switch waits for `renderer.compileAsync(scene, camera)` to keep the compile out of the quality trial's window.

## Global constraints

- iPhone 60 fps is the hard limit; measure before/after per PR with the `?debug=true` readout and the headless run.
- No external models, texture files, new tools or dependencies.
- One PR per task, red/green TDD, unslop-code and unslop-ui, `pnpm lint`, `pnpm typecheck`, `pnpm test` green. PR body: as-is/to-be screenshots, measured calls/triangles/fps. Do not merge.
- No code comments, no lint or type suppression. Commit with `git -c user.email=19848415+hokita@users.noreply.github.com`.
- Rebase on #174 (touches `slopeView.ts`, `slopeLayout.ts`, `rider/buildRider.ts`) before opening each PR.

## Review focus

1. A tier change toggling shadows recompiles shaders; the hitch must not land in the quality trial window (T4 test).
2. A rider in the air up to 5 m must still cast a shadow inside the shadow box (T4 test).
3. Board tracks must stop while `ride.air` is set and restart on landing, without a ribbon joining takeoff to landing (T2 test).
4. Texture scroll at large z (8,000 m+) must not drift or shimmer: offset wraps by `z / tile % 1` (T2 test).
5. WebGL context loss must rebuild the ground DataTexture and shadow map (manual check through the existing `onLost` path, listed in each PR).

---

### Task 1: tiered snowy trees and displaced rocks

**Files:** modify `src/snow3d/slopeProps.ts`, `src/snow3d/slopeView.ts`; create `src/snow3d/propGeometry.ts`; test `src/__tests__/snowPropGeometry.test.ts`, `src/__tests__/snowForest.test.ts`.

**Interfaces:** produces `nearTree(): BufferGeometry`, `farTree(): BufferGeometry`, `snowyRock(): BufferGeometry` (vertex-coloured, non-indexed for rocks), `NEAR_TREES_M = 35`, `placeForest(forest, obstacles, riderZ: number)`; `Forest` gains `farTrees: InstancedMesh` (replaces `trunks`).

- [ ] Failing tests: `nearTree` has ≤ 52 triangles and a white top cap per tier; `farTree` ≤ 20; `snowyRock` ≤ 36, identical positions across two builds, and every face with mean normal y > 0.45 is snow-coloured; `placeForest` puts trees with `z < riderZ + 35` in `foliage` and the rest in `farTrees`.
- [ ] Implement with merged open cones (7 segments, tiers `[1.0, 1.2, 0.75], [0.78, 1.05, 1.45], [0.52, 0.95, 2.1]`, caps at 0.46 r / 0.42 h) and a hash-displaced dodecahedron (k = 0.86 + 0.24 · hash).
- [ ] Gate the new geometry behind the `look` option `createSlopeView(..., { look: isDebug(search) ? 'stage1' : 'current' })`.
- [ ] Run tests, lint, typecheck; capture as-is/to-be at z 860; PR.

### Task 2: snow texture, banks, board tracks

**Files:** create `src/snow3d/snowGround.ts`, `src/snow3d/boardTrack.ts`; modify `slopeView.ts`, `slopeProps.ts`; tests `snowGround.test.ts`, `snowBoardTrack.test.ts`.

**Interfaces:** `bankHeight(x: number): number`; `snowPixels(size: number): Uint8Array` (RGBA); `groundOffset(z: number): number`; `trackStep(track: TrackState, ride: Ride): TrackState`; `trackStrip(track): Float32Array`.

- [ ] Failing tests: `bankHeight` is 0 for |x| ≤ HALF_WIDTH + 0.15, peaks at 0.6 near HALF_WIDTH + 1.0, never negative; trees on the wall sit at `bankHeight(x)`; `snowPixels` is deterministic, tiles seamlessly (row 0 matches row size−1 within a blend tolerance), mean lightness ≥ 0.9; `groundOffset(8000.5)` equals `groundOffset(0.5)`; `trackStep` adds no point while `ride.air` is set and starts a new segment on landing (no strip quad spans the gap); the track keeps ≤ 90 points.
- [ ] Implement (256 px DataTexture, 8 m tiles, ground PlaneGeometry(60, 260, 40, 1)); tracks as one ribbon mesh with `drawRange`, MeshBasic, polygonOffset.
- [ ] Tests, lint, typecheck; screenshots; PR.

### Task 3: gradient sky and distant mountains

**Files:** create `src/snow3d/skyline.ts`; modify `slopeProps.ts`, `slopeView.ts`; test `snowSkyline.test.ts`.

**Interfaces:** `createSkyline(): Mesh`; `ridgeHeights(peaks: number, lo: number, hi: number, seed: number): number[]`.

- [ ] Failing tests: `ridgeHeights` is deterministic and within [lo, hi]; skyline material has `fog: false`, `depthWrite: false`, renderOrder −1; it stays inside the camera far plane (radius 122 < VIEW_AHEAD + 20); scene background and fog both use the horizon colour.
- [ ] Implement (curtain arc ±0.85π, 48 segments; ridges 30 and 46 peaks at radius 120 and 118).
- [ ] Tests, lint, typecheck; screenshots; PR.

### Task 4: real shadows, Standard materials and tier fallbacks

**Files:** create `src/snow3d/shadows.ts`; modify `stage.ts`, `slopeView.ts`, `quality.ts`; tests `snowShadows.test.ts`, `snowQuality.test.ts`.

**Interfaces:** `shadowTier(ratio: number): { enabled: boolean; mapSize: 512 | 1024; standard: boolean }`; `useStandard(meshes, enabled: boolean): void` swaps each listed mesh between its Lambert and Standard material (both built once, same map and vertex colours); `placeSun(sun: DirectionalLight, ride: Ride): void`; casters: near trees, rocks, rider body, board (not far trees, face, spray, tracks).

- [ ] Failing tests: `shadowTier(2)` → 1024 + Standard, `(1.5)` → 512 + Standard, `(1)` → off + Lambert; `useStandard` puts the ground, rocks and rider body/board on Standard and back, reusing the same two materials (no new material per switch); after `placeSun`, the sun's shadow camera frustum contains the rider's head at `ride.y` = 0 and 5 m (`y + 1.7 · RIDER_SCALE`) and that point's shadow on the snow; the blob shadow is visible exactly when shadows are off; a tier switch is applied only after `compileAsync` resolves (fake stage); `stepQuality` ignores the first window frame after a ratio change.
- [ ] Implement (sun offset (−10, 16, −6) from a target 14 m ahead, box ±16 × ±30, near 1, far 60, bias −0.0008, normalBias 0.06, shadowSide DoubleSide for open tree cones).
- [ ] Tests, lint, typecheck; screenshots at each tier; PR with fps per tier and the measured render-time cost of Standard vs Lambert at ratio 2.

### Task 5: smoother rider

**Files:** modify `src/snow3d/rider/parts.ts`, `rider/buildRider.ts`; test `snowRiderParts.test.ts`.

- [ ] Failing test: the body geometry is indexed with fewer vertices than 3 × triangles (welded), and the body material has `flatShading` false; existing ≤ 3,200 test stays.
- [ ] Implement: lathe 10 → 12 segments, capsules 6 → 7 radial, welded with `mergeVertices` before `computeVertexNormals`.
- [ ] Tests, lint, typecheck; close-up screenshots; PR.

### Task 6: turn the stage 1 look on for everyone

Only after the user's iPhone check with `?debug=true` passes.

- [ ] Failing test: `createSlopeView` without `?debug=true` builds the stage 1 meshes.
- [ ] Delete the `look` option and the old geometry; tests, lint, typecheck; PR.
