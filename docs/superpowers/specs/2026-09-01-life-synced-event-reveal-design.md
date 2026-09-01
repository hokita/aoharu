# 人生ゲーム: a synced, two-step event reveal

## Problem

The event popup is local to each device. Every client replays each turn from
the room snapshot, opens its own popup, and dismisses it with つぎへ —
`dismissEvent` writes nothing and blocks nobody. Two consequences:

- Four players read the same event at four different moments, and a player who
  taps early watches the next turn animate while someone else is still reading.
- The popup shows the event and its stat changes in one panel, so the numbers
  land before the event has been read.

## Goals

1. Only the player who threw the dice may advance the popup. Their taps drive
   every device.
2. The popup reveals in two steps: the event card first, then — on a tap — the
   stat changes. A second tap closes it everywhere.

## Non-goals

- Rescuing a table whose roller has gone away automatically — no timeouts, no
  takeover. リセット is the escape, as it is for any other wedged room. It does
  need one change to actually be reachable; see `refreshBoardButtons` below.
- Server authority. The room stays client-authoritative by design; the new
  ownership check is a client-side predicate, like `isMyTurn`.

## Design

### Where the step lives

`state.last.step`, inside the turn log.

The popup already renders entirely from `log`, so the step sits next to what it
describes, and `applySpin` rebuilds `last` on every spin so it resets for free.

Two properties make this the cheap option:

- **No `firestore.rules` change.** The `hasOnly` key restriction applies only to
  the top-level room fields. `state` is checked with `hasAll` (extras allowed)
  and `state.last` is only checked `is map`.
- **It flows through the existing queue.** An advance arrives as a queued
  `LifeState` and drains behind the walk animation in `pending`/`drain`, so a
  device still hopping its token applies it next. A top-level `room.reveal`
  field would instead have to be reconciled against the trailing snapshot the
  scene is mid-way through drawing — the same mismatch `renderStats` and
  `renderTurn` carry comments about having fought before.

### `src/core/life/state.ts`

```ts
/** How far the event popup has been advanced: 0 card, 1 stats, 2 closed. */
export type RevealStep = 0 | 1 | 2;

export interface TurnLog {
  player: number;
  roll: number;
  from: number;
  to: number;
  event: LifeEvent | null;
  step: RevealStep;
}

export type LifeAction =
  | { type: 'spin'; roll: number; draw: number }
  | { type: 'advance' };
```

`reduce` on `spin`: unchanged, plus `step: event ? 0 : 2`. A square with no
event is born already-closed, so no caller downstream special-cases it.

`reduce` on `advance`: returns the state unchanged unless `last !== null &&
last.step < 2`; otherwise returns the state with `last.step` incremented and
nothing else touched — not `turn`, not `finished`, not `players`.

**Existing bug this exposes.** `reduce` opens with `if (state.finished) return
state`. The last player to reach the goal sets `finished: true` in the very
transition that produced their final event popup, so an `advance` would be
refused and the closing tap would do nothing — freezing the table on the last
event of the match. That guard must narrow to the `spin` case. A late or
duplicate *spin* is still refused, which is what the guard was written for.

### `src/core/life/room.ts`

- `applyAdvance(room)` — mirrors `applySpin`, including the `nameSlots`
  normalisation (a match opened by a client from before `names` existed must
  stay writable).
- `canAdvance(room, clientId)` — phase is `playing`, `state` and `state.last`
  are non-null, `state.last.step < 2`, and
  `room.owners[state.last.player] === clientId`. Total and defensive like its
  neighbours: it takes a snapshot straight off the network.

  This is deliberately **not** `isMyTurn`. By the time the popup is up, `turn`
  has already moved to the next player, so the roller is precisely the one
  player `isMyTurn` answers `false` for.

- `isRenderable` — inside the existing `last` block, accept `l.step` when it is
  an integer in 0..2 **or absent**, and reject anything else.

  Absent is the legacy case: a match already in progress when this ships has no
  `step`, and rejecting it would freeze every connected client on the error
  banner mid-match. The scene reads it through `revealStep`, which defaults an
  absent step to **2 (closed)**, not 0 — see that helper's own doc comment in
  `src/core/life/state.ts` for why the direction matters: during a rolling
  deploy an old client dismisses a step-less turn locally and never writes an
  `advance`, so reading it as open (0) would sync a popup on every new client
  that turn reaches with no button and no way to ever close it, wedging the
  match the moment it becomes a new client's turn. Reading it as closed instead
  costs only a missed event card on that one legacy turn, and play continues.

### `src/scenes/LifeScene.ts`

**The queue stops being parked.** `reveal` currently stashes `done` in
`this.resume` and holds the queue until つぎへ. Under this design that
deadlocks: the advance snapshot can only be drained by a queue that is free. So
the popup opens, calls `done()` immediately, and stays visible on its own.
`this.resume` and `releaseParkedResume` are removed, along with their branches
in `showRoomError`, `onError`, and `renderAll`.

Nothing else can slip into the gap this opens. While a popup is visible,
`refreshSpin` disables ルーレット on every device, and a spectator has no
button at all — so the only write anyone can make against the current room is
an advance of this same turn.

**`playTurn` sorts each queued state into two cases.**

- *A new turn* → `setSpinMode('disabled')`, `throwDie`, `walk`, then open the
  popup at whatever `step` the state carries. That step may already be 1 or 2
  even on first sight: `onSnapshot` does not promise every intermediate
  document, so a fast roller's taps can coalesce. At step 2 — or when
  `log.event === null` — skip the popup and go straight to `finishTurn`.
- *An advance of the turn already drawn* → no animation. Step 1 reveals the
  stat grid; step 2 closes the popup and runs `finishTurn`.

The discriminator compares `player`, `from`, `to` and `roll` against the drawn
state's `last`. This is sound rather than approximate: a player's `from`
strictly increases across their own turns — a player who has reached the goal
is `goal: true` and skipped by `nextTurn` — so a `(player, from)` pair never
repeats within a match.

**`dismissEvent` becomes `advanceEvent`.** Guard on `canAdvance`, disable the
button, then `commitRoom(applyAdvance(this.room), this.room.version)`, built
from `this.room` (the newest snapshot) exactly as `takeTurn` is. It carries the
same `generation` capture across the async boundary and the same rejection
policy: re-enable the button only when the promise *throws*; `commitRoom`
resolving `false` means the version guard rejected the write, someone else's
snapshot is already on its way, and this device does nothing.

**`renderAll` must now show the popup**, where today it unconditionally hides
it. If the roller reloads their tab mid-popup, their first snapshot goes
through the `!this.rendered` path — and a hidden popup would leave them with no
way to advance while every other device sits frozen behind them. Drawn
statically at the document's step, with no animation, consistent with "the
first snapshot is where we came in".

`refreshSpin` needs no change; it already keys off `eventUi.visible`.

**`refreshBoardButtons` must leave リセット live under the event popup.** It
currently disables リセット and ステータス whenever any popup is visible, so
that a stray tap cannot reach through the overlay and reset the match for all
four players. That is safe today only because every player can close their own
popup first. Once a non-roller cannot, the escape hatch is disabled behind the
very popup it exists to escape — and メニューへ does not substitute, because
the room is still `phase: 'playing'` and re-entering 人生ゲーム routes straight
back to the frozen board.

The trade is narrower than the existing comment implies. On a 420x912 screen
the panel is 340 tall centred at y=456, spanning y 286..626; リセット sits at
y=150, above the panel and under only the dim rectangle, which is not
interactive. Keeping it live is therefore not a tap reaching *through* the
panel — it is an 88x32 target at the top of the screen staying hot while a
player reads. That is the lesser risk against an unrecoverable table.

So: `covered` excludes the event popup for リセット only. The result and status
panels still disable it — both are locally dismissible, so neither can strand
anyone. ステータス keeps its current behaviour under every popup. The decision
moves into a pure `boardButtons` helper in `lifeEvent.ts` so it can be tested
without a Phaser canvas.

### `src/ui/lifeEvent.ts` (new)

A pure module in the same spirit as `lifeDice.ts` and `lifeLayout.ts`, so the
new UI logic is testable without a Phaser canvas:

```ts
export interface EventPanel {
  /** Whether the six stat cells are drawn. */
  showStats: boolean;
  /** The footer button, or null when this device may not advance. */
  button: { label: string } | null;
}

export function eventPanel(step: RevealStep, isOwner: boolean): EventPanel;
```

- step 0, owner → `{ showStats: false, button: { label: 'つぎへ' } }`
- step 1, owner → `{ showStats: true,  button: { label: 'とじる' } }`
- any step, not owner → `button: null`

The panel keeps its current fixed height at both steps; the stat grid appears
in space already reserved for it, so the button does not move between taps.
Non-rollers get an empty footer — no button, no waiting text.

## Error handling

- **Roller goes away mid-popup** — every device stays on the popup, and any
  player can press リセット to return the room to the lobby, per the
  `refreshBoardButtons` change above.
- **Corrupt snapshot / dead listener** — `showRoomError` and `onError` still
  latch `halted`, clear `pending`, and hide the popup. Simpler than today, with
  the parked-resume branch gone.
- **Advance write rejected** — version conflict; the winning write's snapshot is
  already inbound. Do nothing.
- **Legacy document without `step`** — accepted by `isRenderable`, read as
  **2 (closed)** by `revealStep`, not 0. A rolling deploy can leave a live
  match with a turn an old client minted and dismissed only locally, never
  writing the `advance` that does not exist in its bundle. Reading that
  absence as open would sync a popup on a new client with no button (it did
  not throw the dice) while `refreshSpin` disables ルーレット for as long as
  the popup is visible — wedging the match the instant it becomes that
  client's turn, recoverable only by リセット, which throws the match away.
  Reading it as closed instead shows no popup for that one legacy turn and
  lets play continue; `canAdvance` refuses the log too, for the same reason.

## Testing

- `src/__tests__/lifeState.test.ts` — `advance` increments only `last.step`;
  stops at 2; is a no-op on `last === null` and on a legacy log with no
  `step` (closed, per `revealStep`, not an increment to 1 — and never NaN);
  still works when `finished` is true (the guard fix); `spin` sets `step: 2`
  on an eventless square and 0 otherwise; `revealStep` itself reads an absent
  step as 2, a stored 0/1/2 as itself, and never throws on garbage.
- `src/__tests__/lifeRoom.test.ts` — `canAdvance` is true only for the roller,
  false for the player whose turn it now is, false for a spectator, false at
  step 2, and false for a legacy log with no `step` — even for the roller;
  `applyAdvance` normalises `names`; `isRenderable` accepts step 0/1/2
  and absent, rejects 3, -1, 1.5, and non-numbers.
- `src/__tests__/lifeEvent.test.ts` (new) — the panel table above.
- `src/__tests__/lifeEvent.test.ts` — `boardButtons`, the pure helper
  `refreshBoardButtons` delegates to: リセット stays live under the event
  popup, and both buttons go dead under the result and status panels.

Unit tests are the safety net. Cross-device behaviour needs a harness page
driving `game.step()` by hand, because the automation tab's rAF is frozen; that
is a final manual pass, not a substitute for the above.

