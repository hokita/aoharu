# aoharu Paper and Glass Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move every menu screen onto one sheet kit with two surfaces: navy glass over the title art (top page, ranking, friends) and white paper on the Life screens (lobby, room, result, status, HUD).

**Architecture:** One kit under `src/ui/sheet/` draws surfaces, plates, sheets, rows, back links and buttons from shared tokens. Screens on the title art reuse one art helper and get an optional, static WebGL blur; contrast never depends on that blur. Ranking and friends become their own scenes, so each screen stays one Phaser scene.

**Tech Stack:** Phaser 4.3.0 (filters are WebGL only), TypeScript 5.6+, Vite 6.4.6, Vitest 4.1.12, Biome 2.5.11, pnpm 11.18.0, Firebase JS SDK 12.18.0.

**Spec:** redesign proposal v2, approved by the user on 2026-12-28: top page B (navy plates on the art), friends sheet included, glass for ranking and friends, paper for lobby, room, result and HUD. Page: `scratchpad/v2/page/index.html` from the redesign worker, published copy of v1 at https://claude.ai/artifact/NUiH2RrGySVwARfvHa8ChC. The values the plan needs are copied into Global Constraints.

**Baseline:** origin/main `c2da488` ("Draw lobby and room text in flat ink, clear of the grass edge (#152)"), checked 2026-12-28. File:line references are for that SHA. Steps 3 to 6 start by locating their lines again on the then-current main, because another worker (aoharu-p3) is changing the HUD (stress-limit hint) and presence (#130).

**Relation to the renewal plan:** `2026-12-26-aoharu-renewal.md` Task 4.3 (RankingScene with weekly and friends boards) and Task 5.2 (FriendsScene with presence, invites and Google linking) use the same scene and view names. Step 2 here builds the first `RankingScene` (the existing top-5 board) and step 6 builds the first `FriendsScene` (code, add by code, requests, friend list, guest notice). The renewal tasks extend those files; nothing here builds presence, invites, linking, weekly boards or friends boards.

## Global Constraints

- One PR per step, in this order: 1 kit, 2 top page and ranking, 3 lobby and room, 4 result and status, 5 HUD, 6 friends. Each starts from a fresh worktree `../aoharu-redesign-<n>` on `origin/main` and is rebased on main before opening.
- No code comments, no lint suppression, no type escapes (`as unknown`, `as any`, `@ts-*`). Red/green TDD for every behaviour.
- Each PR passes: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm --dir functions exec tsc --noEmit`, `pnpm test`, `pnpm test:emulator` when functions or rules change, `pnpm knip`, `pnpm check:size`, `pnpm build`, `pnpm --dir functions run build`.
- Each PR body carries as-is and to-be screenshots (phone 390×844, desktop 1280×800) of every changed screen, from the harness (`pnpm harness`, port 5199).
- Glass surface: fill `0x101c38` at alpha `0.75`; ink `#ffffff`; muted ink `#d3ddf0`; dividers white at alpha `0.2`.
- Paper surface: fill `0xffffff` at alpha `1`; ink `#1f2d4d`; muted ink `#56617a`; dividers `0xdfe4ee`.
- Primary button: fill `0xf5c242`, label `#3d2c00`. One primary per screen. Radius token `12` everywhere (pills stay full-round).
- Type sizes only from `TYPE` (`src/ui/typeScale.ts`): 13, 16, 20, 28 (36 and 48 only where they already are).
- Every text on glass is at least 4.5:1 against a pure white backdrop under the glass, so it passes over any art. Steps 2 and 6 also re-run the pixel contrast script on harness screenshots (worst pixel under each text, threshold 4.5:1).
- Blur: one copy of the art per glass shape, cropped to that shape with `setCrop` and blurred with `enableFilters().filters.internal.addBlur(0, 2, 2, 1)`, only when `scene.renderer.type === Phaser.WEBGL`. Never animated. (A single blurred copy with `filters.internal.addMask(graphics)` was tried first: in Phaser 4.3.0 it showed the blur everywhere, so it is not used.)
- Motion: the entrance is a fade (alpha only, 220ms, staggered); a rise would pull plates off their blur. Entrance tweens are skipped when `reducedMotionReader(window)()` is true (`src/ui/reducedMotion.ts`). Press feedback stays.
- Any shape that hides must call `disableInteractive()`, and call `setInteractive()` again when it shows (memory: phaser-hidden-container-input).
- New Japanese strings must be loaded before drawing: add them to the boot glyph string (`src/main.ts:56-60`) or call `ensureGlyphs` and `repaintText` (`src/ui/fontReady.ts`), as `MenuScene.buildSurveyButton` does.
- The survey link reads `アイデアをおくる` on the top page; `SURVEY_LABEL` stays for the survey page.
- No new Firebase functions, rules or data in this plan.

## Review Focus

1. **Bright art behind muted text.** The white top in the art sits behind the 人生ゲーム tagline. Expected: muted glass text stays at 4.5:1 or above. Test: Task 1.1 checks every glass ink against a pure white backdrop.
2. **Canvas renderer.** Phaser.AUTO falls back to Canvas, where filters don't exist. Expected: the plates draw without blur and nothing throws. Test: Task 1.3, `addBackdropBlur` returns `null` for a Canvas renderer.
3. **Back and forth between scenes.** Menu → Ranking → Menu → Friends, quickly. Expected: no stale async result draws into a stopped scene, and taps on hidden plates do nothing. Test: Task 2.2 and Task 6.2, a load that resolves after `shutdown` draws nothing.
4. **Ranking fetch fails.** Expected: the sheet says `ランキングを取得できませんでした` and offers `もういちど よみこむ`. Test: Task 2.2.
5. **Friends with no profile or no name.** `ensureProfileOnline` has never been called by the client, and a new player has no saved name. Expected: opening Friends creates the profile (name falls back to `ゲスト`) and shows the code; a failure shows an error with a retry. Test: Task 6.1.

---

## Step 1 (PR 1): Sheet kit

### Task 1.1: Surface tokens

**Files:**
- Create: `src/ui/sheet/surface.ts`
- Test: `src/__tests__/sheetSurface.test.ts`

**Interfaces:**
- Produces: `type SurfaceName = 'glass' | 'paper'`; `interface Surface { fill: number; alpha: number; ink: string; mute: string; line: number; lineAlpha: number }`; `SURFACES: Record<SurfaceName, Surface>`; `PRIMARY: { fill: number; ink: string }`; `RADIUS = 12`.

- [ ] **Step 1: Write the failing tests.** `glass ink and muted ink pass 4.5:1 over a pure white backdrop` (use `over(packedToRgb(fill), alpha, [255,255,255])` and `contrast` from `src/__tests__/support/contrast.ts`); `paper ink and muted ink pass 4.5:1 on the paper fill`; `the primary label passes 4.5:1 on the primary fill`; `dividers reach 1.2:1 or more against their surface` so rows stay readable as separate.
- [ ] **Step 2: Run `pnpm vitest run src/__tests__/sheetSurface.test.ts`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement `src/ui/sheet/surface.ts`** with the Global Constraints values.
- [ ] **Step 4: Run the test.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): sheet surface tokens for glass and paper`.

### Task 1.2: Plate, sheet, row, back link and button

**Files:**
- Create: `src/ui/sheet/shapes.ts` (`drawSurface`, `drawDivider`, `drawChevron` on a narrow pen interface that `Phaser.GameObjects.Graphics` satisfies), `src/ui/sheet/layout.ts` (`sheetFrame`, `rowDividers`, `buttonLook`), `src/ui/sheet/hit.ts` (`setHitLive`), and the Phaser glue `src/ui/sheet/plate.ts`, `src/ui/sheet/sheet.ts`, `src/ui/sheet/controls.ts`, `src/ui/sheet/text.ts`
- Test: `src/__tests__/sheetKit.test.ts` (pure functions and pen fakes; the glue is checked by the harness `kit` shots, as the repo does for `makeButton`)

**Interfaces:**
- Consumes: Task 1.1.
- Produces:
  - `buildPlate(scene, rect: Rect, surface: SurfaceName, onTap): Plate` where `Plate { container; setLive(live: boolean): void }`; press feedback is alpha 0.85 while held.
  - `buildSheet(scene, top: number, surface): Sheet` where `Sheet { container; frame: { rect; left; right }; surface }`, drawn from `top` to `HEIGHT` with only the top corners rounded, content inset 24.
  - `addBackLink(scene, sheet, y, label, onTap)`, `addHeading(scene, sheet, y, label)`, `addRow(scene, sheet, { y, height, label, detail?, value?, divider, onTap? })`, `addButton(scene, sheet, { y, label, kind: 'primary' | 'secondary' | 'text', onTap }): SheetButton` with height `BUTTON_HEIGHT = 52`.
  - `sheetText(scene, x, y, text, size: TypeStep, color)` and `repaintWhenLoaded(texts, isCurrent)`.

- [ ] **Step 1: Write the failing tests.** `drawSurface fills with the surface colour and alpha`; `squares the bottom corners of a sheet`; `drawDivider draws a one-pixel rule in the surface line colour`; `drawChevron points right for a row and left for a back link`; `sheetFrame spans the canvas width and reaches the bottom edge`; `rowDividers rules between rows but not after the last one`; `buttonLook`: primary uses `PRIMARY`, secondary is an outline with no fill labelled in surface ink, text is the label alone in muted ink; `setHitLive` drops input when dead and restores it with a hand cursor.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): plate, sheet, row and button for the sheet kit`.

### Task 1.3: Static backdrop blur and reduced-motion entrance

**Files:**
- Create: `src/ui/sheet/blur.ts`, `src/ui/sheet/entrance.ts`
- Test: `src/__tests__/sheetBlur.test.ts`, `src/__tests__/sheetEntrance.test.ts`

**Interfaces:**
- Produces: `addBackdropBlur(scene, { artKey: string; shapes: Rect[]; webgl: boolean }): Image[]` (empty when the renderer isn't WebGL or the art texture is missing); `fadeIn(scene, targets, { delay: number }, reducedMotion: () => boolean): void`.

- [ ] **Step 1: Write the failing tests.** `draws nothing on a renderer without filters`; `crops each copy to its shape in the art's own pixels`; `blurs each copy once`; `fadeIn leaves everything at rest with no tween when reduced motion is on`; `fadeIn fades in from transparent otherwise`.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): static backdrop blur and reduced-motion entrance`.

### Task 1.4: Harness scenario for the kit, and this plan

**Files:**
- Create: `tools/harness/KitScene.ts` (harness only: title art, two plates, a sheet with a back link, heading, rows and the three button kinds; glass on `kit`, paper on `kit-paper`)
- Modify: `tools/harness/scenarioNames.ts` (split `ROOM_SCENARIOS` from screen scenarios, add `'kit'` and `'kit-paper'`, `isRoomScenario`), `tools/harness/scenarios.ts` and `fakeFirebase.ts` (room builders take `RoomScenario`), `tools/harness/harness.ts` (register every scene without autostart and start only the requested one, so two scenes never load the same texture key at boot), `src/__tests__/harnessScenarios.test.ts`
- Add: `docs/superpowers/plans/2026-12-28-aoharu-paper-glass-redesign.md`

- [ ] **Step 1: Failing test.** `parseScenarioName('kit')` returns `'kit'`; `isRoomScenario('kit')` is false.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement** the scenario and the scene.
- [ ] **Step 4: Run it, then `pnpm shots`.** Expected: PASS, `shots/kit.png` written.
- [ ] **Step 5: Commit** `test(harness): kit scenario` and `docs: paper and glass redesign plan`.

---

## Step 2 (PR 2): Top page and ranking

### Task 2.1: Top page on plates

**Files:**
- Create: `src/ui/titleArt.ts` (`drawTitleArt(scene): void`, moved from `MenuScene.drawSky`, without the scrim at `src/scenes/MenuScene.ts:88-91`), `src/ui/menuPlates.ts` (layout values)
- Modify: `src/scenes/MenuScene.ts` (whole file), `src/ui/menuLayout.ts`, `src/ui/menuStyle.ts`
- Delete: `src/ui/menuRanking.ts`, `src/__tests__/menuBoards.test.ts`, and the accordion parts of `src/__tests__/menuLayout.test.ts`
- Test: `src/__tests__/menuPlates.test.ts`

**Interfaces:**
- Produces: `menuPlateLayout(gameCount: number): { games: Rect[]; links: Rect[] }` with plate height 80, link height 64, gap 12, side margin 20, bottom margin 28, three links per row; `MENU_LINKS` with `{ label: 'ランキング', scene: 'Ranking' }` and `{ label: 'アイデアをおくる', href: '/survey.html' }` (ともだち is added in step 6, so no dead link ships).

- [ ] **Step 1: Failing tests.** `plates stack up from 28px above the bottom`; `one game row when 人生ゲーム is hidden, two in debug`; `links share one row in equal widths`; `the link row clears the home indicator on 800–852px tall phones` (port the check in `menuLayout.test.ts`).
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** MenuScene with `buildPlate`, `addBackdropBlur` under each plate, `fadeIn` with `reducedMotionReader(window)`, the 開発中 tag in muted ink, and the chevron as a text glyph `›` in muted ink.
- [ ] **Step 4: Run tests, `pnpm shots`, and the contrast script.** Expected: PASS; every text at 4.5:1 or above with blur on and off.
- [ ] **Step 5: Commit** `feat(menu): game and link plates on the title art`.

### Task 2.2: RankingScene on a glass sheet

**Files:**
- Create: `src/scenes/RankingScene.ts`, `src/core/rankingView.ts`
- Modify: `src/main.ts:43` and `tools/harness/harness.ts` (register the scene), `tools/harness/scenarioNames.ts` (`'menu'`, `'ranking'`), `src/ui/rankingList.ts` only if its row builder needs the surface colours
- Test: `src/__tests__/rankingView.test.ts`, `src/__tests__/rankingScene.test.ts`

**Interfaces:**
- Consumes: `fetchTop(gameKey)` (`src/firebase.ts:58`), `RankingList` (`src/ui/rankingList.ts`), the kit.
- Produces: `rankingView(state: 'loading' | 'failed' | Entry[]): { rows: { rank: string; name: string; score: string }[]; status: string | null; retry: boolean }`.

- [ ] **Step 1: Failing tests.** `five placeholder rows while loading`; `failed shows ランキングを取得できませんでした with a retry`; `an empty board shows まだ だれも とうろくしていません`; `a load that resolves after shutdown draws nothing`; `メニュー goes back to Menu`; `青鳥であそぶ starts Bird`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Sheet top 420, heading `青鳥 トップ5`, five rows, primary `青鳥であそぶ`.
- [ ] **Step 4: Run tests, shots for menu and ranking, contrast script.** Expected: PASS, every text at 4.5:1 or above.
- [ ] **Step 5: Commit** `feat(ranking): ranking on a glass sheet`.

---

## Step 3 (PR 3): Lobby and room on paper

Start by rebasing and reading what aoharu-p3 merged since `c2da488` (`git log c2da488..origin/main -- src/scenes/LifeLobbyScene.ts src/scenes/LifeRoomScene.ts src/ui/life/lobby* src/ui/life/room*`). If it changed the lobby's sections, pager or offline notice, stop and report before building.

### Task 3.1: Lobby sheet with tabs and a scrolling list

**Files:**
- Modify: `src/scenes/LifeLobbyScene.ts`, `src/ui/life/lobbyLayout.ts`, `src/ui/life/lobbyRows.ts`, `src/ui/life/lobbyOfflineNotice.ts`
- Delete: `src/ui/life/lobbyPager.ts` and its tests; `tools/harness/taps.ts` drops `LOBBY_NEXT_PAGE` and `'lobby-next'` becomes a scroll scenario
- Create: `src/core/lobbyTabs.ts`
- Test: `src/__tests__/lobbyTabs.test.ts`, updates to `lifeLobbyActions.test.ts`

**Interfaces:** `lobbyTabs(rooms: RoomSummary[], mine: string | null, friends: Set<string>): { tab: 'mine' | 'friends' | 'open'; label: string; count: number; rooms: RoomSummary[] }[]`; the default tab is the first with rooms, else `open`.

- [ ] **Step 1: Failing tests.** Counts per tab; the default tab; the offline state disables create and join and keeps retry (#145 behaviour); the list scrolls when rooms overflow and its rows lose input when scrolled out.
- [ ] **Steps 2–5:** fail, implement (paper sheet from y=96, back link `メニュー`, heading `人生ゲーム：へやをえらぶ`, tabs, list, pinned `へやをつくる` primary and `コードではいる` secondary), pass, commit `feat(lobby): paper sheet with tabs and a scrolling list`.

### Task 3.2: Room sheet

**Files:** Modify `src/scenes/LifeRoomScene.ts`, `src/ui/life/roomView.ts`, `src/ui/life/roomLayout.ts`. Test `src/__tests__/lifeRoomLayout.test.ts`, `lifeRoomActions.test.ts`.

- [ ] **Step 1: Failing tests.** Heading `へや <code>`; status line `n/4にん · あと m にん はいれます`; start label `nにんで スタート`; reset is a text button and still follows the reset gate (#143); back link `へやをでる` leaves the room (#142).
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(room): paper sheet with seats, start and quiet reset`.

---

## Step 4 (PR 4): Result and status

### Task 4.1: Result as a paper sheet naming the winner

**Files:** Modify `src/ui/life/panels/result.ts`, `src/ui/life/panels/resultView.ts`, `src/ui/life/panels/ceremony.ts` (anchor only). Test `lifeResultView.test.ts`, `lifeResultPanel.test.ts`.

- [ ] **Step 1: Failing tests.** Heading `<name> が 1位` (ties: `<a> と <b> が 1位`); caption `ゴール · <job>`; badges as `life-icon` sprites; `もういちど あそぶ` primary and `メニューへ` secondary; the ceremony still plays above the sheet (depth).
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(result): paper sheet that names the winner`.

### Task 4.2: Status as a paper sheet

**Files:** Modify `src/ui/life/panels/status.ts`. Test `lifeStatusPanel.test.ts`.

- [ ] **Step 1: Failing test.** The status panel uses the paper surface, rows per player, and closes with a back link; it toggles input with visibility.
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(status): paper sheet`.

---

## Step 5 (PR 5): HUD

Start by reading what aoharu-p3 merged for the stress-limit hint (`git log c2da488..origin/main -- src/ui/life/hud src/ui/life/controls`). Build on its hint; if it took the top bar or the stat area in a different direction, stop and report.

### Task 5.1: Top turn bar and bottom stat sheet

**Files:** Modify `src/ui/life/hud/header.ts`, `src/ui/life/hud/hudView.ts`, `src/ui/life/hud/statCard.ts`, `src/ui/life/layout.ts`, `src/ui/life/controls/controlsView.ts`. Test `lifeHudLayout.test.ts`, `lifeHudView.test.ts`, `lifeControlsView.test.ts`.

- [ ] **Step 1: Failing tests.** The top bar shows whose turn and the stage; pause sits at the right; the bottom paper sheet holds six stats in three columns, `みんなのステータスをみる`, the dice primary and `カード nまい`; effect anchors (`CARD_X`, `CARD_Y` and the board rect) still sit inside the board area; the stress-limit hint keeps its place.
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(hud): turn bar and stat sheet`.

---

## Step 6 (PR 6): Friends

### Task 6.1: Friends data on the client

**Files:** Modify `src/firebase.ts` (add `watchFriends(onChange, onError): () => void`, which awaits `currentUid()`, listens to `users/{uid}/friends` and `users/{uid}/requests`, and reads each friend's `users/{fid}` name, which the rules allow for friends: `firestore.rules:14-18`), `tools/harness/fakeFirebase.ts`. Create `src/core/friendsView.ts`. Test `src/__tests__/friendsView.test.ts`, `src/__tests__/firebaseAuthedCalls.test.ts`.

**Interfaces:** `friendsView(input: { code: string | null; friends: { uid; name }[]; requests: { uid; name }[]; error: string | null }): { heading: string; code: string | null; requests: …; friends: …; notice: string }`. `notice` is `このブラウザのデータをけすと ともだちも きえます` (renewal plan D5).

- [ ] **Step 1: Failing tests.** Opening Friends calls `ensureProfileOnline(loadPlayerName() || 'ゲスト', legacyClientId())` before showing the code; `watchFriends` signs in before subscribing; the heading counts friends (`ともだち nにん`); requests come first with accept and decline; `addFriendOnline` results map to `しんせいしました`, `もう ともだちです`, and errors to `コードが みつかりません` / `じぶんの コードです`.
- [ ] **Steps 2–5:** fail, implement, pass, commit `feat(friends): friend list and requests on the client`.

### Task 6.2: FriendsScene on a glass sheet, and the menu link

**Files:** Create `src/scenes/FriendsScene.ts`, `src/ui/codeInput.ts` (DOM input over the canvas that calls `swallowGameInput`, 8 characters from the friend-code alphabet). Modify `src/main.ts`, `tools/harness/harness.ts`, `tools/harness/scenarioNames.ts` (`'friends'`), `src/ui/menuPlates.ts` (`MENU_LINKS` gets `ともだち` between ランキング and アイデアをおくる). Test `src/__tests__/friendsScene.test.ts`, `src/__tests__/codeInput.test.ts`, `src/__tests__/menuPlates.test.ts`.

- [ ] **Step 1: Failing tests.** The input accepts only the friend-code alphabet and 8 characters; `ともだちにする` stays disabled until 8 are typed; a result that arrives after shutdown draws nothing; the menu shows three links.
- [ ] **Steps 2–5:** fail, implement (sheet top 300, solid white input), pass, run shots and the contrast script (every text at 4.5:1 or above), commit `feat(friends): friends sheet and menu link`.
