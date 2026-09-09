# 人生ゲーム: カード — design

Approved in conversation, 2026-09-07. Idea #6 from the improvement list:
items/cards that add player agency to pure dice luck, including cards
aimed at other players.

## Goals

- Cards a player can hold and play: some help yourself, some attack an
  opponent.
- Two ways to get one: landing on a カードマス, or buying one at the
  start of your turn.
- All play happens in one timing window — your turn, before you throw —
  so the synced turn loop gains no interrupt phases.

## Non-goals (v1)

- No counter/defense play: attacks resolve immediately and おまもり does
  not block them (it blocks board events only).
- No trading, no discard, no card art beyond an icon, no reactive
  windows ("play after seeing the roll" is expressed as pre-declared or
  auto-triggering effects instead).
- No card interplay with the romance system or job pools.

## The cards

Six cards, uniform random draw (an infinite deck, like event pools).
`P = 100 × (stage + 1)` is the stage price used for money amounts.

| id | label | kind | effect |
|---|---|---|---|
| `boots` | スピードくつ | self | Next spin: roll +3 (stacks if played twice; overshoot clamps at ゴール as usual). |
| `charm` | おまもり | self | Persists until your next landing on a `bad` or `terrible` square: the event is not drawn, the charm is consumed, the popup step is skipped and the log says the charm fired. Triggered by the square's tier, not the drawn event. |
| `aim` | ねらいうち | self | Choose a face 1–6 when playing; your next spin uses that face regardless of what is thrown. |
| `mischief` | いじわる | attack | Target's next spin is forced to 1. |
| `bill` | せいきゅう書 | attack | Immediately transfer `P` from the target to you (target's money may go negative — money already may). |
| `stressball` | ストレス玉 | attack | Immediately give the target `20 × (stage + 1)` stress. |

Precedence when modifiers combine on one player: `forcedRoll` (from
ねらいうち or いじわる, last write wins) beats `rollDelta`; both clear on
the spin that consumes them. No per-turn play limit — the reducer stays
stateless about "already played this turn", and stacking two boots is a
legal, harmless combo.

## Acquisition

- **カードマス**: 2 squares per stage (all five stages) convert from
  existing `good` tiles, chosen so the board's good-majority invariant
  still holds. A card square has `tier: null` and `card: true`, its own
  icon and label glyph, and landing on it draws a random card instead of
  an event (no event popup; the turn log announces the draw).
- **Buying**: on your turn, before throwing (and not while 入試/就職 is
  owed), pay `P = 100 × (stage + 1)` to draw a random card. Any number
  of buys per turn until money or hand cap stops you.
- **Hand cap 3**: a draw or buy that would exceed it is refused by the
  reducer (landing on a full hand simply deals nothing).

## State & actions

`Player` gains:

- `cards: string[]` — hand, ≤ 3 card ids.
- `rollDelta: number` — pending spin bonus, usually 0.
- `forcedRoll: number | null` — pending forced face.
- `shield: boolean` — おまもり armed.

All absent on legacy documents and read through total helpers (empty
hand, 0, null, false) — the same pattern `job`/`graduated`/`partner`
use. `createLife` writes them explicitly.

New actions, gated in the reducer like `choose`/`exam` (a stale or
hand-built action changes nothing):

- `{ type: 'buy'; draw: number }` — turn player, pre-spin, affordable,
  hand not full. Deducts `P`, appends the drawn card.
- `{ type: 'play'; card: string; target?: number; face?: number }` —
  turn player, pre-spin, card in hand. `target` required for attack
  cards (a real, other, player index); `face` required for ねらいうち
  (1–6). Removes the card, applies the effect or writes the modifier.

Spin changes: roll becomes `forcedRoll ?? clamp(roll + rollDelta)`,
then both clear; on landing, an armed shield on a bad/terrible square
consumes itself instead of drawing.

`TurnLog` gains optional keys (absent, never undefined-valued, exactly
like `job`/`exam`):

- `card: { id: string; target?: number }` on a play log — born closed,
  announced by its own splash on every client (turnKind learns it).
- `bought: string` on a buy log — small announcement, no popup.
- `shielded: true` on a spin log whose event the charm ate — the scene
  splashes おまもり発動 instead of an event popup.

`isRenderable` bounds everything new: known card ids only, hand length,
finite bounded numbers, valid target indices. Firestore rules stay
shape-level as today.

## UI

- A カード button beside ルーレット with a count badge, enabled only on
  your turn before the throw (and hidden for spectators). It opens a
  hand panel: your cards with つかう, plus a かう row showing the stage
  price, greyed when unaffordable or full.
- Attack cards open a small target picker (the other seated players'
  names/colors). ねらいうち opens a face picker (1–6).
- A play is written through the room like every other action; all
  clients see the splash (「◯◯が いじわる を つかった → ◯◯に」).
  Buys announce quietly (banner line), shield firing gets its own
  splash.
- The panel follows the same overlay rules as ステータス (swallows game
  input, リセット/ステータス dimming per `boardButtons`); since it is
  the turn player's own and locally dismissible, it never strands the
  table.
- New labels and UI copy join the glyph preload (card labels derived
  like event labels; fixed copy added to `UI_TEXT`).

## Testing

TDD throughout, red first:

- Reducer: each card's effect; modifier consumption and clearing;
  forcedRoll-beats-delta; shield consumes only on bad/terrible and only
  once; buy price, refusals (not your turn, mid-popup, exam/choose owed,
  empty hand, unknown card, full hand, unaffordable, bad target, bad
  face); legacy documents (absent fields) keep working; determinism.
- Board: exactly 2 card squares per stage, endpoints untouched, good
  majority still holds, card squares deal no event.
- `isRenderable`: accepts well-shaped new fields, rejects malformed
  hands/modifiers/log keys.
- UI helpers (pure): hand panel model, target/face picker gating,
  turnKind separating play/buy/spin, glyph coverage.
