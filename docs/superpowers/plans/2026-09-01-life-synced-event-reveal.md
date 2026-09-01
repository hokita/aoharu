# 人生ゲーム Synced Event Reveal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the 人生ゲーム event popup advance in two steps — event card, then stat changes — driven only by the player who threw the dice, on every device at once.

**Architecture:** A `step: 0 | 1 | 2` field on `TurnLog` inside the shared room document, advanced by a new `{ type: 'advance' }` action. Because it lives in `LifeState`, it flows through the scene's existing `pending`/`drain` queue and needs no `firestore.rules` change. The scene stops parking its queue on the popup, so advance snapshots can drain while the popup is open.

**Tech Stack:** TypeScript, Phaser 3, Firebase Firestore, Vitest, Biome.

**Spec:** `docs/superpowers/specs/2026-09-01-life-synced-event-reveal-design.md`

## Global Constraints

- Test command: `pnpm test` (Vitest). A single file: `pnpm test src/__tests__/lifeState.test.ts`.
- Typecheck + build: `pnpm build`. Lint: `pnpm lint` (Biome, `--error-on-warnings`).
- No `firestore.rules` change. The room's top-level `hasOnly` key list is untouched; the new field lives inside `state.last`, which rules only check `is map`.
- Pure core stays pure: nothing in `src/core/life/` or `src/ui/` may import Phaser or Firebase.
- `isRenderable` is a defensive boundary for untrusted network data — it must never throw, whatever it is handed.
- All player-facing copy is Japanese, matching the existing buttons (`つぎへ`, `とじる`, `リセット`).
- Commit messages follow the repo's style: `人生ゲーム: <lowercase description>` for behaviour, with the `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>` trailer.

---

### Task 1: `step` on the turn log, and the `advance` action

**Files:**
- Modify: `src/core/life/state.ts`
- Test: `src/__tests__/lifeState.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `export type RevealStep = 0 | 1 | 2`
  - `TurnLog` gains `step: RevealStep`
  - `LifeAction` becomes `{ type: 'spin'; roll: number; draw: number } | { type: 'advance' }`

- [ ] **Step 1: Write the failing tests**

Add to `src/__tests__/lifeState.test.ts`. Put a helper next to the existing `spin`/`spinTimes` helpers at the top of the file:

```ts
function advance(state: LifeState): LifeState {
  return reduce(state, { type: 'advance' });
}
```

Then add a new `describe` block at the end of the file:

```ts
describe('reveal step', () => {
  // The popup is what `step` paces, so a square with no event is born
  // already-closed rather than making every caller special-case it.
  it('opens a drawn event at step 0', () => {
    const state = spin(createLife(['あなた']), 3, 0.5);
    if (state.last === null) throw new Error('a spin always writes a log');

    expect(state.last.event).not.toBeNull();
    expect(state.last.step).toBe(0);
  });

  it('starts an eventless square already closed', () => {
    // Square 0 is the start and carries no tier, so a player who somehow
    // lands on a tierless square gets no popup at all.
    const tierless = BOARD.findIndex((square, index) => index > 0 && !square.tier);
    if (tierless === -1) throw new Error('the board is expected to have a tierless square');

    const state = spin(createLife(['あなた']), tierless);

    expect(state.last?.event).toBeNull();
    expect(state.last?.step).toBe(2);
  });

  it('advances one step at a time', () => {
    const zero = spin(createLife(['あなた']), 3, 0.5);
    const one = advance(zero);
    const two = advance(one);

    expect(one.last?.step).toBe(1);
    expect(two.last?.step).toBe(2);
  });

  it('stops at closed rather than running past it', () => {
    let state = spin(createLife(['あなた']), 3, 0.5);
    for (let i = 0; i < 5; i++) state = advance(state);

    expect(state.last?.step).toBe(2);
  });

  it('changes nothing but the step', () => {
    const before = spin(createLife(['あなた', 'ともだち']), 3, 0.5);
    const after = advance(before);

    expect(after.players).toEqual(before.players);
    expect(after.turn).toBe(before.turn);
    expect(after.finished).toBe(before.finished);
    expect({ ...after.last, step: 0 }).toEqual({ ...before.last, step: 0 });
  });

  it('does nothing before anyone has moved', () => {
    const fresh = createLife(['あなた']);

    expect(advance(fresh)).toEqual(fresh);
  });

  // The last player to reach the goal sets `finished` in the very
  // transition that produced their final popup. A blanket `finished` guard
  // would refuse the closing tap and freeze the table on that popup.
  it('still closes the popup on the turn that finished the match', () => {
    const walked = spinTimes(createLife(['あなた']), 6, Math.ceil(GOAL_INDEX / 6));

    expect(walked.finished).toBe(true);

    const closed = advance(advance(walked));

    expect(closed.last?.step).toBe(2);
  });

  it('still refuses a spin once the match is finished', () => {
    const walked = spinTimes(createLife(['あなた']), 6, Math.ceil(GOAL_INDEX / 6));

    expect(spin(walked, 3)).toBe(walked);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test src/__tests__/lifeState.test.ts`
Expected: FAIL. TypeScript rejects `{ type: 'advance' }` as a `LifeAction`, and the `step` assertions fail with `undefined`.

- [ ] **Step 3: Write the implementation**

In `src/core/life/state.ts`, add the step type above `TurnLog`:

```ts
/**
 * How far the event popup has been advanced: the card alone, the card with
 * the stat changes, then closed.
 *
 * It lives on the turn log rather than on the state because the popup is
 * drawn entirely from the log — and because `reduce` rebuilds `last` on
 * every spin, which resets it for free.
 */
export type RevealStep = 0 | 1 | 2;
```

Add the field to `TurnLog`, after `event`:

```ts
  /** The event drawn on landing, or null on a square with no tier. */
  event: LifeEvent | null;
  step: RevealStep;
```

Widen the action:

```ts
/**
 * `roll` moves the token; `draw` — a number in [0, 1) — picks the event off
 * the landing square's pool. Both are minted by the caller for the same
 * reason: see `rollRoulette`.
 *
 * `advance` carries nothing: it walks the popup one step forward, and which
 * step that is comes from the state being folded, not from the caller.
 */
export type LifeAction =
  | { type: 'spin'; roll: number; draw: number }
  | { type: 'advance' };
```

Replace `reduce` with a version that splits on the action. Note the `finished`
guard moves *inside* the spin branch:

```ts
export function reduce(state: LifeState, action: LifeAction): LifeState {
  if (action.type === 'advance') return advance(state);

  // A late or duplicate spin moves no one. Deliberately not applied to
  // `advance`: the transition that carries the last player to the goal sets
  // `finished` *and* produces that player's final popup, so a blanket guard
  // here would refuse the tap that closes it and freeze the table.
  if (state.finished) return state;

  const index = state.turn;
  const player = state.players[index];
  const to = Math.min(player.position + action.roll, GOAL_INDEX);
  // The event comes off the square landed *on*, so it cannot be drawn before
  // the move is resolved — which is why the action carries a raw draw rather
  // than an event the caller picked.
  const square = BOARD[to];
  const event = square.tier ? drawEvent(square.tier, action.draw) : null;
  const moved: Player = {
    ...player,
    position: to,
    stats: event ? applyEffects(player.stats, event.effects) : player.stats,
    goal: to === GOAL_INDEX,
  };
  const players = state.players.map((p, i) => (i === index ? moved : p));

  return {
    players,
    turn: nextTurn(players, index),
    last: {
      player: index,
      roll: action.roll,
      from: player.position,
      to,
      event,
      // A square with no event has no popup to pace, so it is born closed.
      step: event ? 0 : 2,
    },
    finished: players.every((p) => p.goal),
  };
}

/** Walks the popup one step forward, touching nothing else. */
function advance(state: LifeState): LifeState {
  const last = state.last;
  if (last === null || last.step >= 2) return state;

  return { ...state, last: { ...last, step: (last.step + 1) as RevealStep } };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test src/__tests__/lifeState.test.ts`
Expected: PASS, including the pre-existing tests in the file.

- [ ] **Step 5: Typecheck**

Run: `pnpm build`
Expected: it will FAIL in `src/scenes/LifeScene.ts` only if the scene constructs a `TurnLog` literal. It does not — the scene only reads logs off the network — so expect a clean build. If anything else fails to compile, fix it before committing.

- [ ] **Step 6: Commit**

```bash
git add src/core/life/state.ts src/__tests__/lifeState.test.ts
git commit -m "人生ゲーム: the turn log remembers how far its popup has been read

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

### Task 2: Room ownership, the advance transition, and validation

**Files:**
- Modify: `src/core/life/room.ts`
- Test: `src/__tests__/lifeRoom.test.ts`

**Interfaces:**
- Consumes: `RevealStep`, `LifeAction`, `reduce` from Task 1.
- Produces:
  - `export function applyAdvance(room: Room): Room`
  - `export function canAdvance(room: Room, clientId: string): boolean`
  - `isRenderable` accepts `state.last.step` as 0, 1, 2, or absent.

- [ ] **Step 1: Write the failing tests**

`src/__tests__/lifeRoom.test.ts` already has the helpers this needs: `playing(...claims)` returns a started match, and `lastLike(overrides)` builds a loosely-typed `last` fixture for `isRenderable`. Add `applyAdvance` and `canAdvance` to the existing import from `../core/life/room`, then append:

```ts
/** A match with two seats claimed, one turn already taken. */
function spun(): Room {
  return applySpin(playing([0, 'a'], [1, 'b']), { type: 'spin', roll: 3, draw: 0.5 });
}

/** The clientId of whoever threw the dice in `room`. */
function thrower(room: Room): string {
  return room.owners[(room.state as LifeState).last?.player ?? 0];
}

describe('canAdvance', () => {
  it('lets the player who threw the dice advance the popup', () => {
    const room = spun();

    expect(canAdvance(room, thrower(room))).toBe(true);
  });

  // `turn` has already moved on by the time the popup is up, so the thrower
  // is precisely the player `isMyTurn` answers false for. The two predicates
  // must not be confused.
  it('does not let the next player advance it', () => {
    const room = spun();
    const next = room.owners[(room.state as LifeState).turn];

    expect(next).not.toBe(thrower(room));
    expect(isMyTurn(room, next)).toBe(true);
    expect(canAdvance(room, next)).toBe(false);
  });

  it('does not let a spectator advance it', () => {
    expect(canAdvance(spun(), 'nobody')).toBe(false);
  });

  it('refuses once the popup is closed', () => {
    const room = spun();
    const closed = applyAdvance(applyAdvance(room));

    expect((closed.state as LifeState).last?.step).toBe(2);
    expect(canAdvance(closed, thrower(room))).toBe(false);
  });

  it('refuses in a lobby', () => {
    expect(canAdvance(createRoom(), 'anyone')).toBe(false);
  });

  it('refuses before anyone has moved', () => {
    expect(canAdvance(playing([0, 'a'], [1, 'b']), 'a')).toBe(false);
  });
});

describe('applyAdvance', () => {
  it('walks the popup forward', () => {
    expect((applyAdvance(spun()).state as LifeState).last?.step).toBe(1);
  });

  it('leaves a lobby alone', () => {
    const lobby = createRoom();

    expect(applyAdvance(lobby)).toEqual(lobby);
  });

  // Same reason applySpin normalises: a match opened by a client from before
  // `names` existed would otherwise be unwritable from here on.
  it('normalises names, like applySpin', () => {
    const room = { ...spun(), names: undefined as unknown as (string | null)[] };

    expect(applyAdvance(room).names).toHaveLength(SEAT_COUNT);
  });
});

describe('isRenderable and the reveal step', () => {
  function withStep(step: unknown): Room {
    const room = spun();
    const state = room.state as LifeState;
    return { ...room, state: { ...state, last: lastLike({ step }) } };
  }

  it.each([0, 1, 2])('accepts step %i', (step) => {
    expect(isRenderable(withStep(step))).toBe(true);
  });

  // A match already in progress when this ships has no `step`. Rejecting it
  // would freeze every connected client on the error banner mid-match.
  it('accepts a log written before the step existed', () => {
    const room = spun();
    const state = room.state as LifeState;

    expect(isRenderable({ ...room, state: { ...state, last: lastLike({}) } })).toBe(true);
  });

  it.each([3, -1, 1.5, '1', {}])('rejects step %p', (step) => {
    expect(isRenderable(withStep(step))).toBe(false);
  });
});
```

Note `lastLike` omits `step` by default, so the existing `isRenderable` tests in this file already cover the legacy shape and must keep passing.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test src/__tests__/lifeRoom.test.ts`
Expected: FAIL — `canAdvance` and `applyAdvance` are not exported.

- [ ] **Step 3: Write the implementation**

In `src/core/life/room.ts`, add next to `applySpin`:

```ts
/**
 * Walks the open event popup one step forward for everyone.
 *
 * `names` is normalized here for the same reason as in `applySpin`: a match
 * opened by a client from before names existed would leave every later write
 * unwritable.
 */
export function applyAdvance(room: Room): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, names: nameSlots(room), state: reduce(room.state, { type: 'advance' }) };
}

/**
 * Whether `clientId` may advance the event popup right now.
 *
 * Deliberately not `isMyTurn`: by the time a popup is up, `turn` has already
 * moved to the next player, so the player who threw the dice is precisely the
 * one `isMyTurn` answers false for. Total and defensive like its neighbours —
 * it reads a snapshot straight off the network.
 */
export function canAdvance(room: Room, clientId: string): boolean {
  if (room.phase !== 'playing' || room.state === null) return false;

  const last = room.state.last;
  if (last === null || last === undefined) return false;
  if ((last.step ?? 0) >= 2) return false;

  return room.owners[last.player] === clientId;
}
```

In `isRenderable`, inside the existing `if (last !== null)` block, add `step`
to the destructured shape and validate it after the `l.event` checks:

```ts
    const l = last as {
      player?: unknown;
      roll?: unknown;
      from?: unknown;
      to?: unknown;
      event?: unknown;
      step?: unknown;
    };
```

```ts
    // Absent is legal: a match already in progress when the step shipped has
    // no `step`, and rejecting it would freeze every client on the error
    // banner mid-match. LifeScene reads it as `?? 0`.
    if (l.step !== undefined) {
      if (typeof l.step !== 'number' || !Number.isInteger(l.step)) return false;
      if (l.step < 0 || l.step > 2) return false;
    }
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test src/__tests__/lifeRoom.test.ts`
Expected: PASS.

- [ ] **Step 5: Run the whole suite and lint**

Run: `pnpm test && pnpm lint && pnpm build`
Expected: all PASS.

- [ ] **Step 6: Commit**

```bash
git add src/core/life/room.ts src/__tests__/lifeRoom.test.ts
git commit -m "人生ゲーム: only the thrower may walk the popup forward

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

### Task 3: The popup's two faces, as a pure module

**Files:**
- Create: `src/ui/lifeEvent.ts`
- Test: `src/__tests__/lifeEvent.test.ts`

**Interfaces:**
- Consumes: `RevealStep` from Task 1.
- Produces:
  - `export function eventPanel(step: RevealStep, isOwner: boolean): EventPanel`, where `EventPanel` is `{ showStats: boolean; button: { label: string } | null }`
  - `export function boardButtons(open: OpenPanels): { reset: boolean; status: boolean }`, where `OpenPanels` is `{ event: boolean; result: boolean; status: boolean }`

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/lifeEvent.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import { eventPanel } from '../ui/lifeEvent';

describe('eventPanel', () => {
  it('shows the card alone first, offering to go on', () => {
    expect(eventPanel(0, true)).toEqual({ showStats: false, button: { label: 'つぎへ' } });
  });

  it('adds the stat changes on the second step, offering to close', () => {
    expect(eventPanel(1, true)).toEqual({ showStats: true, button: { label: 'とじる' } });
  });

  // Everyone else is a spectator of this popup: no button, and nothing in
  // its place — the header already names whose event it is.
  it('gives a player who did not throw no button at all', () => {
    expect(eventPanel(0, false)).toEqual({ showStats: false, button: null });
    expect(eventPanel(1, false)).toEqual({ showStats: true, button: null });
  });

  // Step 2 is the closed state; the scene hides the panel rather than
  // drawing it, but the shape stays total.
  it('offers nothing once the popup is closed', () => {
    expect(eventPanel(2, true).button).toBeNull();
    expect(eventPanel(2, false).button).toBeNull();
  });
});

describe('boardButtons', () => {
  it('leaves both live on an open board', () => {
    expect(boardButtons({ event: false, result: false, status: false })).toEqual({
      reset: true,
      status: true,
    });
  });

  // The event popup is the exception: only its thrower can close it, so
  // リセット has to stay reachable or a vanished thrower strands the table.
  it('keeps リセット live under the event popup', () => {
    expect(boardButtons({ event: true, result: false, status: false })).toEqual({
      reset: true,
      status: false,
    });
  });

  it('disables both under the result panel', () => {
    expect(boardButtons({ event: false, result: true, status: false })).toEqual({
      reset: false,
      status: false,
    });
  });

  it('disables both under the status panel', () => {
    expect(boardButtons({ event: false, result: false, status: true })).toEqual({
      reset: false,
      status: false,
    });
  });
});
```

Import both from `../ui/lifeEvent` at the top of the test file.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/__tests__/lifeEvent.test.ts`
Expected: FAIL — cannot resolve `../ui/lifeEvent`.

- [ ] **Step 3: Write the implementation**

Create `src/ui/lifeEvent.ts`:

```ts
// What the event popup shows at each step of its reveal. Pure on purpose,
// like lifeDice and lifeLayout: the scene asks what to draw and draws it, and
// the answer is worth testing without a Phaser canvas in the room.

import type { RevealStep } from '../core/life/state';

export interface EventPanel {
  /** Whether the six stat cells are drawn. */
  showStats: boolean;
  /** The footer button, or null when this device may not advance. */
  button: { label: string } | null;
}

/**
 * The panel at `step`, for a device that either did (`isOwner`) or did not
 * throw the dice.
 *
 * Only the thrower gets a button: their taps drive the popup on every device,
 * so a button anywhere else would be a lie. Nothing takes its place — the
 * panel header already names whose event this is.
 */
export function eventPanel(step: RevealStep, isOwner: boolean): EventPanel {
  const showStats = step >= 1;
  if (!isOwner || step >= 2) return { showStats, button: null };

  return { showStats, button: { label: step === 0 ? 'つぎへ' : 'とじる' } };
}

/** Which popups are open over the board. */
export interface OpenPanels {
  event: boolean;
  result: boolean;
  status: boolean;
}

/**
 * Whether リセット and ステータス stay live under what is open.
 *
 * Both sit outside every popup and no dim layer is interactive, so a tap in
 * either place otherwise reaches straight through whatever covers it — and in
 * リセット's case resets the match for all four players.
 *
 * The event popup is the one exception for リセット. Only the player who
 * threw the dice can advance that popup, so if they close the tab it stays up
 * on every other device with no local way out — and メニューへ does not
 * substitute, because the room is still `phase: 'playing'` and re-entering
 * 人生ゲーム routes straight back to the frozen board. The exposure is small:
 * on a 420x912 board the panel spans y 286..626 while リセット sits at y=150,
 * so this is a small target at the top of the screen staying hot while a
 * player reads, not a tap reaching through the panel. The result and status
 * panels are both dismissible locally, so neither can strand anyone and both
 * keep the stricter rule.
 */
export function boardButtons(open: OpenPanels): { reset: boolean; status: boolean } {
  if (open.result || open.status) return { reset: false, status: false };

  return { reset: true, status: !open.event };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test src/__tests__/lifeEvent.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/lifeEvent.ts src/__tests__/lifeEvent.test.ts
git commit -m "人生ゲーム: the event panel says what it shows at each step, and what stays live

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

### Task 4: Unpark the scene's queue

**Files:**
- Modify: `src/scenes/LifeScene.ts` — `reveal`, `dismissEvent`, `renderAll`, `showRoomError`, `onError`, `create`, and the `resume` field.

**Interfaces:**
- Consumes: nothing new.
- Produces: `this.resume` and `releaseParkedResume` no longer exist. `reveal` calls `done()` before returning.

This task is behaviour-preserving on its own — the popup still dismisses locally — but it must land before Task 5, because a parked queue can never drain the advance snapshot Task 5 depends on.

- [ ] **Step 1: Delete the parking machinery**

In `src/scenes/LifeScene.ts`:

1. Delete the `private resume: (() => void) | null = null;` field and its doc comment.
2. Delete `this.resume = null;` from `create()`.
3. Delete the whole `releaseParkedResume()` method and its doc comment.
4. Delete the `this.releaseParkedResume();` call from `showRoomError()`.
5. Delete the `this.releaseParkedResume();` call from `onError()`.
6. In `renderAll()`, delete `this.resume = null;` and the three-line comment above it that begins "Any resume this render supersedes".

- [ ] **Step 2: Release the queue as the popup opens**

In `reveal()`, replace `this.resume = done;` with nothing, and call `done()` at
the end of the method instead. Replace the method's doc comment:

```ts
  /**
   * What the tile would not say.
   *
   * `done` runs as the popup opens, not when it closes: the popup is
   * advanced by a snapshot now, and a queue parked behind it could never
   * drain the very snapshot that would close it. Nothing can slip into the
   * gap — `refreshSpin` disables ルーレット on every device while a popup is
   * visible, and a spectator has no button at all, so the only write anyone
   * can make against this room is an advance of this same turn.
   */
```

The tail of `reveal` becomes:

```ts
    this.setEventActive(true);
    // The extremes get a burst; the middle tiers stay quiet so the loud ones
    // keep meaning something.
    if (square.tier === 'great') this.starBurst.explode(26);
    else if (square.tier === 'terrible') this.puffBurst.explode(18);
    done();
  }
```

- [ ] **Step 3: Simplify `dismissEvent`**

```ts
  /** Local only, for now: Task 5 makes this a write. */
  private dismissEvent(): void {
    this.setEventActive(false);
    this.finishTurn();
  }
```

- [ ] **Step 4: Verify**

Run: `pnpm test && pnpm lint && pnpm build`
Expected: all PASS, with no reference to `resume` left in the file. Confirm with:

```bash
grep -n "this.resume\|releaseParkedResume" src/scenes/LifeScene.ts
```

Expected: no output.

- [ ] **Step 5: Commit**

```bash
git add src/scenes/LifeScene.ts
git commit -m "人生ゲーム: an open popup no longer parks the replay queue

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

### Task 5: Drive the popup from the snapshot

**Files:**
- Modify: `src/scenes/LifeScene.ts` — `playTurn`, `reveal`, `dismissEvent`, `renderAll`, `buildEventUi`, `refreshBoardButtons`.

**Interfaces:**
- Consumes: `applyAdvance`, `canAdvance` (Task 2); `eventPanel`, `boardButtons` (Task 3); `RevealStep`, `TurnLog` (Task 1).
- Produces: the finished feature. No new exports.

- [ ] **Step 1: Add the imports and the new scene field**

Extend the existing imports from `../core/life/room` with `applyAdvance` and
`canAdvance`; from `../core/life/state` with `type RevealStep`; and add
`import { eventPanel } from '../ui/lifeEvent';`.

Rename the `nextButton` field's companion label so both can be hidden together.
Find where `buildEventUi` creates the button — it currently does:

```ts
    const next = makeButton(this, 0, 118, 220, 52, 'つぎへ', 'primary', 24);
    this.nextButton = next.image.on('pointerdown', () => this.dismissEvent());
```

Leave the geometry exactly as it is. Keep a handle on the label too, as a new
field beside `nextButton`:

```ts
  private nextButton!: Phaser.GameObjects.Image;
  private nextLabel!: Phaser.GameObjects.Text;
```

and assign `this.nextLabel = next.label;` in `buildEventUi`. Change the
handler to `() => this.advanceEvent()`.

- [ ] **Step 2: Write the popup renderer**

Add a method that paints the popup for a given log and step. This is the one
place that decides what the panel looks like:

```ts
  /**
   * Paints the popup for `log` at its own step.
   *
   * The stat cells keep their reserved space at step 0 rather than the panel
   * resizing, so the button does not move between the two taps.
   */
  private renderEventPanel(log: TurnLog, state: LifeState): void {
    const step = (log.step ?? 0) as RevealStep;
    const panel = eventPanel(step, log.player === this.myPlayerIndex());

    for (const cell of this.statCells) {
      cell.value.setVisible(panel.showStats);
      cell.delta.setVisible(panel.showStats && cell.delta.text.length > 0);
    }

    if (panel.button === null) {
      this.nextButton.setVisible(false).disableInteractive();
      this.nextLabel.setVisible(false);
      return;
    }
    this.nextButton.setVisible(true).setInteractive({ useHandCursor: true });
    // repaintText, not setText: the label swaps between つぎへ and とじる,
    // and a same-string set would skip the repaint after a late font load.
    repaintText(this.nextLabel, panel.button.label);
    this.nextLabel.setVisible(true);
  }
```

Note the `cell.delta` condition: `renderEventStats` already hides the delta of
an untouched stat, and this must not un-hide it.

- [ ] **Step 3: Stop `setEventActive` from force-enabling the button**

`setEventActive(true)` currently does `this.nextButton.setInteractive(...)`
unconditionally, which would hand a button back to a player who did not throw
the dice — `renderEventPanel` runs *before* it in both callers. Ownership of
the enabled state moves to `renderEventPanel`; `setEventActive` only ever
takes it away:

```ts
    this.eventUi.setVisible(active);
    // Only ever disabled here. Whether the button is live at all is
    // renderEventPanel's call — a player who did not throw has none — and it
    // has already run by the time this opens the popup.
    if (!active) {
      this.nextButton.disableInteractive();
      this.nextLabel.setVisible(false);
    }
    this.closeCoveredStatus(active);
    this.refreshBoardButtons();
```

`closeCoveredStatus` guarantees the status panel is shut before the event
popup opens, so the button can never come back alive underneath it.

- [ ] **Step 4: Rework `reveal` to honour the step**

`reveal` keeps its rendering, but decides at the end whether to open at all —
a coalesced snapshot can arrive already closed:

```ts
    this.eventLabel.setText(log.event.label);
    this.renderEventStats(state.players[log.player].stats, log.event.effects);
    this.renderEventPanel(log, state);

    // Snapshots coalesce, so a fast thrower's taps can land before this
    // device ever drew the popup. Nothing to open in that case.
    if ((log.step ?? 0) >= 2) {
      this.finishTurn();
      done();
      return;
    }

    this.setEventActive(true);
    if (square.tier === 'great') this.starBurst.explode(26);
    else if (square.tier === 'terrible') this.puffBurst.explode(18);
    done();
  }
```

- [ ] **Step 5: Teach `playTurn` to tell an advance from a new turn**

Add a helper above `playTurn`:

```ts
  /**
   * Whether `log` is a further step of the turn already drawn, rather than a
   * new one.
   *
   * Compares the four fields that identify a turn. That is exact, not
   * approximate: a player's `from` strictly increases across their own turns
   * — a player who has reached the goal is `goal: true` and skipped by
   * `nextTurn` — so a (player, from) pair never repeats within a match.
   */
  private isSameTurn(log: TurnLog): boolean {
    const drawn = this.state?.last;
    if (drawn === null || drawn === undefined) return false;

    return (
      drawn.player === log.player &&
      drawn.from === log.from &&
      drawn.to === log.to &&
      drawn.roll === log.roll
    );
  }
```

and rewrite `playTurn`:

```ts
  private playTurn(state: LifeState, done: () => void): void {
    const log = state.last;
    if (log === null) {
      this.renderAll(state);
      done();
      return;
    }

    // A further step of the turn already on screen: no die, no walk, just
    // the popup moving on.
    if (this.isSameTurn(log)) {
      this.state = state;
      if ((log.step ?? 0) >= 2) {
        this.setEventActive(false);
        this.finishTurn();
      } else {
        this.renderEventStats(state.players[log.player].stats, log.event?.effects ?? {});
        this.renderEventPanel(log, state);
      }
      done();
      return;
    }

    this.setSpinMode('disabled');
    this.throwDie(log.roll, () => {
      this.walk(log.player, log.from, log.to, () => this.reveal(log, state, done));
    });
  }
```

- [ ] **Step 6: Turn `dismissEvent` into a write**

```ts
  /**
   * The thrower's tap, which moves the popup on for everyone.
   *
   * Built from `this.room` — the newest snapshot — exactly as `takeTurn` is,
   * and guarded the same way across the async boundary.
   */
  private advanceEvent(): void {
    if (!canAdvance(this.room, this.clientId)) return;
    // A double tap must not write twice; the arriving snapshot re-paints it.
    this.nextButton.disableInteractive();

    const generation = this.generation;
    void commitRoom(applyAdvance(this.room), this.room.version).catch((error) => {
      console.warn('advance rejected', error);
      // A later visit on this same reused instance — see takeTurn.
      if (generation !== this.generation) return;
      if (this.halted || this.leaving) return;
      // The write never landed, so no snapshot is coming to re-arm this
      // button. A version guard rejecting the write (commitRoom resolving
      // false) is the opposite case: someone else wrote, their snapshot is
      // on its way, and that path is deliberately left alone.
      const log = this.state?.last;
      if (log != null && this.state !== null) this.renderEventPanel(log, this.state);
    });
  }
```

Delete the old `dismissEvent`.

- [ ] **Step 7: Make `renderAll` show an open popup**

`renderAll` currently ends with `this.setEventActive(false);` before the
`finished` branch. Replace that single call with:

```ts
    // Not hidden unconditionally any more: if the thrower reloads mid-popup,
    // this is the path their first snapshot takes, and a hidden popup would
    // leave them no way to advance while every other device sits frozen
    // behind them. Drawn statically, at the document's step — the first
    // snapshot is still where we came in, so nothing animates.
    const log = state.last;
    if (log !== null && log.event !== null && (log.step ?? 0) < 2) {
      this.renderEventContent(log, state);
      this.setEventActive(true);
    } else {
      this.setEventActive(false);
    }
```

This needs the content-painting half of `reveal` as its own method. Extract
from `reveal` everything between `const square = BOARD[log.to];` and
`this.renderEventPanel(log, state);` inclusive into:

```ts
  /** The popup's contents for `log`: header, icon, band, label, stats, footer. */
  private renderEventContent(log: TurnLog, state: LifeState): void {
```

and have `reveal` call it. `reveal` keeps the particle bursts and the
`setEventActive(true)`.

- [ ] **Step 8: Keep リセット reachable under the event popup**

Add `boardButtons` to the `../ui/lifeEvent` import, then replace
`refreshBoardButtons`'s body and doc comment — the reasoning now lives with
the helper, where it is tested:

```ts
  /**
   * Applies `boardButtons` to what is currently open. Both of these sit
   * outside every popup and no dim layer is interactive, so without this a
   * stray tap reaches straight through whatever covers them; see the helper
   * for why the event popup is リセット's one exception.
   */
  private refreshBoardButtons(): void {
    const live = boardButtons({
      event: this.eventUi.visible,
      result: this.resultUi.visible,
      status: this.statusUi.visible,
    });

    if (live.reset) this.boardResetButton.setInteractive({ useHandCursor: true });
    else this.boardResetButton.disableInteractive();

    if (live.status) this.statusButton.setInteractive({ useHandCursor: true });
    else this.statusButton.disableInteractive();
  }
```

- [ ] **Step 9: Verify**

Run: `pnpm test && pnpm lint && pnpm build`
Expected: all PASS.

- [ ] **Step 10: Commit**

```bash
git add src/scenes/LifeScene.ts
git commit -m "人生ゲーム: the thrower's taps open the event for everyone

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>"
```

---

### Task 6: Manual two-client verification

**Files:** none — this is a check, not a change.

**Interfaces:**
- Consumes: the finished feature.
- Produces: evidence, or a bug to fix before the PR.

Browser automation runs in a hidden tab where `requestAnimationFrame` never
fires, so the game loop is frozen and animated paths cannot be observed by
screenshot alone. Drive `game.step()` by hand from a harness page, or run this
by hand in two real browser windows.

- [ ] **Step 1: Start the app**

Run: `pnpm dev`

- [ ] **Step 2: Walk the happy path with two clients**

Open two windows, claim two seats, start the match. On the thrower's window,
throw the die and confirm:
- both windows show the event card with **no** stat rows;
- only the thrower's window has a button, reading つぎへ;
- the thrower's tap makes the stat rows appear in **both** windows;
- the button now reads とじる, and the tap closes the popup in **both**.

- [ ] **Step 3: Check the reload path**

Throw again, and with the popup open, reload the thrower's window. Confirm the
popup is still there after the reload and the thrower can still advance it.

- [ ] **Step 4: Check the escape hatch**

With a popup open, confirm リセット is tappable from the *non*-thrower's
window and returns both windows to the lobby.

- [ ] **Step 5: Check the end of a match**

Play to the goal and confirm the final event's popup closes and the result
panel appears — the `finished`-guard case from Task 1.
