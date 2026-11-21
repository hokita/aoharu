# Remove Useless Comments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Delete every code comment. Keep only tool directives a tool actually reads. No behaviour change.

**Architecture:** A deterministic stripper (`strip.cjs`) removes comments one area at a time, one commit per area. A token-equality script (`tokens.cjs`) proves each commit changes comments only. Each task also passes the full suite, lint, typecheck and build. At the end, the `vite build` output (`dist/`) must be byte-identical to the baseline.

**Tech Stack:** TypeScript 5.9, Vite 5, Vitest 2, Biome 2.5, Firebase Functions (tsc), pnpm 11.

**Spec:** The user's rule in `~/.claude/CLAUDE.md` ("Code comments": write no code comments; only tool directives stay). The final instruction of 2026-11-21 is the STRICTEST cut: delete every comment, including warnings. Keep only directives a tool reads (eslint-disable*, @ts-expect-error/@ts-ignore, biome-ignore, prettier-ignore, //go:build, //go:embed, `/// <reference`, shebangs, license headers). Add no compensating code. Each trap that loses its warning goes in the PR body under "Traps that lost their comment". If deleting a comment breaks a tool, keep the minimum and list it.

## Global Constraints

- Comments only. No code edits and no reformatting beyond what removing a comment needs (Biome may join a block emptied by the removal, e.g. `catch {}`).
- Don't touch `docs/`, `README.md`, `pnpm-lock.yaml`, `public/` (binary assets), `dist/`, `functions/lib/`, `node_modules/` or `*.json`. No JSON file here has comments anyway.
- Keep every tool directive. The repo has exactly one: `src/vite-env.d.ts:1` `/// <reference types="vite/client" />`. There is no eslint/biome-ignore/ts-expect-error/license/shebang anywhere. No tool needs a comment: the five comment-only `catch {}` blocks (`clientId.ts` ×2, `highScore.ts`, `playerName.ts`, `survey/main.ts`) pass `biome lint` empty, which I checked.
- Lint/type ignores (user rule, 2026-11-21): remove every ignore directive and fix the code, each fix in its own commit. The scan found **none** (no eslint-disable, biome-ignore, @ts-ignore/@ts-expect-error, nolint, prettier-ignore), so this PR has no fix commits. Not a directive and left alone, reported to the user as too large for this PR: `biome.json` turns off `useLiteralKeys` for `**/__tests__/**`, covering 104 bracket accesses such as `LifeScene.prototype[onRoom]` that tests use to reach private members.
- Merging deploys to production. `firestore.rules` and `functions/**` changes trigger a rules and functions redeploy (comments only, same semantics).

## Inventory (scanned with the TypeScript parser; line counts verified against grep: 7,409 own-line TS comment lines)

| Area | Comments | Comment lines | Kept |
|---|---:|---:|---:|
| `.github/workflows` | 2 | 4 | 0 |
| `firestore.rules` | 6 | 32 | 0 |
| `index.html`, `survey.html`, `vite.config.ts` | 10 | 29 | 0 |
| `functions/src` | 7 | 18 | 0 |
| `src/*.ts`, `src/audio`, `src/core/*.ts`, `src/survey` | 172 | 608 | 1 (directive) |
| `src/core/life` | 286 | 1,334 | 0 |
| `src/ui` | 222 | 1,146 | 0 |
| `src/scenes/{Bird,Menu,LifeLobby}Scene.ts` | 93 | ~300 | 0 |
| `src/scenes/LifeScene.ts` | 407 | ~2,050 | 0 |
| `src/__tests__`, `functions/src/__tests__` | 744 | 2,008 | 0 |
| **Total** | **1,949** | **7,529** | **1** |

Final instruction (2026-11-21): strictest cut. All 1,948 non-directive comments go: **7,528 comment lines**. The dry run removed 7,629 lines in total, the extra being the blank lines the comments left. Kept: 1, the `/// <reference>`.

Generated, vendored or third-party files: none are tracked in comment-bearing paths. `dist/`, `functions/lib/` and `node_modules/` are gitignored, and `pnpm-lock.yaml` and `public/` are excluded above.

## Traps that lost their comment

All of these comments are **deleted**. They are listed here, and summarised in the PR body, so each trap can later be fixed in code or pinned by a test. No compensating code is added in this PR. The quoted text is a one-line summary of the deleted warning. Line numbers are from `origin/main` at `aacbe03`. `src/vite-env.d.ts:1` (**D**) is the one comment that stays.

### Config / infra
- `src/vite-env.d.ts:1`, unchanged. **D**
- `.github/workflows/deploy.yml:20-21`: `# This filter decides whether deploy runs at all: a path missing here never ships.` **W**
- `firestore.rules:9-15`: `Rules bound the shape but can't tell a legal move from an invented one; App Check (src/firebase.ts) bounds who may write.` **W** (security)
- `firestore.rules:32-34`, `:41-45` (merge each to one line): rules can't look inside a list or iterate `state.players`; `nameAt` / `isRenderable` are the client-side second layer. **W** (security)
- `firestore.rules:52-54`: `owners must stay parallel to state.players, or one client reads past another's slot.` **W**
- `firestore.rules:66-71`: `Create-only is what makes this public collection safe: never add read/update/delete.` **W** (security)
- `firestore.rules:77-84`: `size() counts UTF-16 units; the client counts code points, hence the *2 bounds.` **W**
- `index.html:11-16`: crawlers never run the bundle, so the card must be in served HTML; absolute URLs; JPEG because LINE can't decode WebP. **W**
- `index.html:44`: `Not black-translucent: that draws the canvas under the status bar.` **W**
- `index.html:65-70`: `100vh runs under mobile browser controls; dvh tracks the visible area, vh is the fallback.` **W**
- `survey.html:19-22`: `Copied by hand from ui/nameInput.ts DAY_PALETTE; keep in sync.` **W**
- `vite.config.ts:5-7`: `Once rollupOptions.input is set Vite stops inferring index.html, so it must be listed.` **W**

### functions/src
- `core.ts:4-5`: `Must match MAX_SCORE in src/core/leaderboard.ts.` **W**
- `core.ts:16-20`: `Ties keep earlier entries ahead: the sort is stable and the candidate is appended last (client relies on this).` **W**
- `index.ts:14-16`: `The only record of which Node actually runs; Google swaps the base image at instance start.` **W**
- `index.ts:19-23`: `Caps abuse: without it an abusive caller autoscales to 100 billed containers.` **W** (security/cost)

### src top-level, audio, core/*.ts, survey
- `firebase.ts:32`: `Public, like apiKey: it identifies the site, it doesn't authorise it.` **W** (security)
- `firebase.ts:39-40`: `Prints a debug token on first run; register it in App Check or local dev can't write.` **W**
- `firebase.ts:44-48`: `On every visitor's boot path: must not throw (HMR double init, bad key), degrade instead.` **W**
- `firebase.ts:61-62`: `Opt-in: a plain pnpm dev talks to production data.` **W**
- `firebase.ts:92-97`: `Unsubscribe on shutdown: a stray listener keeps billing reads.` **W**
- `firebase.ts:109-116`: `false is not an error: the room moved and the next snapshot carries the truth; don't retry.` **W** (concurrency)
- `firebase.ts:140-150`: `The caller supplies the id so a retry after the survey timeout lands on the same document.` **W** (concurrency)
- `main.ts:30-46`: `Must run on setInterval, outside the game loop: it watches for that loop dying.` **W**
- `main.ts:70-77`: `Phaser autoCenter margins compound with #app's flex centering; CSS does the centering.` **W** (library quirk)
- `main.ts:85-86`: `Exposed on debug loads for the browser harness, which drives game.step() by hand.` **W**
- `main.ts:92-99`: `Canvas text never reflows: preload the font with the real kana/kanji sample (Google Fonts subsets); 2s race so offline boots.` **W**
- `main.ts:117-119`: `A rejected font load must not win the race, or the app stays blank.` **W**
- `audio/player.ts:11-26`: `Call only from a user gesture: a context built otherwise is suspended and replays queued sounds at once on the next tap.` **W** (platform)
- `audio/player.ts:33-42`: `Running, not merely built: the browser can suspend it behind our back.` **W**
- `audio/player.ts:123-125`: `Throttled timers + a running audio clock: skip missed passes rather than burst them.` **W**
- `audio/player.ts:133-138`: `Returns early while playing; swap tunes by calling stopBgm first.` **W**
- `core/clientId.ts:1-5`, `core/highScore.ts:1-3`, `core/playerName.ts:1-5`: `Safari private mode throws on localStorage writes; every access is guarded.` (one line each) **W** (platform)
- `core/flight.ts:18`: `A set, not an add: repeated taps must not stack into a launch.` **W**
- `core/leaderboard.ts:8`: `Must match MAX_SCORE in functions/src/core.ts.` **W**
- `core/leaderboard.ts:32-35`: `Spread iterates code points; slice() would split a surrogate pair.` **W**
- `core/leaderboard.ts:44-52`: `Measure after sanitizing: raw keystrokes (zero-width spaces) would leave an unsubmittable field.` **W**
- `core/leaderboard.ts:57-64`: `Scan from the bottom: on a full tie the player's entry is the later one.` **W**
- `core/loopWatchdog.ts:1-12`: `Phaser schedules the next rAF only after the callback returns, so one throw in game.step stops the loop for good.` **W** (library)
- `core/loopWatchdog.ts:28-37`: `Also bounds the gap between checks; a longer gap means the timer itself stalled.` **W**
- `core/loopWatchdog.ts:55-58`, `:65-68`, `:73-75` (one line each): keep the clock fresh while paused; quiet checks (sleep, debugger) are not a stall; re-arm on the first check back. **W**
- `core/loopWatchdog.ts:87-88`: `Latched on purpose: reporting again would stack another notice.` **W**
- `core/suggestion.ts:65-71`, `:107-116` (one line each): `Untrusted: the DOM / sessionStorage is user-editable, so this is total over garbage.` **W** (security)
- `core/suggestion.ts:86-96`: `An id is an idempotency key for one exact payload: reusing it for edited fields hits create-only rules.` **W** (concurrency)
- `survey/main.ts:111-124`: `Doesn't time the write out: racing a timeout let a slow write land twice.` **W** (concurrency)
- `survey/main.ts:152-159`: `No maxLength: browsers enforce it against the IME composition buffer and truncate legal input.` **W** (platform)
- `survey/main.ts:235-244`: `Offline, Firestore buffers the write and setDoc never settles, so refuse up front.` **W** (library)
- `survey/main.ts:314-319`: `Don't trim mid-composition: it fights the IME.` **W** (platform)
- `survey/main.ts:369-374`: `Firefox restores a control's dynamic disabled state across reload.` **W** (platform)
- `survey/main.ts:376-379`: `Browsers restore form values without firing input; read the fields, not a blank draft.` **W** (platform)

### src/core/life
- `awards.ts:30-39`: `One code point each: a ZWJ emoji splits into several glyphs where unsupported.` **W**
- `awards.ts:48-56`: `のんびり's floor is -Infinity so it always finds a winner; others need > 0.` **W** (deliberate oddity)
- `awards.ts:114-115`: `Strictly greater: keeps the first of a tie and holds back a leader only matching the floor.` **W**
- `board.ts:18-30`: `Must stay below every restRelief, or a resting table never ends a stage.` **W** (invariant)
- `board.ts:105`: `lifeLayout's geometry assumes every stage is exactly this long.` **W**
- `board.ts:494-501`: `Clamped: a draw of exactly 1 can arrive off the network.` **W**
- `board.ts:560-571`: `Derived, not hand-written: canvas never reflows, so a missing glyph keeps the fallback font all session.` **W**
- `cards.ts:64-66`: `Readers must be total: legacy docs lack these keys and network data can be garbage.` **W**
- `cards.ts:75-81`: `Must leave room for playCard's +3 so an accepted value stays accepted.` **W**
- `exam.ts:14-21`: `Local copy of ROULETTE_MAX to avoid an import cycle; exam.test.ts asserts they agree.` **W**
- `jobs.ts:314-315`: `!== true, not === false: a legacy absent flag must read as no degree.` **W**
- `romance.ts:216-222`: `Keyed by label: the reducer strips requires/sets/babies before writing the log.` **W**
- `room.ts:1-7`: `Transitions return the room unchanged rather than throw: two devices can tap at once.` **W** (concurrency)
- `room.ts:41-47`: `Parallel arrays, not objects: rules can bound a list's length but never its elements.` **W**
- `room.ts:53-56`: `Bumped only by commitRoom; transitions must preserve it.` **W** (concurrency)
- `room.ts:71`, `:458`: `Seat/player 0 is a real answer, not falsy.` **W**
- `room.ts:105-113`: `Code points, not .length: must agree with nameAt or a valid name freezes every client.` **W**
- `room.ts:145-171`: `Clears a stale goal from pre-24-square docs; returns the same reference when nothing changes (callers compare identity).` **W**
- `room.ts:230-239`: `The SEAT_LABELS fallback is not dead code: legacy docs have no names.` **W**
- `room.ts:250-252`: `Normalized: rules require names, and a legacy lobby's スタート would be silently rejected.` **W**
- `room.ts:262-267`: `Normalize names and goal: a spin can skip a stale-goal player and advance the stage without them.` **W**
- `room.ts:390-403`: `Not isMyTurn: by the popup, turn has already moved; legacy logs read as closed.` **W**
- `room.ts:414-420`: `Carry version forward: createRoom() resets it to 0 and every later commit fails its guard.` **W** (concurrency)
- `room.ts:425-441`: `Read finished through isRenderable; a corrupt room is the board's to surface, not the lobby's.` **W**
- `room.ts:470-483`: `Second layer behind the rules: receives untrusted network data and must never throw.` **W** (security)
- `room.ts:495-496`: `owners must parallel state.players or a client reads out of bounds.` **W**
- `room.ts:514-519`: `{} passes and every() on [] is vacuously true; require each stat by name and bound magnitude.` **W**
- `room.ts:558-561`: `Bound is MAX_ROLL_DELTA so playCard's +3 stays accepted.` **W**
- `room.ts:636-664`: `A 大学 room with a job but no graduated key is a pre-大学 社会人 doc; refuse it. Don't condemn on the job alone: stale tabs write jobs here.` **W** (compat trap)
- `room.ts:708-710`: `walk() only hops forward; to < from would fly the token off the board.` **W**
- `room.ts:773-776`: `tier must be known: the scene indexes TIER_THEME every paint and would freeze every client.` **W**
- `room.ts:780-783`: `Absent step is legal: rejecting it would freeze a match mid-deploy.` **W**
- `state.ts:88-94`: `Stored, not recomputed: stress can downgrade it. Optional log fields are omitted, never undefined: Firestore rejects undefined.` **W** (library)
- `state.ts:128-156`: `Pre-やすむ clients render this log as a blank throw; accepted degradation (forging fields would wedge them).` **W**
- `state.ts:187-197`: `left can't separate two identical plays when a coalescing listener drops the buy between; seq can.` **W** (concurrency)
- `state.ts:268-285`: `nextSeq wraps to 0 below this; isRenderable imports the same ceiling.` **W**
- `state.ts:329-336`: `Randomness stays outside reduce: every client must fold the same action to the same state.` **W** (concurrency)
- `state.ts:418-423`: `== null on purpose: a legacy doc has no graduated key.` **W**
- `state.ts:449-457`, `:802-805`, `:906-915` (one line each): `A job here can only come from a pre-大学 client; ignore/clear it.` **W** (compat)
- `state.ts:489-492`: `A buy/play/rest while the popup is open would discard that reveal on every client.` **W**
- `state.ts:602-604`: **delete** (stale: "Task 6 adds the attack branch").
- `state.ts:636-637`: `Clamped so an accepted rollDelta stays accepted after +3.` **W**
- `state.ts:715-717`: `Floored at the stress carried: score subtracts stress, so overshoot would mint points.` **W**
- `state.ts:772-777`: `Forced face replaces the thrown face; the スピードくつ delta still adds on top.` **W**
- `state.ts:807-816`: `Half-open (from, to]: pays on pass, not on the square left.` **W**
- `state.ts:823-828`: `Romance rides behind the base pool so existing draws keep landing the same event.` **W**
- `state.ts:872-873`: `requires/sets/babies stay out of the log (and so the Firestore document).` **W**
- `state.ts:952-969`: `Absent step reads as closed: old clients dismissed it locally and will never write advance.` **W** (compat)
- `stats.ts:52-66`: `Bounds the sum so score() can't overflow to Infinity; shared with isRenderable.` **W**
- `stats.ts:74-88`: `Clamp: an accepted state must fold into another accepted state.` **W**
- `stats.ts:116-127`: `Always six rows (cells are reused); delta null ≠ 0 on purpose.` **W**

### src/ui
- `crashNotice.ts:1-6`: `DOM, not Phaser: the loop is dead by the time this runs.` **W**
- `fontReady.ts:21-30`: `Canvas text never reflows and Google Fonts loads Japanese subsets on demand: wait before drawing.` **W** (library)
- `fontReady.ts:41-51`: `Phaser's setText skips an unchanged string; this forces the repaint.` **W** (library)
- `lifeChrome.ts:634-635`, `:661-662`: `killTweensOf strands what it interrupts; reset to rest.` **W** (library)
- `lifeChrome.ts:644-649`: `Phaser multiplies fill alpha by object alpha: tween object alpha 0→1 only.` **W** (library)
- `lifeChrome.ts:675-679`: `setVisible doesn't finish tweens: rest the overlay or it reopens half-scaled.` **W** (library)
- `lifeEvent.ts:44-48`: `A second tap while in flight would write the same step twice.` **W** (concurrency)
- `lifeEvent.ts:112-130`: `No dim is interactive: taps reach through popups, so these gates are what blocks them.` **W**
- `lifeEvent.ts:140-184`: `Identity needs kind + seq: (player, from, to) alone can't separate an exam from a spin or two equal plays.` **W**
- `lifeLayout.ts:66-74`, `:86-93`: `drawPawn's measurements are these units × scale; lifeTextures and LifeScene share this anchor.` **W** (coupling)
- `lifeLayout.ts:139`: `Must not exceed half the shortest run (the 132px drops).` **W**
- `lifeResult.ts:41-42`: `Math.round(-800 * 0) is -0; normalised.` **W**
- `lifeTextures.ts:109-112`: `arcTo, not ctx.roundRect: older iOS Safari lacks it.` **W** (platform)
- `lifeTextures.ts:273-278`, `:308-310`: `Landmarks shared with lifeLayout.ts; change together.` **W**
- `lifeTextures.ts:417-419`: `Typed again, not imported: importing lifeChrome would close a cycle.` **W**
- `menuLayout.ts:72-84`: `The home indicator swallows touches in the bottom 34 CSS px.` **W** (platform)
- `nameInput.ts:41-53`: `DOM copy of lifeChrome tokens; keep in sync (survey.html copies these).` **W**
- `nameInput.ts:67-78`, `:81-92`, `:100-107`: `Phaser listens on window and handles events whose target isn't the canvas; swallow presses, and only releases whose press was ours; stopPropagation, not preventDefault.` **W** (library)
- `nameInput.ts:133-140`: `position:fixed overlay outlives its scene: callers must abort it on leave.` **W**
- `nameInput.ts:179-181`: `No maxLength: it counts UTF-16 units (stops at five emoji).` **W** (platform)
- `nameInput.ts:212-213`: `Don't trim mid-composition: it fights the IME.` **W**
- `nameInput.ts:237`: `isComposing: Enter inside IME conversion must not submit.` **W**
- `playerColors.ts:1-10`: `Keyed by seat, not player index: a P1+P3 room would otherwise draw P3 in P2's colour.` **W**
- `playerColors.ts:17-42`: `Fill vs ink: the bright fills fail 4.5:1 as text; use PLAYER_TEXT_CSS for text.` **W**

### src/scenes (Bird, Menu, LifeLobby)
- `BirdScene.ts:76-78`: `Episode counter: phase alone can't tell two consecutive game-overs apart for async continuations.` **W** (concurrency)
- `BirdScene.ts:113-114`: `Before the guard: any tap is the gesture that opens audio.` **W**
- `BirdScene.ts:142-148`, `:230-232`: `Re-arm after a failure: the promise is cached, so one flaky fetch would stick.` **W**
- `BirdScene.ts:151-152`: `Swallowed here to avoid an unhandled rejection; runRankingFlow handles it.` **W**
- `BirdScene.ts:236-237`, `:251-252`: `A newer episode may have started; don't touch the panel or cache.` **W** (concurrency)
- `BirdScene.ts:325-330`, `:477-478`: `Hidden containers still hit-test: disable children too.` **W** (library)
- `BirdScene.ts:350-352`: `Never interactive: tap-spam that ended the run would dismiss it.` **W**
- `LifeLobbyScene.ts:64-68`, `:142-143`: `scene.start is deferred a frame; guard against a second snapshot queuing another.` **W** (library)
- `LifeLobbyScene.ts:70-76`, `:93-94`: `Phaser reuses the scene instance: per-visit fields reset in create(); generation is never reset.` **W** (library)
- `LifeLobbyScene.ts:167-168`: `A listener that outlives its scene keeps billing reads.` **W**
- `LifeLobbyScene.ts:172-176`: `The DOM prompt survives scene changes and swallows every tap: dismiss it on leave.` **W**
- `LifeLobbyScene.ts:250-252`, `:294-295`: `Runtime names need ensureGlyphs + repaintText (setText skips unchanged strings).` **W**
- `LifeLobbyScene.ts:297-300`: `PLAYER_TEXT_CSS, not PLAYER_COLORS_CSS: the bright colours fail 4.5:1 on this fill.` **W**
- `LifeLobbyScene.ts:305-306`: `Visibility alone isn't enough: interactive objects still hit-test.` **W** (library)
- `LifeLobbyScene.ts:352-356`: `Build from this.room now: a stale version fails commitRoom's guard silently.` **W** (concurrency)
- `LifeLobbyScene.ts:366-375`: `A rejected commit isn't an error. Never commit a no-op: it bumps version and rejects a real write in flight.` **W** (concurrency)
- `MenuScene.ts:67-68`: `create() re-runs on every start; a stale fetch must not touch destroyed rows.` **W**
- `MenuScene.ts:79-83`: `Guarded: preload re-runs on every return to the menu.` **W**
- `MenuScene.ts:127-133`: `Deliberately not behind isDebug: the survey must reach players before 人生ゲーム ships.` **W**
- `MenuScene.ts:203-205`: `Fixed hit areas: a resized rectangle keeps the hit area set at setInteractive.` **W** (library)
- `MenuScene.ts:398-402`: `killTweensOf strands interrupted properties; reset alpha/scale.` **W** (library)

### src/scenes/LifeScene.ts
Concurrency and lifecycle (all **W**):
- `:605-620`: `halted latch: set on corrupt doc or dead listener; only a renderable snapshot clears it; drain/finishTurn/commitOrRestore refuse while set.`
- `:622-627`, `:4290-4291`, `:4708-4709`: `scene.start is deferred a frame; guard against a second start.`
- `:629-640`, `:642-650`: `Never reset in create(): must differ across visits (Phaser reuses the instance).`
- `:653-663`: `Not audioReady: a tap on the result panel would restart the theme under the fanfare.`
- `:699-704`, `:1502-1508`: `Version, not identity: the listener redelivers the same document.`
- `:790-795`, `:4066`, `:4193`, `:4584`, `:5065-5068`: `Hidden containers still hit-test: disable each child.`
- `:841-847`: `Separate from ceremonyTimers: retiring it with the beats would leave confetti running.`
- `:856-857`: `Guarded: create() re-runs and MenuScene registers the same key.`
- `:893-896`: `Reset so paintStage's guard can't skip the fresh container.`
- `:1075-1086`: `Error paths don't cancel an in-flight walk (its tween chain must reach done()), so cues are muted here.`
- `:1109-1126`: `Silent until a gesture opened audio, or the theme is recorded as playing while nothing plays.`
- `:1136-1144`: `Hush keeps bgmWanted: a recovered room brings its tune back.`
- `:1514-1524`: `Repaint the stall banner here: the same-turn path doesn't redraw it.`
- `:1529-1536`: `Don't route to the lobby: it restarts Life on any playing room and the two would bounce forever.`
- `:1541-1543`: `The only place the latch clears.`
- `:1550-1557`: `Resume music here: a same-turn recovery never repaints the stage.`
- `:1560-1574`: `Runtime names need ensureGlyphs; repaint everything already showing a name.`
- `:1584-1586`: `First snapshot renders, never animates (rejoin/spectator).`
- `:1597-1610`, `:1633-1666`: `Retire popups: their buttons write to a room this device no longer trusts or sees.`
- `:1703-1707`: `Re-arm here: finishTurn ran while animating was still true.`
- `:1719-1742`: `Identity uses the walked stage (advancedFrom), not state.stage.`
- `:1775-1785`: `Open, not repaint: a hidden-but-interactive button would take taps and re-arm ルーレット.`
- `:1801-1808`: `Catch buys here: roll 0 with from === to would throw a nonexistent die face.`
- `:1837-1869` (merge to two lines): `Listener resyncs skip snapshots: reconcile board and tokens independently.`
- `:1899-1906`: `onSnapshot doesn't promise every document: place every token on every render.`
- `:1973-1977`: `Show the popup on reload, or the thrower can't advance and everyone freezes.`
- `:2005-2012`, `:2038-2045`, `:2238-2244`, `:4818-4821`: `Read this.state, not this.room: during a replay they're different documents.`
- `:2088-2090`: `Keyed to state.stage, not drawnStage: playTurn paints a stage back for a closing spin.`
- `:2100-2112`: `Not state.turn: a spin hands the turn on in the same write that opens the popup.`
- `:2253-2300`: `A Firestore transaction can hang rather than fail; restore the control on timeout, ignore superseded attempts.`
- `:2327-2343`: `Nothing animates here: wait for the snapshot so every device renders one document.`
- `:2363-2376`: `One button, two phases: the arming tap's tail must not throw (TUMBLE_FLOOR_MS).`
- `:2436-2437`, `:2480`, `:2500-2501`, `:3788-3789`: `killTweensOf strands what it interrupts; pin to rest first.` (library)
- `:2572`, `:3675-3676`: `An eased tween can stop short of 1; pin the end.` (library)
- `:2591-2623`: `done runs as the popup opens: the queue can't wait for a snapshot-driven close.`
- `:2687-2691`, `:2984-2987`, `:3184-3187`, `:3257-3260`: `Two tabs share a clientId: the other tab may hold カード open.`
- `:2693-2697`, `:2989-2994`, `:3152-3155`, `:3189-3191`, `:3262-3267`, `:5045-5057`: `Splash depth 19 sits under ステータス's 20: close it first.`
- `:2743-2751`, `:2975-2982`, `:3140-3147`, `:3179-3182`, `:3222-3227`, `:3248-3255`: `playTurn returns early for this kind: retire a popup left by a coalesced snapshot.`
- `:2760-2764`: `Snapshots coalesce: the popup may never have been drawn here.`
- `:2908-2915`, `:3063-3065`: `Halted mid-hold: don't repaint, but still call done() so the queue drains.`
- `:3117-3123`: `Read halted again: it can latch during the fade.`
- `:3281-3290`: `The room can go untrusted during the throw; re-check after it.`
- `:3333-3337`: `Own emitter: eventUi is hidden here and hidden containers don't draw children.`
- `:3427-3444`: `Build from this.room, the newest snapshot, like takeTurn.`
- `:3519-3524`: `A repaint mid-ceremony (late ensureGlyphs) must not settle the table.`
- `:3583-3585`: `Alpha belongs to the running ceremony.`
- `:3629-3631`: `Interactive only while running, or the dim swallows taps.`
- `:3687-3689`: `Replace, don't stack, the pending stop.`
- `:3732-3742`, `:5004-5021`, `:5038-5041`: `No dim is interactive and these buttons sit outside the panels: gate them here.`
- `:3766-3770`: `pending empties when drain() starts; check animating too.`
- `:4072`, `:4201`, `:4352`, `:4595`, `:4779-4782`: `After the visibility flip, which these read.`
- `:4608-4646`, `:5175-5189`: `⏸ is never disableInteractive'd on purpose; close other panels when きゅうけい opens.`
- `:4963-4967`: `Randomness is minted here, never in the reducer.`
- `:5090-5096`, `:5104-5111`: `celebrate is false on reload; closing the panel retires the ceremony's timers and dim.`
- `:5133-5145`, `:5150-5170`: `Panels are mutually exclusive; an event or result wins.`


### Tests (setup traps only; everything else in tests goes)
- `audioPlayer.test.ts:122-123`: `player.ts caches its AudioContext per module: reset modules per test.` **W**
- `audioPlayer.test.ts:135-136`: `Stop the loop: its re-arm timer fires into the next test.` **W**
- `audioPlayer.test.ts:371-375`: `Compare notes, not counts: 校舎 and キャンパス compile to the same count.` **W**
- `lifeBgmRecovery.test.ts:25-26`: `Never resolves: keeps the glyph callback out of the way.` **W**
- `menuBoards.test.ts:10`, `rankingFlow.test.ts:13`: `Mocked: touches document.fonts, absent in the node environment.` **W**
- `lifeState.test.ts:96-100`: `Zero stress, or real spins trip the stress downgrade.` **W**
- `lifeState.test.ts:1210-1212`, `:1297`: `Draw chosen to land in the base pool: romance is appended behind it.` **W**

## Verification tooling (used by every task)

Both scripts live in the plan's git-ignored workspace, `W=.superpowers/sdd/2026-11-21-remove-comments`. Run them from the repo root.

- `node $W/strip.cjs <files…>` removes every comment except `/// <reference`. For `.ts` it uses comment ranges from the TypeScript parser, so strings and templates are safe; `.rules` uses the TS scanner, `.yml` own-line `#`, `.html` `<!-- -->` and `/* */`. It drops own-line comments with their line, trims trailing ones, collapses blank-line runs to one, and strips leading blank lines. Afterwards run `pnpm exec biome format --write <the .ts files>` to normalise what removal left, e.g. `catch {\n}` → `catch {}`.
- `node $W/tokens.cjs aacbe03 <files…>` compares each file with `git show aacbe03:<file>`. For `.ts` it compares the parser's leaf tokens, skipping JSDoc nodes; for `.rules` the scanner tokens without trivia; for `.yml`/`.html` the non-comment, non-blank lines. It exits 1 and prints the first differing token per file. A negative test caught a `<` → `<=` edit and a YAML value change.
- Baseline: `$W/baseline-dist/` is `vite build` output from `aacbe03`'s code (HEAD's code is identical). `$W/baseline-test.txt` is the `pnpm test` summary.

Per-task verification (all must pass):
1. `node $W/tokens.cjs aacbe03 <task files>` exits 0 with no output.
2. `pnpm test`. The test-file and test counts must equal `$W/baseline-test.txt`.
3. `pnpm lint`
4. `pnpm run build`. This is `tsc --noEmit && vite build`, so typecheck plus bundle.
5. `pnpm --dir functions run build`
6. No comment remains in the task files except `/// <reference`, and `git show --stat HEAD` lists only the task's files.

## Tasks

Each task: `node $W/strip.cjs <files>`, then `pnpm exec biome format --write <its .ts files>`, then verification steps 1–6, then commit `chore: remove code comments (<area>)`. Read the diff before committing: every hunk must be a pure deletion, plus any formatter join the removal forced.

### Task 1: Config and infra
**Files:** `.github/workflows/deploy.yml`, `firestore.rules`, `index.html`, `survey.html`, `vite.config.ts`. The commit also carries this updated plan file.
- [ ] Strip, verify, commit. Don't touch the duplicated `firestore.rules` path entry in `deploy.yml` (code, out of scope).

### Task 2: functions/src
**Files:** `functions/src/core.ts`, `functions/src/index.ts`.

### Task 3: src top-level, audio, core/*.ts, survey
**Files:** `src/{firebase,gameConfig,games,main,vite-env.d}.ts`, `src/audio/*.ts`, `src/core/*.ts` (not `life/`), `src/survey/*.ts`. `vite-env.d.ts` must come out unchanged.

### Task 4: src/core/life
**Files:** `src/core/life/*.ts`.

### Task 5: src/ui
**Files:** `src/ui/*.ts`.

### Task 6: Bird, Menu and LifeLobby scenes
**Files:** `src/scenes/{BirdScene,MenuScene,LifeLobbyScene}.ts`.

### Task 7: LifeScene
**Files:** `src/scenes/LifeScene.ts`.

### Task 8: Tests
**Files:** `src/__tests__/*.test.ts`, `functions/src/__tests__/*.test.ts`.

### Task 9: Final check
- [ ] Rescan all tracked source: the only comment left is `src/vite-env.d.ts:1`.
- [ ] `pnpm run build`, then `diff -r $W/baseline-dist dist` → identical.
- [ ] Smoke test in place of the missing e2e suite: `pnpm dev`, then load `/`, `/?debug=true` and `/survey.html` in the browser. Check that the console has no errors and that Menu is the running scene. Report port clashes; don't kill processes we didn't start.

## Review Focus

1. **Code accidentally edited.** Token equality (step 1) is the proof. Never skip it.
2. **Blank-line or formatting leftovers.** `pnpm lint` (Biome format check) catches them.
3. **Strings that merely look like comments.** URLs, `#rrggbb` colours, `'src/**'` globs must survive. The token check covers `.ts`; for HTML and YAML, eyeball the diff.
4. **Tool directives.** `/// <reference` stays on line 1 of `vite-env.d.ts`.
