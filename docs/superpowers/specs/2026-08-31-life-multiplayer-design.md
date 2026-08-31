# 人生ゲーム Multiplayer — Design Spec

## Summary

Turns 人生ゲーム from a one-player sample into an online game for up to four
players on separate devices. Opening the game lands on a **player page**: four
seat buttons (P1–P4), スタート, and リセット. Each person claims a seat from
their own device; anyone presses スタート; the board opens and every device
watches the same match.

The game stays **unreleased** — reachable only with `?debug=true`, badged 開発中
in the menu. Releasing it is a separate, deliberate change.

The premise the whole design rests on: **`src/core/life/` already is the
multiplayer model.** `createLife` takes a list of names, `reduce` rotates turns
and skips players who have reached the goal, and randomness is minted by the
caller so every transition is deterministic. This spec adds a layer *around*
that core and changes nothing inside it.

## Decisions

Settled during brainstorming; recorded here because each one closes off a
larger design that a reader might otherwise expect.

| Decision | Choice | Consequence |
|---|---|---|
| Where players are | Separate devices, online | Needs a shared document and live updates |
| Finding each other | One global room | No room codes, no matchmaking; two groups would collide |
| Start condition | 1 or more claimed seats | Solo play survives, through the same lobby |
| Abandoned seats | Manual リセット only | No presence, no timeouts; a closed tab holds its seat |
| Authority | Client-authoritative | Rules bound shape, not legality; cheating is worth nothing here |
| Write protection | App Check, in scope now | The open write path is guarded by attestation, not obscurity |

**Why client-authoritative.** A server-authoritative version (callable
functions that roll and reduce) would need `reduce`, `board`, and `stats` on
the server — about 250 lines. The repo's existing pattern is deliberate
duplication with a "must match" comment (`src/core/leaderboard.ts` ↔
`functions/src/core.ts`), which works at 30 lines but would break `board.ts`'s
stated invariant that "rebalancing the game is edits to this file and nothing
else." That means extracting a shared workspace package: a repo restructure,
paid before we know the game is fun with four people. Because randomness is
already minted by the caller, moving to server authority later is a change of
*transport*, not of the game.

## Architecture

Holds to the repo's layer rule: `src/core/` is pure TypeScript with no Phaser
and no Firebase imports and full unit-test coverage; `src/scenes/` is glue;
`src/firebase.ts` is the only file that touches the SDK.

**New:**

- **`src/core/life/room.ts`** — the room model and its pure transitions.
- **`src/core/clientId.ts`** — a stable per-browser id.
- **`src/scenes/LifeLobbyScene.ts`** — the player page.

**Modified:**

- **`src/firebase.ts`** — `subscribeRoom` / `commitRoom`, and App Check init.
- **`src/scenes/LifeScene.ts`** — four tokens, turn banner, spectator mode,
  ranked result panel, room subscription.
- **`src/ui/lifeLayout.ts`** — per-player token offsets.
- **`src/core/life/board.ts`** — new UI strings in `UI_TEXT` only.
- **`src/games.ts`** — the 人生ゲーム entry's `sceneKey` becomes `'LifeLobby'`.
- **`src/main.ts`** — registers `LifeLobbyScene`.
- **`firestore.rules`** — a `rooms/life` block.

**Unchanged, and deliberately so:** `src/core/life/state.ts` and
`src/core/life/stats.ts`. Their existing tests must stay green untouched —
that is the evidence the seam was right.

`LifeScene`'s scene key stays `'Life'`, so `saveBest(this.scene.key, …)` keeps
writing `aoharu:best:Life` and existing local bests survive.

## Data Model

One Firestore document at **`rooms/life`**.

```ts
export const SEAT_COUNT = 4;
export const SEAT_LABELS = ['P1', 'P2', 'P3', 'P4'];

export interface Room {
  phase: 'lobby' | 'playing';
  /** Length SEAT_COUNT. The clientId holding each seat, or null. */
  seats: (string | null)[];
  /** Parallel to state.players: the clientId that owns each player. */
  owners: string[];
  /** Null while in the lobby. */
  state: LifeState | null;
  /** Optimistic-concurrency guard. Bumped only by `commitRoom`. */
  version: number;
}
```

There is no `updatedAt`. Manual-reset-only means nothing reads a timestamp, and
leaving it out keeps the security rules free of a `serverTimestamp` check.

### Seats, players, owners

Seats are a lobby concept; players are a core concept; `owners` is the bridge,
and it lives on the room so the reducer never learns that seats exist.

At `startMatch`, the claimed seats **in seat order** produce both arrays:

```
seats  = [cid-a7, null, cid-c2, null]
owners = [cid-a7, cid-c2]
state  = createLife(['P1', 'P3'])   // two players, not four
```

"Is it my turn" is then `owners[state.turn] === myClientId`, computed outside
`reduce`. A P1 + P3 match has two players and the reducer rotates between them
exactly as its existing two-player test already covers.

### Pure transitions — `src/core/life/room.ts`

Every function is `(room, …) → room`, total, and returns the room unchanged
rather than throwing when an action does not apply. A rejected action is
normal: two devices can tap the same button at the same time.

- `createRoom(): Room` — lobby, four null seats, empty owners, null state,
  version 0.
- `claimSeat(room, seat, clientId): Room` — lobby only; no-op if `seat` is out
  of range or held by another client. **A client holds at most one seat**:
  claiming a second releases the first.
- `releaseSeat(room, clientId): Room` — lobby only; clears any seat that
  client holds.
- `canStart(room): boolean` — lobby, and at least one claimed seat.
- `startMatch(room): Room` — no-op unless `canStart`. Sets phase `playing`,
  derives `owners` and `state` as above.
- `applySpin(room, action: LifeAction): Room` — no-op unless phase is
  `playing` and `state` is non-null. Delegates to `reduce`.
- `resetRoom(room: Room): Room` — a fresh lobby **carrying `room.version`
  forward**. Returning `createRoom()` directly would reset version to 0 and
  break the next commit's guard; this is the one trap in the module.
- `seatOf(room, clientId): number | null`
- `isMyTurn(room, clientId): boolean` — phase `playing`, state non-null, not
  `finished`, and `owners[state.turn] === clientId`.

`version` is preserved unchanged by all of these. Bumping it is a concurrency
concern owned by `commitRoom`, not game logic.

### Glue — `src/firebase.ts`

```ts
function subscribeRoom(onChange: (room: Room | null) => void): () => void;
async function commitRoom(next: Room, expectedVersion: number): Promise<boolean>;
```

`subscribeRoom` is `onSnapshot` over `doc(db, 'rooms', 'life')`, passing `null`
for a missing document. It returns its unsubscribe function.

`commitRoom` runs a transaction: read the document; commit only if the stored
`version` equals `expectedVersion` (or the document is absent and
`expectedVersion` is 0); write `{ ...next, version: expectedVersion + 1 }`.
Returns whether it committed. **A `false` return is not an error** — the room
moved under us, and the next snapshot carries the truth.

### Identity — `src/core/clientId.ts`

`getClientId(): string` returns a `crypto.randomUUID()` cached under
`aoharu:clientId` in `localStorage`, so a reload keeps your seat. Every touch
is guarded the way `core/highScore.ts` guards its own (Safari private mode
throws on write); if storage is unavailable the id lives in a module-level
variable for the session, and a reload costs the player their seat.

## Turn Flow

1. The acting client mints `roll` and `draw` from `Math.random`, folds them
   through `applySpin`, and calls `commitRoom(next, room.version)`.
2. Firestore delivers the new document to every connected client — one write,
   one read per listener.
3. Each device animates from `state.last`: roulette flicker, token walk, event
   popup. Every device sees the same animation, which is what `last` is for.
4. つぎへ dismisses the popup **locally only** and writes nothing. The next
   player can spin while another device still has a popup open.

Two rules keep rendering honest:

- **The first snapshot a scene receives renders without animation.** A
  spectator arriving mid-match, or a player reloading, would otherwise animate
  a turn they never saw. Every later snapshot animates its `last`.
- **Snapshots arriving mid-animation queue and play in order.** The scene
  holds a `LifeState[]` and drains it one animation at a time rather than
  snapping to the newest.

## Screens

### `LifeLobbyScene` (new)

Reached from the menu card. Draws the title プレイヤーをえらぶ, four seat
buttons, スタート and リセット.

Each seat button shows its label and one of 空 / あなた / 使用中. Tapping an
empty seat claims it; tapping your own releases it; a seat held by someone else
is inert. スタート is enabled exactly when `canStart` and commits `startMatch`.
リセット is always enabled and commits `resetRoom`.

The scene subscribes on `create` and **unsubscribes on `shutdown`** — a leaked
listener would keep billing reads after the scene is gone.

When a snapshot arrives with phase `playing`, the scene starts `Life`.

If the first snapshot shows a match already in progress, the scene goes
straight to `Life` as a spectator.

### `LifeScene` (modified)

- **Tokens**: one per player, up to four, parked in the four corners of a tile
  so they never overlap. `tokenCenter(tileIndex, playerIndex)` generalises the
  existing single-corner placement. Seat colours come from the game's own
  palette: `[0xffb347, 0x7ddf8f, 0x8fc7ff, 0xff8a8a]`.
- **Turn banner**: `あなたのばん` when it is yours, `P3 のばん` otherwise,
  `かんせん中` with no seat.
- **ルーレット**: enabled only when `isMyTurn` and no animation is in flight.
  Everyone else, and every spectator, sees it dimmed.
- **Stat HUD**: your own seat's six stats. With no seat, the acting player's.
- **リセット**: available from the board and the result panel — for a
  spectator it is the only way out.
- **Result panel**: every player ranked by `score(stats)`, descending, ties
  broken by player order, yours highlighted. `saveBest` records your own total;
  a spectator has no total and writes nothing.
- A snapshot with phase `lobby` (someone reset) starts `LifeLobby`.
- Subscribes and unsubscribes on the same lifecycle as the lobby.

## Security Rules and App Check

Rules can bound the document's *shape*; they cannot re-run `reduce`, so they
cannot tell a legal move from an invented one. That is the accepted
client-authoritative trade.

```
match /rooms/life {
  allow read: if true;
  allow create: if isValidRoom() && request.resource.data.version == 1;
  allow update: if isValidRoom()
                && request.resource.data.version == resource.data.version + 1;
  allow delete: if false;
}
```

`isValidRoom()` checks the exact key set (`hasOnly` and `hasAll`), `phase` in
`['lobby', 'playing']`, `seats` a list of size 4, `owners` a list of size ≤ 4,
and `version` an integer. The catch-all deny below stays as it is — Firestore
allows an operation if any rule allows it, which is how `leaderboards` already
works.

App Check bounds *who may write at all*, which is the exposure that matters:
`initializeAppCheck` with `ReCaptchaEnterpriseProvider`, before any Firestore
call. The site key is a public value and is committed alongside the existing
`apiKey`. In dev, `self.FIREBASE_APPCHECK_DEBUG_TOKEN = true` is set under
`import.meta.env.DEV` before init.

### Rollout order

Enforcement is switched on **last**, and only after evidence:

1. Deploy the `rooms/life` rules.
2. Ship the client with App Check registered but **enforcement off**
   (monitoring mode) for Firestore.
3. Verify: the 青鳥 leaderboard still loads, a four-device match plays through,
   and the App Check console shows verified requests.
4. Only then enable enforcement on Firestore.

Enforcing before step 3 would break the existing 青鳥 leaderboard for every
visitor if the registration is wrong.

## Cost

Firestore's always-free daily allowance — which Blaze keeps — is 50,000
document reads and 20,000 writes on the default database. A turn costs one
write and one read per connected client; the room is one document, so a turn is
one write regardless of how much state changed.

A four-player match runs roughly 28 turns (24 tiles, average roll 3.5), giving
~156 reads and ~38 writes including seat claims, start, reset and the initial
listener attach. The read quota binds first, at roughly **320 matches per
day**. These are estimates; the point is the order of magnitude.

The allowance is a cliff, not a cap: crossing it bills rather than stops, and
Firestore has no spend cap. That exposure is entirely about the open write
path, which is why App Check is in scope here rather than deferred.

## Error Handling

- **Commit loses the version race** → `commitRoom` returns false; the scene
  does nothing and re-renders from the next snapshot. No retry, no error UI.
- **Commit rejected by rules or App Check** → same path, plus a
  `console.warn`. Never retried in a loop.
- **Firestore unreachable** → the lobby shows せつぞくできません and disables
  the seats and スタート; the board keeps the last state it rendered with
  ルーレット dimmed. リセット stays live in both places — a seat or a match held
  by a closed tab is freed no other way — and so does メニューへ in the lobby,
  since leaving needs no network.
- **Document missing** → `subscribeRoom` yields `null` and the lobby renders
  `createRoom()`. The first commit expects version 0 and creates the document.
- **localStorage unavailable** → an in-memory client id; the player keeps their
  seat for the session and loses it on reload. Accepted.
- **A stale seat** (tab closed) → held until someone presses リセット. That is
  the chosen design, not a gap.
- **Solo match** → one player, one token; the result panel shows a single row.

## Testing Strategy

**Unit (Vitest, node, red/green per module) — `src/__tests__/lifeRoom.test.ts`:**

- `createRoom`: lobby, four null seats, empty owners, null state, version 0.
- `claimSeat`: claims an empty seat; is a no-op on a seat held by another
  client, on an out-of-range index, and when phase is `playing`; claiming a
  second seat releases the first.
- `releaseSeat`: clears the caller's seat only; no-op when they hold none.
- `canStart`: false with zero seats, true with one, true with four, false once
  phase is `playing`.
- `startMatch`: derives players from claimed seats **in seat order**; `owners`
  is parallel to `state.players`; a P1+P3 room yields two players named P1 and
  P3; no-op when `canStart` is false.
- `applySpin`: delegates to `reduce`; no-op in the lobby and on a null state.
- `resetRoom`: returns a fresh lobby **and preserves `version`**.
- `isMyTurn`: true only for the owner of `state.turn`; false for other
  clients, for a spectator, in the lobby, and on a finished state.
- Every transition preserves `version` unchanged.

**Unit — `src/__tests__/lifeLayout.test.ts` (extended):** four player offsets
on one tile are distinct, and every one lands inside the tile's bounds.

**Unit — `src/__tests__/lifeBoard.test.ts` (extended):** `LIFE_GLYPHS` covers
every new UI string (P1–P4, 空, あなた, 使用中, スタート, リセット, のばん,
かんせん中, プレイヤーをえらぶ, 位, せつぞくできません).

**Unchanged and must stay green:** `lifeState.test.ts` and `lifeStats.test.ts`,
edited in no way. Their passing is the evidence that the core needed no change.

**Manual (`pnpm dev`, two browser profiles side by side):**

- Two profiles claim P1 and P3; both lobbies show 使用中 for the other's seat.
- スタート from either profile opens the board on both.
- Only the current player's ルーレット is live; both devices animate the same
  roll, walk and event popup.
- つぎへ on one device does not affect the other.
- Reload mid-match: the reloading device rejoins its seat, renders the current
  position without animating, and can still take its turn.
- A third profile opening mid-match spectates, with リセット available.
- リセット from any device returns every device to the lobby.
- A solo run (one seat) plays through to the result panel.
- Every label renders in DotGothic16, not the fallback font.

CI gates (`pnpm test`, `pnpm build`, `pnpm lint`) unchanged.

## Out of Scope

- Room codes, matchmaking, lobby lists. One global room; two groups collide.
- Presence, disconnect detection, seat timeouts, mid-game joins.
- Chat, custom player names, CPU opponents.
- Server authority. The action shape already anticipates it; nothing here
  implements it.
- A leaderboard for 人生ゲーム — no `leaderboards/life` document, no
  `submitScore` call. `saveBest` stays local.
- Sound and music.
- Releasing the game. It stays `unreleased: true` behind `?debug=true`.
