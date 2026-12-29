# 人生ゲーム partner name Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status (2026-12-29):** approved by the user on 2026-12-29 with the recommended option for every decision, D1–D9 (§5). The request was "Life game girlfriend random name feature, plan." D1 (gender-neutral names, keeping 恋人) was chosen over the literal "girlfriend". Done with PR 3: PR 1 (Tasks 1–3) merged as #163 `febecd2`, PR 2 (Task 4) as #165 `ec0a9dd`, and PR 3 (Task 5) is #168, the last task. Two layouts differ from the task text, and each PR lists why under Decisions:
- **Task 4:** the stat grid moves down 4 and the label up 4 for every event, instead of the stat row moving 28 only when a line shows.
- **Task 5:** the family line sits under the stats with the job below it. A row with no family line draws the job in its place.

**Goal:** When a player in 人生ゲーム gets a partner, the server gives that partner a random given name. Every player in the room sees the name on the romance events (start, dates, break-up, wedding, baby), on the status sheet and on the result sheet.

**Architecture:** life-core stays the single source of rules. The spin action gets one more server-drawn fraction (`nameDraw`). `spinTurn` uses it to choose a name from a curated pool when a romance event takes a player from `none` to `dating`. The name is stored on `Player.partnerName`, and a copy goes on `TurnLog.partnerName` so a break-up popup can still show who left. Clients only render. Each romance event gets a one-line template (`みずき と つきあうことに`) shown under today's label.

**Tech Stack:** TypeScript 5.9, Phaser 4.3.0, Vitest 4.1.12, Biome 2.5.11, pnpm 11.18.0, firebase-functions 7 (Node 24). No new dependencies.

**Spec:** this document. §1–§3 are the design record and §5 lists the decisions.

**Baseline:** origin/main `9a22007` (#161). All facts below were checked on that commit on 2026-12-29.

## Global Constraints

- No code comments and no lint suppression (user CLAUDE.md). Red/green TDD in every task.
- Every implementer invokes `unslop-code` before writing code and before reporting done. Every UI task invokes `unslop-ui` and shoots before and after with `pnpm shots`.
- No file over 400 lines (`pnpm check:size`). `romance.ts` is 233 lines today, so the pool goes in a new `partnerNames.ts`.
- `pnpm lint`, `pnpm test`, `pnpm run build`, `pnpm knip`, `pnpm --dir functions run build` and `pnpm test:emulator` stay green.
- PRs and commits are in English. Each PR goes through the Codex review loop, then a squash merge.
- Copy is Japanese, short and mostly kana, like the existing labels. Use `TYPE` (13/16/20/28/36/48), at most 4 sizes per screen, and no new colours: names use the existing ink `DAY_INK_CSS`.
- Never touch `src/snow3d`, `src/core/snow` or `SnowScene` (another worker owns them).
- 人生ゲーム stays behind `unreleased` (`src/games.ts:27`). This feature does not change that.

## Review Focus

1. **Two players' partners get the same name in one room.** Expected: never while both are current partners. Test: Task 1 `drawPartnerName` excludes `taken`.
2. **A partner's name equals a player's name** (a player named そら dating "そら"). Expected: never. Test: Task 1 excludes player names from the pool.
3. **A room in progress from before the deploy**: a `dating` player has no `partnerName`. Expected: the room still parses, the popup shows today's label with no name line, and the next romance event gives the partner a name. Test: Task 2 `legacy dating player gets a name on the next romance event`; Task 3 `parseHostedRoom keeps a player without partnerName`.
4. **Break-up popup after the name is cleared.** Expected: the popup still says `みずき とわかれた`, because the name comes from the log, not the player. Test: Task 2 `break-up log carries the old name`.
5. **Longest player name plus partner on the status sheet** (`status-long`, `ながいなまえのあおい（あなた）`). Expected: nothing is clipped or overlaps. Test: Task 5 `status-long` shot, plus a `fitStatusName` test where the family line no longer shares the name line's width.

---

## 0. Current state (origin/main 9a22007)

| Fact | Source |
|---|---|
| Partner state is `'none' \| 'dating' \| 'married'`. There is no name anywhere. | `packages/life-core/src/romance.ts:4-6`, `state.ts:23-38` |
| 16 romance events across 5 stages. Only `requires: 'none'` events start a partner. | `romance.ts:22-178` |
| A spin gets `roll` and one `draw` from the server. `draw` picks the event **and** the card. | `hostedActions.ts:79`, `actions/spin.ts:32-34,85-89` |
| The server's randomness is `crypto.getRandomValues` fractions passed in as `env.random`. | `functions/src/random.ts:5-7`, `lifeAction.ts:29` |
| Rooms are Firestore docs written only by `lifeAction` (`allow write: if false`). | `firestore.rules:26-29` |
| Stored players are validated field by field. Optional fields use `absentOr`. | `parse.ts:64-66,101-108` |
| The game never asks for gender. Player names are free text and the harness uses kana names (あおい, はると, さくら, ゆう). | `grep 性別\|gender\|彼女\|彼氏` returns nothing; `tools/harness/scenarios.ts:27-32` |
| The event popup shows one label line. The romance label is `初めての恋人`, with an empty band under the stat row. | screenshot §2, `src/ui/life/panels/event.ts:94-106` |
| Status rows put the family badges (heart, ring, baby ×n) after the name on the name line. With the longest name they already reach the right edge. | `status.ts:52-71`, `status-long` shot |
| Result rows put family badges and then award badges on a second line. | `resultView.ts:26-34`, `result.ts:41-43` |
| Fonts are preloaded subsets. Romance labels join the subset through `ROMANCE_GLYPHS`, and a test fails on a missing glyph. | `romance.ts:215-221`, `src/main.ts:72`, `src/__tests__/lifeRomance.test.ts:199-203` |

## 1. Copy: where the name appears

The label stays as it is today. A second line (TYPE.body, ink) is added under it. Both the roller's popup (`あなたのイベント`) and the watchers' popup (`はるとのイベント`) show the same line, because both read it from `state.last`. `{n}` is the partner name.

| Stage | Today's label | New line |
|---|---|---|
| 高校1年 | 初めての恋人 | {n} と つきあうことに |
| | はじめてのデート | {n} と はじめてのデート |
| | 初恋やぶれる | {n} に ふられた |
| 高校2年 | 運命の出会い | {n} と であった |
| | 文化祭をふたりで | {n} と 文化祭をまわった |
| | 大失恋 | {n} に ふられた |
| 高校3年 | 卒業式で告白される | {n} に 告白された |
| | いっしょに勉強する | {n} と いっしょに勉強 |
| | 受験前に破局 | {n} と わかれた |
| 大学 | キャンパスで恋におちる | {n} と 恋におちた |
| | デートがうまくいく | {n} と のデート、大成功 |
| | 大失恋する | {n} に ふられた |
| 社会人 | 運命の人に出会う | {n} と であった |
| | プロポーズ成功、結婚！ | {n} と 結婚！ |
| | 赤ちゃんが生まれる | {n} との 赤ちゃん |
| | 破局してしまう | {n} と わかれた |

Not shown: the bottom HUD stat card, the board pawns and the turn header. Each is already full, and a name there adds nothing the popup and the sheets do not already show.

## 2. Screens

`pnpm shots` from origin/main `9a22007` (420×912 at 2×). The as-is romance popup comes from a throwaway local change to the harness `event` scenario, which looked for a romance draw instead of any event. The change was reverted and is not committed. To-be images are HTML overlays on these shots (see the HTML plan page), not renders.

- Event popup: name line between the label and the stat row. The stat row moves down into the empty band, so the panel keeps its size.
- Status sheet: the family badges move off the name line to a third line with the name: `◯ ひなた 👶×2`. The name line gets its full width back for long names. `ROW_HEIGHT` goes from 104 to 128, so 4 rows end at y=720 of 912.
- Result sheet: the name goes after the partner icon on the badge line: `♥ みずき ✨🎨⭐`.

## 3. State and server

```ts
interface Player { ...; partnerName: string | null }
interface TurnLog { ...; partnerName?: string }
type LifeAction = ... | { type: 'spin'; roll: number; draw: number; nameDraw: number }
```

- Rules for drawing a name, in `spinTurn` when the landing has a romance event:
  - `sets === 'dating'` and the player has no current name: draw `drawPartnerName(nameDraw, taken)`. This covers `none → dating`, and also legacy partners who are `dating` or `married` with no name.
  - `sets === 'none'` (break-up): `partnerName: null`. The log keeps the old name.
  - Otherwise the current name stays.
- `taken` = the current `partnerName` of every other player plus every player's `name`.
- `nameDraw` is a separate fraction because `draw` already chooses the event. Reusing it would tie names to event index. For example, a romance event at the end of a mixed tier pool only fires when `draw` is high, so it would only ever get names from the end of the pool.
- `hostedActions.played` passes `nameDraw: random()`. The client still sends only `{ type: 'spin' }` (`roomAction.ts:6`), so a client cannot choose or forge a name.
- Parse: `absentOr(p.partnerName, v => v === null || isPartnerName(v))` and `absentOr(l.partnerName, isPartnerName)`. `isPartnerName` checks the shape (1–6 chars, hiragana only), not pool membership. Rooms live 24 h (`lifeAction.ts:8`), and a later pool edit must not make a live room unreadable.
- Firestore rules: no change (clients cannot write rooms). Database rules: no change (rooms are not in RTDB).
- Migration: none. Old docs parse because the field is optional, and legacy partners get a name lazily (rule above).

## 4. Tasks (3 PRs)

| PR | Tasks | Size |
|---|---|---|
| 1 `life-core: partner names drawn on the server` | 1, 2, 3 | ~150 lines prod, ~200 test |
| 2 `人生ゲーム: name line on romance popups` | 4 | ~60 prod, ~80 test, shots |
| 3 `人生ゲーム: partner name on status and result sheets` | 5 | ~80 prod, ~80 test, shots |

PR 1 ships invisible data. PRs 2 and 3 do not depend on each other.

### Task 1: Name pool and draw

**Files:**
- Create: `packages/life-core/src/partnerNames.ts`
- Modify: `packages/life-core/src/index.ts` (export)
- Test: `src/__tests__/lifePartnerNames.test.ts`

**Interfaces:**
- Produces: `PARTNER_NAMES: readonly string[]` (32 names, §5 D2), `drawPartnerName(draw: number, taken: readonly string[]): string`, `isPartnerName(value: unknown): value is string`

- [ ] **Step 1: Write failing tests**

```ts
it('has 32 unique hiragana names of 2 or 3 kana', () => {
  expect(new Set(PARTNER_NAMES).size).toBe(32);
  for (const n of PARTNER_NAMES) expect(n).toMatch(/^[ぁ-ゖー]{2,3}$/);
});
it('spreads draws over the whole pool', () => {
  expect(drawPartnerName(0, [])).toBe(PARTNER_NAMES[0]);
  expect(drawPartnerName(0.999999, [])).toBe(PARTNER_NAMES[31]);
});
it('never returns a taken name', () => {
  const taken = PARTNER_NAMES.slice(0, 31);
  expect(drawPartnerName(0, taken)).toBe(PARTNER_NAMES[31]);
});
it('accepts kana of 1-6 chars and rejects anything else', () => {
  expect(isPartnerName('みずき')).toBe(true);
  for (const bad of ['', 'Mizuki', '美月', 'あ'.repeat(7), 3, null]) expect(isPartnerName(bad)).toBe(false);
});
```

- [ ] **Step 2:** `pnpm test src/__tests__/lifePartnerNames.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement. Filter the pool by `taken`, then index with `Math.min(len-1, Math.floor(draw*len))`, the same as `pick` in `spin.ts:32`. If `taken` covers the whole pool, return from the unfiltered pool. That cannot happen with 4 players and 32 names, and the test pins it.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit.

### Task 2: Spin draws, keeps and clears the name

**Files:**
- Modify: `packages/life-core/src/state.ts` (Player, TurnLog, LifeAction, `createLife` sets `partnerName: null`), `actions/spin.ts` (`moveTo`, `spinLog`), `hostedActions.ts:79`, `romance.ts` (templates, glyphs)
- Modify every `{ type: 'spin', roll, draw }` call site (67 in 28 files, mostly tests and `tools/harness/scenarios.ts:60`) to pass `nameDraw`
- Test: `src/__tests__/lifeStatePartnerName.test.ts`, `src/__tests__/lifeRomance.test.ts`

**Interfaces:**
- Consumes: Task 1
- Produces: `Player.partnerName`, `TurnLog.partnerName`, `romanceLine(label: string, name: string): string | null`, `ROMANCE_GLYPHS` now including `PARTNER_NAMES` and the templates

- [ ] **Step 1: Write failing tests** (build states with `src/__tests__/support/lifeBuilders.ts`; pick draws that land the named event, per memory note "merged pools shift draw indices": assert on `last.event.label`):
  - `none → dating sets partnerName from nameDraw and copies it to the log`
  - `a date keeps the name`; `a wedding keeps the name`; `a baby log carries the name`
  - `break-up clears partnerName and the log carries the old name`
  - `a new partner after a break-up gets a fresh draw`
  - `two players never hold the same partner name` (player 1 holds `PARTNER_NAMES[0]`, player 0 draws `nameDraw: 0` and gets `[1]`)
  - `a partner name never equals a player's name` (a player is named `PARTNER_NAMES[0]`)
  - `legacy dating player gets a name on the next romance event` (`partnerName` absent)
  - `romanceLine('初めての恋人', 'みずき') === 'みずき と つきあうことに'`, and `null` for a non-romance label. Cover all 16 with `it.each` over the §1 table.
  - Extend the existing `ROMANCE_GLYPHS` test to every char of every template and every name.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Keep the templates next to each `RomanceEvent` as `line: string` containing `{n}`. `romanceLine` replaces `{n}`. A `partnerName` decision helper `nextPartnerName(player, romance, nameDraw, taken): string | null | undefined` lives in `spin.ts` and keeps `moveTo` under 40 lines.
- [ ] **Step 4:** `pnpm test`, `pnpm lint`, `pnpm --dir functions run build` → PASS. **Step 5:** Commit.

### Task 3: Parse and server

**Files:**
- Modify: `packages/life-core/src/parse.ts:101-108` and `hasValidMove`
- Test: `src/__tests__/lifeParseFields.test.ts`, `functions/src/__tests__/lifeActionTurns.test.ts`, `functions/src/__tests__/lifeAction.emulator.ts`

- [ ] **Step 1: Failing tests:**
  - parse keeps `partnerName: 'みずき'`, `null` and absent. It rejects `''`, `'Mizuki'` and `42`. Log `partnerName` likewise.
  - `lifeActionTurns`: with `randomFraction` queued through the existing mock in `functions/src/__tests__/lifeActionHarness.ts:19-23` (roll, draw, then name), a spin that starts a romance stores `partnerName` on the room doc and returns it to a second member's read.
  - emulator: a stored doc without any `partnerName` (seeded through the emulator REST API) still takes a spin, and a stored name survives a spin. Client writes to `rooms` are already refused by `rules/__tests__/firestore.rules.emulator.ts` ("keeps every client write off a room"), and the rules do not change.
- [ ] **Step 2:** `pnpm test` and `pnpm test:emulator` → FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit, open PR 1.

### Task 4: Name line on the event popup

**Files:**
- Modify: `src/ui/life/table/eventReveal.ts:27` (view gets `line: string | null` from `romanceLine(log.event.label, log.partnerName)`), `src/ui/life/panels/event.ts` (a `name` text at TYPE.body between label y=-62 and the stat row; the stat row moves down 28 when the line shows)
- Add harness scenarios to `tools/harness/scenarioNames.ts` / `scenarios.ts`: `romance` (my turn, 初めての恋人), `romance-watch` (はると's turn), `breakup`
- Test: `src/__tests__/lifeEventPanel.test.ts`, `src/__tests__/harnessScenarios.test.ts`

- [ ] Steps: failing tests for `showLanding({ ..., line: 'みずき と つきあうことに' })` showing the line and moving the stats, and `line: null` keeping today's layout → implement → `pnpm shots` before and after → unslop-ui checklist → commit, PR 2 with shots in the body.

### Task 5: Status and result sheets

**Files:**
- Modify: `src/ui/life/badges.ts` (`Badge` gets `label?: string`; `familyBadges(partner, children, name)` puts the name on the partner badge), `src/ui/life/badgeStrip.ts:70-73` (render `label` in the slot that renders `×count`), `src/ui/life/panels/status.ts` (badges move to a third line; `ROW_HEIGHT` 104 → 128), `src/ui/life/panels/resultView.ts:31`
- Test: `src/__tests__/lifeBadges.test.ts`, `lifeBadgeStrip.test.ts`, `lifeStatusPanel.test.ts`, `lifeResultView.test.ts`

- [ ] Steps: failing tests (`familyBadges('dating', 0, 'みずき')` → `[{ texture: heart, count: 1, label: 'みずき' }]`; no label when the name is null; status row view puts badges on line 3; `fitStatusName` with the longest name no longer reserves badge width) → implement → shots of `status`, `status-long`, `result`, `result-long` before and after → commit, PR 3.

## 5. Decisions (recommended option first)

| # | Decision | Recommended | Why | Trade-off | Other options |
|---|---|---|---|---|---|
| D1 | Who the partner is | **Gender-neutral names; keep the existing word 恋人** | The game never asks gender, and player names are kana that fit anyone. Neutral names fit every player without a new question, and today's labels already say 恋人, not 彼女. | Not literally "girlfriend". Fewer names to choose from, and less of a 彼女 flavour. | **B: always a girlfriend** (female names). This is the literal request and a one-constant swap, but it assumes every player wants a girlfriend. **C: the player picks 彼女 / 彼氏 / おまかせ when taking a seat.** This adds lobby UI, a stored field and a third pool, about +1 PR. |
| D2 | Pool | **32 hiragana given names, 2–3 kana, no surname, no honorific** | The kana style matches the player names. A given name alone does not point to a real person. 32 is 8× the most current partners a room can have (4). | Names repeat across games. | 16 (repeats feel cheap) or 64 (more curation, no gain). Kanji (reading ambiguity, more glyphs). With `さん` (sounds distant) or `ちゃん/くん` (gendered). |
| D3 | Curation | **Common unisex names; no name tied to one celebrity or famous character; a human reads the list once in PR 1; template + name read aloud for every pair** | Fixed templates mean the only combinations are name × 16 lines, which is easy to check by hand. | Some judgment is subjective. | — |
| D4 | New partner after a break-up | **New draw; repeats allowed except names held right now** | Simple, and a repeat is a 1-in-32-ish coincidence. | You could date "みずき" twice. | Exclude your own exes (needs a history field). |
| D5 | Reroll or edit | **Neither** | No free text means no moderation, and the name stays the server's. | No player expression. | One reroll per partner (+1 action, +state). Free text (needs filtering in a shared room; rejected). |
| D6 | Randomness | **New `nameDraw` fraction from the server's `random()`** | It is independent of the event pick (§3). This is the pattern `exam` and `buy` already use. | 67 call sites change (mechanical). | Derive from `draw` (correlated, rejected). Hash of seq (predictable, rejected). |
| D7 | Validation | **Shape check (hiragana, 1–6)** | A pool edit cannot break a live room. Forgery is impossible anyway (server-only writes). | A doc edited by hand could hold a non-pool kana name. | Pool membership (stricter, but brittle across pool edits). |
| D8 | Legacy rooms | **Lazy: a nameless partner gets a name at the next romance event; until then, today's text** | No migration job, and rooms expire in 24 h. | The first named line might be a break-up. | Fill in on read (the client would invent names, rejected). |
| D9 | Status layout | **Family badges + name move to a third line** | The longest name already fills the name line (`status-long`). | Taller rows (4 rows still end at y=720/912). | Name on the name line (clips long names). |

**Proposed pool (D1 = A, D2):** あおい あきら あさひ いずみ いつき かおる けい しのぶ そら たまき ちあき ちひろ つかさ つばさ なお なぎさ なつき のぞみ はる ひかる ひなた ひびき ひろみ まこと まひろ みずき みつき ゆう ゆうき りつ るい れい. あおい and ゆう are also harness player names, so the `taken` rule excludes them in those rooms. The list has been checked only by me. A person should read it before PR 1 merges (D3).

## 6. Risks, out of scope, unverified

- **Risk:** the 67 call-site change touches tests that pick draws for merged romance pools. Only `nameDraw` is added, and `draw` values do not change, so event picks stay the same.
- **Risk:** a template reads oddly with a 2-kana name (`はる と`). The spaces around と are deliberate, matching `TIE_JOIN = ' と '` (`resultView.ts:44`).
- **Out of scope:** partner portraits, a partner pawn on the board, gender questions (unless D1 = C), the partner name in leaderboards or saved runs (Life results are not stored today), and other games.
- **Not verified:** how the watcher's popup (`はるとのイベント`) looks with the line; there is no harness scenario yet (Task 4 adds one). Mockups use the system rounded font, not the game's Zen Maru Gothic subset. Real phone widths below 420 were not shot (the canvas scales as a whole).
