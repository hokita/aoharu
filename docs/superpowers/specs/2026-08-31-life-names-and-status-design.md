# 人生ゲーム Names, Status and Whose-Event — Design Spec

## Summary

Three changes to the existing four-player 人生ゲーム, all of them about
answering "who is who" at a glance:

1. **Players type a name before the match.** Tapping a free seat in the lobby
   opens the existing name modal; the name is stored in the room, shown in the
   seat row, and becomes that player's name for the match. P1–P4 stop being
   names and become seat labels.
2. **Anyone can see everyone's stats.** A ステータス button on the board opens
   a panel listing every player's six stats, so a player can compare rather
   than guess.
3. **The event popup says whose event it is.** A header line —
   `あなたのイベント` or `さくら のイベント` — above the icon, tinted with
   that player's colour.

Underneath all three: **a colour belongs to a seat, permanently.** Today
`TOKEN_COLORS` is indexed by *player index*, so a P1 + P3 room draws P3 in
green — the colour a player sees in the lobby is not the colour they get on
the board. Keying colour by seat makes P1 orange, P2 green, P3 blue and P4 red
everywhere: lobby row, token, status panel, popup header, result row.

The game stays unreleased, reachable only with `?debug=true`.

## Decisions

Settled during brainstorming; each closes off a larger design a reader might
otherwise expect.

| Decision | Choice | Consequence |
|---|---|---|
| Where names live | `names: (string \| null)[]`, parallel to `seats` | Every existing seat helper and its tests survive untouched |
| When a name is asked for | On tapping a free seat | No separate "set your name" step; cancelling claims nothing |
| Name is required | Yes — no name, no claim | `SEAT_LABELS` survives only as a fallback for a malformed room |
| Seeing others' stats | A button opening a full panel | Nothing permanent added to a layout with ~50px to spare |
| Colour key | Seat, not player index | Lobby colour and board colour finally agree |
| Whose-event | A header on the popup | The banner underneath is covered while the popup is open |

## Architecture

Holds to the repo's layer rule: `src/core/` is pure TypeScript with no Phaser
and no Firebase imports and full unit-test coverage; `src/scenes/` is glue;
`src/firebase.ts` is the only file that touches the SDK.

**New:**

- **`src/ui/playerColors.ts`** — the four seat colours, in Phaser and CSS
  form. Presentation, so it lives in `ui/` rather than `core/life/`, and both
  scenes import it.

**Modified:**

- **`src/core/life/room.ts`** — `names` on `Room`; `claimSeat` takes a name;
  `releaseSeat` clears it; `startMatch` names players from it; new `nameAt`
  and `seatOfPlayer`.
- **`src/core/life/board.ts`** — new fixed strings in `UI_TEXT` only.
- **`src/ui/nameInput.ts`** — `promptName` gains an optional label and initial
  value.
- **`src/ui/fontReady.ts`** — a `repaintText` helper (see *Fonts*).
- **`src/scenes/LifeLobbyScene.ts`** — name prompt, name in each row, seat
  colours.
- **`src/scenes/LifeScene.ts`** — status panel and its button, popup header,
  seat-keyed token colours.
- **`firestore.rules`** — `names` added to the `rooms/life` shape.

**Unchanged, and deliberately so:** `src/core/life/state.ts` and
`src/core/life/stats.ts`. `createLife` already takes arbitrary names; nothing
about a name being typed rather than generated reaches the reducer. Their
existing tests must stay green untouched.

## Data Model

```ts
export interface Room {
  phase: 'lobby' | 'playing';
  seats: (string | null)[];        // length 4: clientId per seat
  names: (string | null)[];        // length 4: name per seat, parallel to seats
  owners: string[];                // parallel to state.players
  state: LifeState | null;
  version: number;
}
```

`names[seat]` is the name typed by whoever holds `seats[seat]`. The two arrays
move together: claiming writes both, releasing clears both, and `resetRoom`
starts from a fresh `createRoom()` (carrying `version` forward, as before).

**Why parallel arrays rather than `seats: {clientId, name}[]`.** The rules can
bound a list's length but cannot inspect its elements, so the object form buys
no extra validation — while `seatOf`'s `indexOf`, `claimSeat`'s `map`,
`canStart`, and the whole of `lifeRoom.test.ts` would all have to change. The
seam pays nothing and costs a rewrite.

**Seats survive the match.** `startMatch` spreads `...room`, so `seats` and
`names` are still there while `phase === 'playing'`. That is what makes
`seatOfPlayer` derivable with no new field.

### Pure transitions — `src/core/life/room.ts`

```ts
claimSeat(room, seat, clientId, name): Room
```
Unchanged except that it writes `names[seat] = name` and clears the name of
any seat the same client is released from (a client holds at most one seat).
Same total-function contract as today: it returns the room unchanged when the
action does not apply.

```ts
releaseSeat(room, clientId): Room
```
Clears `names` wherever it clears `seats`.

```ts
startMatch(room): Room
```
Names players from `names` rather than `SEAT_LABELS`:
`createLife(claimed.map((e) => nameAt(room, e.seat) ?? SEAT_LABELS[e.seat]))`.
The fallback is not dead code: a legacy document written before this change,
or a hand-edited one, must degrade to `P3` rather than produce a player the
board cannot draw.

```ts
nameAt(room, seat): string | null
```
Total and defensive, in the spirit of `isRenderable`: returns `null` unless
`room.names` is an array and the entry is a non-empty string, and clamps what
it returns to `MAX_TEXT_LENGTH` — room.ts's own bound, the same one
`isRenderable` already puts on `player.name`, applied through
`trimToCodePoints` so a surrogate pair is never split. The modal's own
`sanitizeName` stops at ten code points, so this bound only ever binds on a
name that did not come from the modal. This matters because `names` is
lobby data that `isRenderable` never inspects — it validates `state.players`,
which does not exist yet in the lobby — so the seat row would otherwise draw
whatever a rule-legal write put there.

```ts
seatOfPlayer(room, playerIndex): number | null
```
`room.seats.indexOf(room.owners[playerIndex])`, returning `null` for `-1`.
Every colour lookup on the board goes through it. It returns `null` rather
than throwing when `owners` and `seats` disagree; callers fall back to the
player index, so a malformed room draws in the wrong colour instead of
crashing.

### Security rules

`firestore.rules` adds `names` to both `hasOnly` and `hasAll`, plus
`request.resource.data.names is list && request.resource.data.names.size() == 4`
— the same bound `seats` already gets, and the same limit: the rules cannot
look inside the list, which is why `nameAt` exists.

**This is a breaking write change.** After deploy, the previously-deployed
client's writes are rejected for missing `names`. A lobby in flight at deploy
time needs a reload; a stored document from before the change still *reads*
fine, because every read path (`nameAt`, `startMatch`'s fallback) is total.
For a four-friend unreleased game this is the right trade against carrying a
compatibility branch in the rules.

## Colours — `src/ui/playerColors.ts`

```ts
export const PLAYER_COLORS = [0xffb347, 0x7ddf8f, 0x8fc7ff, 0xff8a8a];
export const PLAYER_COLORS_CSS = ['#ffb347', '#7ddf8f', '#8fc7ff', '#ff8a8a'];
```

The same four values `LifeScene.TOKEN_COLORS` holds today, moved out and
re-keyed **by seat**. Both forms are needed because Phaser wants a number for
a shape's fill and a CSS string for text colour.

Used by:

- **Lobby** — the `P1`–`P4` label in each seat row.
- **Board tokens** — set in `syncTokens` from
  `PLAYER_COLORS[seatOfPlayer(room, i) ?? i]`, not at construction time, since
  the seat is not known until a room arrives.
- **Status panel** — each player's name line.
- **Event popup** — the whose-event header.
- **Result rows** — each ranked name.

## Screens

### `LifeLobbyScene` (modified)

Each seat row becomes: `P1` in that seat's colour · the claimed name (or
nothing) · 空 / あなた / 使用中.

Tapping a free seat opens `promptName({ label: 'なまえを入力', value: <last
name> })`. Resolving with a name claims the seat with it; cancelling does
nothing at all. Tapping your own seat still releases it, with no prompt. The
last name entered is remembered in `localStorage` (`aoharu:life:name`) and
offered as the field's initial value, guarded like `core/clientId.ts` guards
its own storage — Safari private mode throws on write, and losing the
convenience costs a player one retype.

**The prompt is async, and the room moves while it is open.** Two guards:

- The claim is built from `this.room` *as it is when the prompt resolves*, not
  from a room captured before it opened — otherwise the commit's version guard
  rejects it and the player's claim vanishes with no explanation.
- A `generation` counter, bumped once per `create()`, is captured before the
  `await` and compared after — the idiom `LifeScene` already uses. Phaser
  reuses the scene instance across `scene.start`, so `leaving` alone reads
  `false` for a resolve that belongs to a previous visit.

If the seat was taken while the modal was open, the claim is simply dropped:
`claimSeat` already returns the room unchanged for an occupied seat, and the
next snapshot shows the player what happened.

### `LifeScene` (modified)

**ステータス button** at `y ≈ 756` — the free band between the board's bottom
edge (`704`) and the ルーレット button (`802`). It needs no network, so it
stays live offline like メニューへ. It sits *outside* both popups, so it joins
`boardResetButton` in `refreshBoardReset` (renamed `refreshBoardButtons`):
without that, a tap in that band reaches straight through a popup's dim layer.
The status panel itself counts as covering, so the method's `covered` test
grows a third term.

**Status panel** — a container in the same shape as the result panel: a dim
rectangle, a panel, a title, four blocks, and とじる. One block per seat, built
once and hidden when unused (like `resultRows`):

```
    ステータス

▶ ひろ（あなた）          ← name, in that player's seat colour
  お金 120  賢さ 5  美容 2
  芸術 0  運動 3  ストレス 4

  さくら
  お金 80  賢さ 2  美容 6
  芸術 1  運動 0  ストレス 9
  ...
        とじる
```

`▶` marks whoever's turn it is; `（あなた）` marks your own row. Stats are
drawn three to a line in `STAT_KEYS` order, the same iteration the HUD and the
result panel use, so a seventh stat could never be added and go undrawn here.

It reads `this.state` — the trailing snapshot currently on screen — not
`this.room`, matching `renderStats`'s reasoning: during a queued replay the
two are different documents, and mixing them is what let the banner and the
name contradict each other. While the panel is visible, `renderStats` also
refreshes it, so a turn animating underneath cannot leave it stale.

A spectator sees the panel too; only the `（あなた）` marker is absent.

**Event popup header** — a text line above the icon, set in `reveal` from
`state.players[log.player].name` (`log.player` is already bounds-checked by
`isRenderable`), coloured by `PLAYER_COLORS_CSS[seatOfPlayer(...) ?? log.player]`.
Reads `あなたのイベント` when `log.player` is this device's player index.

## Fonts

`LIFE_GLYPHS` gains the new fixed strings — `ステータス`, `とじる`,
`のイベント`, `▶`, `（`, `）` — so `main.ts`'s preload covers them.

**Typed names cannot be preloaded.** Phaser paints text onto canvas and never
reflows it, and Google Fonts serves Japanese as unicode-range subsets that
download on demand — so a name whose subset was not loaded before it was
drawn keeps the fallback font for the whole session. `ensureGlyphs` exists for
exactly this and is already used by `MenuScene` for leaderboard names.

Both scenes call it when a snapshot brings names, then repaint. The wrinkle:
Phaser's `Text.setText` returns early when the string is unchanged, so a
straight re-render after the font lands paints nothing. `src/ui/fontReady.ts`
gains:

```ts
/** Sets `value`, forcing a repaint even when the string has not changed. */
export function repaintText(target: Phaser.GameObjects.Text, value: string): void
```

which clears and re-sets. Every name-bearing text goes through it, so names
are drawn immediately in whatever font is available and corrected once the
subset lands, rather than being blank until it does.

## Error Handling

Nothing new latches. The existing `halted` / `leaving` / `generation` guards
in `LifeScene` are untouched, and the paths this spec adds are all local:

- ステータス and とじる write nothing, so they work offline and under
  `halted` — a player frozen on an error banner can still read the stats they
  had.
- A malformed `names` array cannot reach the screen: `nameAt` clamps and
  rejects, and `startMatch`'s fallback covers a null.
- A malformed `owners`/`seats` pair makes `seatOfPlayer` return `null`, and
  every caller falls back to the player index — a wrong colour, never a crash.

## Testing Strategy

Red first, per the repo's TDD rule.

**Core — added to `src/__tests__/lifeRoom.test.ts`:**

- `claimSeat` stores the name at that seat.
- Claiming a second seat moves the name with the client and clears the first.
- `releaseSeat` clears the name.
- `startMatch` names players from `names`, in seat order.
- `startMatch` falls back to `SEAT_LABELS[seat]` when a name is missing.
- `resetRoom` clears names but keeps `version`.
- `nameAt` is total: missing array, non-string, empty string → `null`; an
  over-long name is clamped to `MAX_TEXT_LENGTH` code points without
  splitting a surrogate pair.
- `seatOfPlayer` maps player index → seat for a P1 + P3 room, and returns
  `null` when `owners` names a client no seat holds.

**Colours — `src/__tests__/playerColors.test.ts`:** both arrays are
`SEAT_COUNT` long and describe the same four colours, so the CSS form cannot
drift from the Phaser form.

**Scene glue — `src/__tests__/lifeStatus.test.ts`,** in the established
stand-in-scene style (`rewardOverlay.test.ts`, `rankingFlow.test.ts`: mock
`phaser`, call the prototype method against a fake):

- `renderStatus` fills one block per player and hides the rest.
- It marks the acting player with `▶` and the local player with `（あなた）`,
  and colours each name by seat.
- A spectator's render has no `（あなた）` anywhere.
- The popup header reads `あなたのイベント` for your own turn and
  `${name} のイベント` otherwise.

**Not covered by tests, checked by hand:** the Firestore rules change (the
repo has no emulator test harness) and the panel's on-screen layout.

**Verification:** `pnpm test`, `pnpm lint`, `pnpm build`.

## Out of Scope

- Presence, timeouts, or freeing a seat held by a closed tab — リセット
  remains the only cure, as designed in the multiplayer spec.
- Editing a name after claiming a seat: release and re-claim.
- Name uniqueness. Two ひろ are told apart by seat colour, which is the point
  of keying colour to the seat.
- Room codes, avatars, per-player statistics beyond the six stats.
- Releasing the game — it stays behind `?debug=true`.
