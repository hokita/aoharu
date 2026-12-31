# @aoharu/snowboard

The 3D snowboard game: React 19 + Vite 8, three.js, React Three Fiber and Drei. It is built into `dist/snowboard/` by the root `pnpm run build` and served at `/snowboard/`. Its dependencies stay out of the Phaser app (青鳥, 人生ゲーム).

The rider is a Meshy model generated from the design sheet, fixed and trimmed in Blender, loaded as a GLB in the game and in the viewer at `/snowboard/?debug=viewer`. Characters and props are model assets, never built from primitives in code. `/snowboard/?debug=replay&t=6.6` rides straight down the fall line from the start for 6.6 s of game time on a fixed 60 Hz clock and then holds that frame, the same frame on every run, so screenshots can be compared with the target image; the stage carries `data-replay="done"` once it holds. `?debug=stats` shows the frame-rate panel (fps, draws, triangles, estimated texture memory, physics step time and the run's worst step, plus the run's lowest fps: half-second samples from 2 s after the start, cleared by リセット, leaving out time the tab was hidden or the game paused) and a hitch log: `gc <n>`, how many frames of the run saw a garbage collection finish (a canary object watched with a FinalizationRegistry; Safari's desktop engine reports one every 4 to 5 s of riding, so 0 over a whole run means the browser reported none), then the run's three longest frames, counted by the same rules, each as `#n <time into the run> · <frame ms> · <what happened>` and `#n phys · js · draw · wait`. Phys is the physics steps, js the rest of the frame's script before drawing, draw the renderer's own time, and wait what is left of the frame (the GPU, garbage collection or the browser). What happened lists what was stamped in that frame: `segment` (the rider crossed into a new 40 m segment), `camera segment`, a phase the run entered (`air`, `landed`, `fallen`, `grind` …), `new program`, `new texture` or `new geometry` when the renderer created one, and `gc` when a garbage collection finished; it combines with the replay as `?debug=replay&t=60&debug=stats`. `?tier=low|medium|high` pins the quality tier and turns off the automatic tier changes. Without it, the game drops a tier after 2 s under 55 fps, then checks the next 2 s: if the frame rate neither rose by a tenth nor passed 58 fps, it tries the next tier down, and if even low does not help, the limit is not the rendering (a display capped at 30 Hz, as iOS Low Power Mode does), so the tier goes back to where it started and it stops dropping for the session. The game and the viewer show the build in the bottom-left corner: the commit's short hash and the UTC day it was built (`vite.config.ts` reads `GITHUB_SHA` in CI, else `git rev-parse HEAD`), so a stale cached page is easy to spot.

## Commands

Run from this folder.

| Command | Does | Needs |
|---|---|---|
| `pnpm dev` | Dev server; open `/snowboard/?debug=viewer` | Node |
| `pnpm assets:check` | Checks the committed rider GLB against `blender/assets.lock.json`, `props.glb` against `blender/props.lock.json`, `backdrop.glb` against `blender/backdrop.lock.json`, and every GLB against its budget. CI runs this | Node |
| `pnpm props:build` | Builds the course props (spruce and larch with their light versions, boulder, kicker, net section, marker pole) and the two mountain ranges in Blender, renders a preview of the props, optimises `public/models/props.glb` and `public/models/backdrop.glb`, rewrites both locks, checks budgets. Two builds are byte-identical | Blender 5.3.1 |
| `pnpm props:test` | Blender-side tests for the props in `blender/props/tests/` (not in CI) | Blender 5.3.1 |
| `node tools/renderMusic.ts <out.wav> [seconds]` | Renders the background music (intro, then the loop) to a 16-bit WAV with the same code the game runs, and prints each stem's level and the render time | Node |

## Where things are

| Path | What |
|---|---|
| `src/core/` | Game rules in plain TypeScript (quality tiers, camera framing, clip switching, board pose from the feet). No React, three or Rapier imports |
| `src/render/` | R3F scene: Meshy rider and clip bar, course, viewer page |
| `src/debug/` | `?debug=` flags |
| `src/audio/` | Background music, synthesised in code: 150 BPM in F♯ minor, an intro then a 32 s loop (A, A with a drum fill, B call, B answer, break). `stems.ts` renders seven layers (kit, hats, bass, pad, arp, lead, fx) into one-phrase loops in a Web Worker at load; `engine.ts` plays them on a one-second look-ahead clock through layer gains, a low-pass filter, a compressor and the volume. `reactions.ts`: hats and arp follow speed, the filter closes in the air and after a fall, the level ducks after a fall and in the pause menu. The music starts on the first tap or key, follows the silent switch on iPhone (`audioSession` ambient), stops while the tab is hidden, and remembers volume and mute (`M`) in `localStorage` |
| `blender/VERSION` | The pinned Blender version. Every script exits if a different one runs it |
| `blender/scripts/common/` | Scene reset, GLB export, the Blender version pin and studio render setup, shared by the scripts below |
| `blender/assets.lock.json` | SHA-256 of `blender/scripts/` and of the rider GLB they produced |
| `blender/props/scripts/` | The course props' source: `build_props.py`, `render_props.py` and one module per prop. The kicker's size and side banks come from `blender/props/scripts/kicker.json`, which the game reads too (`src/core/kickerShape.ts`): the ramp rises with the square of the run, and each side falls into the snow on a smoothstep bank whose run grows with the ramp's height, so the sides are rideable and blend into the piste. The JSON also sets the sampling grid (16 rows along the run, 8 steps down each bank) that the Blender mesh, the Rapier collider (`src/shapes/kicker.ts`) and `groundHeight` share, so `groundHeight` returns the mesh's own height between vertices. The mesh is built in unit run and height and scaled by the game. `branches.py` paints the 512 px needle-and-snow texture both spruces share, and `kicker.py` a 512×128 groomed snow strip (top, back wall and banks); the near and far spruce are 457 and 117 triangles. `larch.py` builds a bare larch (near and far, 246 and 90 triangles) from the bark column of the same texture, and `rock.py` an 80-triangle boulder whose radius and sunk depth come from `blender/props/scripts/rock.json`, which the game's colliders read too. In the game each tree has a kind (`src/core/forest.ts`), drawn from its own seeded stream so tree positions and replays stay as they were: plain, tall-narrow and broad spruces are the same mesh at different instance sizes, a snow-laden spruce shifts its branch UVs to the heaviest snow column (`src/render/snowLoadMaterial.ts`), and larches use their own mesh. Boulders sit off the piste, clear of tree trunks, and are obstacles like the pines. The piste runs straight for its first 40 m, then bends up to 8 m either side of the fall line and rolls up to 0.6 m over 30 m (`src/core/terrain.ts`). Poles, nets, trees and boulders follow its centre line, and kickers turn with it on flat ground from 6 m before the ramp to 18 m past the lip. The ground collider is a strip with a row every metre, so it matches `groundHeight`. The colliders stream with the rider in 40 m segments, three behind and three ahead; while riding, each physics step does one heavy job at most (drop a segment that left the window, start a new one, or build a few of its colliders, ending at the first triangle mesh), so crossing into a segment no longer stalls one frame. Each segment's kicker and rail placement is worked out once and kept for the 24 segments used last (`src/core/byIndex.ts`), since every height lookup needs it. The drawn piste and off-piste are strips too, with rows from `src/core/groundRows.ts`: a row every metre within 20 m of the camera, where the rider and her tracks are, and beyond that rows up to 8 m apart, as far apart as the snow and the centre line allow while staying within 0.8 of a high-tier pixel of them. Every row edge crosses the screen, and the rows from S5 had raised GPU time per frame by a fifth on the medium tier; the strips are re-laid each metre the camera moves, from tables the planner builds once per window out of rows it keeps from the last window, and light from the rollers' slope rather than from the coarse mesh. The off-piste strip leaves a hole under the piste, 0.5 m inside each piste edge, so its rows are not drawn a second time under the piste. `mountains.py` builds the near and far ranges (2,304 triangles each) that circle the camera at 118–158 m and 160–192 m: ridged noise, snow on high gentle ground, rock on steep faces, shading baked for the game's sun, and haze that grows with distance and fills each base completely, so the ranges fade into the course fog. The sun's angles, the horizon colour and the sun glow come from `blender/props/scripts/sky.json`, which `src/core/sky.ts`, the sky dome and the fog (`src/render/sunGlow.ts`) read too, and the range haze carries the same glow the dome shows in that direction, so the ranges, the dome and the fog meet without a seam. The game draws the ranges in their baked colours with no scene light or fog. The course fog is exponential (92% at `FOG_FAR`, 120 m), coloured like the dome in each view direction: `src/render/skyFog.ts` replaces three's fog chunks for exponential fog only, so linear fog (the viewer) draws as before |
| `blender/props.lock.json` | SHA-256 of `blender/props/scripts/` and of `public/models/props.glb` |
| `blender/backdrop.lock.json` | SHA-256 of `blender/props/scripts/` and of `public/models/backdrop.glb`, the mountain ranges, which are drawn once and so have their own budget (5,000 triangles, 60 KB, one material, no textures) instead of sharing the instanced props' |
| `blender/out/` | Build output, not tracked: `meshy/rider.blend` to inspect by hand and the raw GLBs |
| `blender/reference/design-sheet.png` | The design sheet the rider is made from |
| `blender/meshy/crops/` | The five sheet crops sent to Meshy |
| `blender/meshy/manifest.json` | Every Meshy call: task id, model, settings, input and output hashes, credits, balance before and after |
| `blender/meshy/source/` | What the build reads: the rigged character and board as Meshy returned them, and each clip without its duplicate textures |
| `blender/meshy/raw/` | Meshy downloads as returned, not tracked (hashes are in the manifest) |
| `blender/scripts/meshy_rider/` | Clip merge, drift removal, foot pinning, palette recolour, board, renders |
| `blender/scripts/palette.json` | The rider's base colours by region and the tolerance `assets:check` allows |
| `blender/scripts/sheet/` | Sheet crops, background cut-out, side-by-side comparisons |
| `blender/tests/` | Blender-side tests, run with `pnpm assets:test` (not in CI: CI has no Blender) |
| `tools/meshy/` | The Meshy API client: credit cap, requests, motion prompts, manifest |
| `public/models/meshy/` | The Meshy rider (six clips) and board the game and viewer load |
| `tools/` | Asset optimise, lock and budget checks (Node) |

## Changing the rider

Edit `blender/scripts/`, run `pnpm meshy:build`, and commit the scripts, `public/models/meshy/` and `blender/assets.lock.json` together. Hand edits to `rider.blend` are lost on the next build. The Meshy build is not byte-identical from run to run, so rebuild only when the scripts change. CI fails if the scripts changed without a rebuild, or if a GLB breaks its budget:

| Budget | Rider | Board |
|---|---|---|
| File size | 1.5 MB | 300 KB |
| Triangles | 25,000 | 4,000 |
| Materials | 6 | 1 |
| Joints | 40 | 0 |
| Texture side | 1024 px | 1024 px |
| Animations | `stance`, `carve_left`, `carve_right`, `jump`, `landing`, `fall` | none |

## Meshy rider

The rider and board come from the Meshy API (paid plan, approved by the user, capped at 200 credits for the first run; 144 spent). Every paid call is one command, so nothing runs by accident.

| Command | Does | Needs |
|---|---|---|
| `pnpm meshy:prep` | Cuts the front, side and back views and the board deck and base out of the sheet into `blender/meshy/crops/` | Blender 5.3.1 |
| `pnpm meshy:step balance` | Prints the credit balance (free) | `MESHY_API_KEY` |
| `pnpm meshy:step <step>` | Runs one paid step (`character`, `rig-check`, `rig`, `motion:<clip>`, `animate:<clip>`, `board`), downloads its files to `blender/meshy/raw/` and records it in the manifest as soon as the task succeeds, before downloading; if a download fails, running the same step again fetches that task's files without paying for a new one. Refuses a call that would pass 200 credits; stops without retrying on 402 or 403; never runs in CI | `MESHY_API_KEY` |
| `pnpm meshy:source` | Copies the rig and board into `blender/meshy/source/` and strips textures from the clips | Node |
| `pnpm meshy:mesh` | Decimates the full-detail Meshy original (`raw/v2/character.glb`, 1.84M triangles) to 40,000 triangles on the rig's rest pose, keeps its UVs and textures, bakes its surface detail into a 2048 px normal map, and writes `blender/meshy/source/character.mesh.glb`, which the build puts on the rig in place of Meshy's 24k remesh | Blender 5.3.1 |
| `pnpm meshy:build [folder]` | Merges the clips onto the rig, removes horizontal hip drift, pins the feet to the stance width, shrinks textures to 1024 px WebP, recolours each body region to `palette.json` and writes `blender/meshy/palette.samples.json`, lays the board flat at 1.55 m and 4,000 triangles, optimises both, rewrites the lock and checks the budgets and the palette | Blender 5.3.1 |
| `pnpm assets:test` | Blender-side unit tests in `blender/tests/` | Blender 5.3.1 |

Renders next to the sheet and per-clip frames: open `blender/out/meshy/rider.blend` with `blender/scripts/render_meshy.py -- <board.raw.glb> <folder>`.

The key is read only from the environment, sent only to api.meshy.ai, and never printed or written; the manifest refuses to save if it contains it. Licence: on paid plans Meshy's help centre says the user keeps private ownership of generated assets and may use them commercially, provided they are not published to the Meshy Community ([help.meshy.ai article 9992001](https://help.meshy.ai/en/articles/9992001-can-i-use-my-generated-assets-for-commercial-projects), checked 2026-12-30). These were made on the user's Pro plan; nothing was published to the Community.

## Third-party assets

None. The music is synthesised by the code in `src/audio/`: no samples or recordings. The design sheet in `blender/reference/` is the project's own. The Meshy rider and board were generated from it through the user's Meshy account. The course props and their netting, spruce branch and kicker snow textures come from the scripts in `blender/props/scripts/`. The page uses Zen Maru Gothic from Google Fonts (SIL Open Font License 1.1), as the rest of aoharu does.
