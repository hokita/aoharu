# @aoharu/snowboard

The 3D snowboard game: React 19 + Vite 8, three.js, React Three Fiber and Drei. It is built into `dist/snowboard/` by the root `pnpm run build` and served at `/snowboard/`. Its dependencies stay out of the Phaser app (青鳥, 人生ゲーム).

Today it holds Phase 1 of the plan: the rider, modelled and rigged by Blender scripts, shown in a turntable viewer at `/snowboard/?debug=viewer`. Without the flag the page says the game is not ready yet.

## Commands

Run from this folder.

| Command | Does | Needs |
|---|---|---|
| `pnpm dev` | Dev server; open `/snowboard/?debug=viewer` | Node |
| `pnpm assets:build` | Builds the rider in Blender, renders the turnaround, optimises the GLB, rewrites the lock, checks budgets | Blender 5.3.1 (`BLENDER=/path/to/blender` if it is not on `PATH`) |
| `pnpm assets:check` | Checks the committed GLB against `blender/assets.lock.json` and the budgets. CI runs this | Node |
| `pnpm assets:determinism` | Builds the rider twice and fails unless the two GLBs are byte-identical | Blender 5.3.1 |

## Where things are

| Path | What |
|---|---|
| `src/core/` | Game rules in plain TypeScript (quality tiers, camera framing). No React, three or Rapier imports |
| `src/render/` | R3F scene: rider, toon materials and outlines, slope, viewer page |
| `src/debug/` | `?debug=` flags |
| `blender/VERSION` | The pinned Blender version. Every script exits if a different one runs it |
| `blender/scripts/` | The rider's source: `build_rider.py` (model, rig, `stance_idle`, export) and `render_turnaround.py` |
| `blender/assets.lock.json` | SHA-256 of the scripts and of the GLB they produced |
| `blender/out/` | Build output, not tracked: `rider.blend` to inspect by hand, the raw GLB, turnaround PNGs |
| `blender/reference/design-sheet.png` | The design sheet the generated rider is made from |
| `blender/generated/` | Raw TRELLIS.2 output and its record, tracked because a new one costs a day's quota |
| `blender/scripts/trellis_rider/` | Prep, placement, landmarks, auto-rig, renders for the generated rider |
| `blender/tests/` | Blender-side tests, run with `pnpm assets:test` (not in CI: CI has no Blender) |
| `tools/trellis/` | The Space client: token, request, HTTP queue, generation record |
| `public/models/rider.glb` | The optimised rider the game loads (Meshopt, one palette texture) |
| `tools/` | Asset optimise, lock and budget checks (Node) |

## Changing the rider

Edit the scripts, run `pnpm assets:build`, and commit the scripts, `public/models/rider.glb` and `blender/assets.lock.json` together. Hand edits to `rider.blend` are lost on the next build. CI fails if the scripts changed without a rebuild, or if the GLB breaks a budget:

| Budget | Limit |
|---|---|
| File size | 1.5 MB |
| Triangles | 20,000 |
| Materials | 6 |
| Joints | 40 |
| Texture side | 1024 px |
| Animations | `stance_idle` present |

## Generated rider (TRELLIS.2)

The scripted rider is a placeholder. Her replacement is generated from the design sheet by Microsoft TRELLIS.2 on its Hugging Face Space, then made game-ready in Blender. Until a generated GLB is committed, `rider:fixture` runs the same steps on a metaball mannequin.

| Command | Does | Needs |
|---|---|---|
| `pnpm rider:prep` | Crops the front view from `blender/reference/design-sheet.png`, removes the flat background and floor shadow, writes `blender/out/reference/front.png` | Blender 5.3.1 |
| `pnpm rider:generate` | Sends that image to the Space's `/generate_glb` and writes `blender/generated/rider.trellis.glb` and `rider.trellis.json` (Space commit, settings, seed, hashes). Refuses to overwrite without `--replace`; stops without retrying on a quota or payment message; never runs in CI | `HF_TOKEN` in the environment; one call a day on the free ZeroGPU quota |
| `pnpm rider:build [glb]` | Cleans, places (1.66 m, facing −Y, soles at zero), decimates to 18,000 triangles, shrinks textures to 1024 px, finds joints from the mesh, rigs with bone-heat weights, adds the board, keys `stance_idle`, optimises, checks budgets and renders each view next to the sheet into `blender/out/generated/renders/` | Blender 5.3.1 |
| `pnpm rider:fixture` | Builds the fixture mannequin and runs `rider:build` on it | Blender 5.3.1 |
| `pnpm assets:test` | Blender-side unit tests in `blender/tests/` | Blender 5.3.1 |

The Space's own background removal (BRIA RMBG-2.0) is non-commercial, so the pipeline removes the background itself and calls `/generate_glb` directly. TRELLIS.2 code and weights are MIT; Hugging Face's terms leave the generated content with us.

## Third-party assets

None. The design sheet in `blender/reference/` is the project's own. The scripted rider, its face and the board textures come from the scripts in `blender/scripts/`. The page uses Zen Maru Gothic from Google Fonts (SIL Open Font License 1.1), as the rest of aoharu does.
