# 人生ゲーム Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Playable cards for 人生ゲーム — self cards (roll bonus, shield, pick-your-face) and attack cards (force a 1, take money, give stress), acquired from カードマス squares or bought at turn start.

**Architecture:** Cards are a new pure module (`cards.ts`) plus optional fields on `Player` and two new reducer actions (`buy`, `play`), all folded deterministically like every existing action. Effects are either instant or small pending-modifier fields (`rollDelta`, `forcedRoll`, `shield`) that the spin path consumes and clears. UI is a hand panel opened from a カード button, writing through the room exactly like ルーレット.

**Tech Stack:** TypeScript, Phaser 3, Vitest, Firestore document sync (existing `commitRoom` optimistic concurrency). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-09-07-life-cards-design.md`

## Global Constraints

- Worktree: `/Users/hokita/ghq/github.com/hokita/aoharu/.worktrees/life-cards`, branch `life-cards`. All commands run there.
- Red/green TDD: write the failing test, run it, watch it fail, then implement.
- Every reducer transition is **total**: an illegal action returns the state unchanged (`toBe`-identical), never throws.
- Firestore rejects `undefined`-valued fields: optional log/player keys are **absent**, never `undefined`.
- Legacy documents (rooms written by older bundles) lack the new fields entirely; every reader must treat absence as empty hand / 0 / null / false. Follow the `partnerOf`/`childrenOf` pattern in `src/core/life/romance.ts:187-201`.
- Randomness is minted by the caller and carried in the action (`draw` in [0,1]); the reducer never calls `Math.random`.
- All user-visible text must be covered by `LIFE_GLYPHS` (`src/core/life/board.ts`) — derived labels are automatic, fixed UI copy goes into `UI_TEXT`.
- After every task: `npx vitest run` green before committing.
- Commit messages end with `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.

## File Structure

- Create `src/core/life/cards.ts` — card catalogue, draw, prices, total player-field readers. One responsibility: everything about cards that needs no game state.
- Create `src/ui/lifeCards.ts` — pure hand-panel/picker view models (what to draw; the scene draws it).
- Create `src/__tests__/lifeCards.test.ts` — tests for both of the above.
- Modify `src/core/life/state.ts` — `Player` fields, `LifeAction` variants, `buy`/`play` branches, spin consumption.
- Modify `src/core/life/board.ts` — カードマス squares, glyphs.
- Modify `src/core/life/room.ts` — `applyBuy`/`applyPlay` wrappers, `canUseCards`, `isRenderable` bounds.
- Modify `src/ui/lifeEvent.ts` — `turnKind` learns play/buy logs; `OpenPanels` learns the hand panel.
- Modify `src/scenes/LifeScene.ts` — カード button, hand panel, pickers, splash.
- Modify existing tests that pin shapes this feature widens: `lifeState.test.ts`, `lifeBoard.test.ts`, `lifeRoom.test.ts`, `lifeEvent.test.ts`.

---

### Task 1: Card catalogue (`cards.ts`)

**Files:**
- Create: `src/core/life/cards.ts`
- Test: `src/__tests__/lifeCards.test.ts`

**Interfaces:**
- Consumes: nothing (leaf module; no imports from state/board/room).
- Produces (later tasks import these exact names):
  - `type CardKind = 'self' | 'attack'`
  - `interface Card { id: string; label: string; kind: CardKind }`
  - `const CARDS: Card[]` (6 cards, ids: `boots`, `charm`, `aim`, `mischief`, `bill`, `stressball`)
  - `cardById(id: unknown): Card | null` — total over garbage
  - `drawCard(draw: number): Card` — clamped like `drawEvent`
  - `const HAND_CAP = 3`
  - `buyPrice(stage: number): number` = `100 * (stage + 1)`
  - `billAmount(stage: number): number` = `buyPrice(stage)`
  - `stressAmount(stage: number): number` = `20 * (stage + 1)`
  - `handOf(player: { cards?: unknown }): string[]` — total reader, absent → `[]`
  - `rollDeltaOf(player: { rollDelta?: unknown }): number` — absent/garbage → 0
  - `forcedRollOf(player: { forcedRoll?: unknown }): number | null` — absent/garbage → null; only integers 1..6 pass
  - `shieldOf(player: { shield?: unknown }): boolean` — absent/garbage → false

- [ ] **Step 1: Write the failing tests**

Create `src/__tests__/lifeCards.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import {
  billAmount,
  buyPrice,
  CARDS,
  cardById,
  drawCard,
  forcedRollOf,
  HAND_CAP,
  handOf,
  rollDeltaOf,
  shieldOf,
  stressAmount,
} from '../core/life/cards';

describe('CARDS', () => {
  it('is the six cards of v1, self and attack', () => {
    expect(CARDS.map((card) => card.id)).toEqual([
      'boots',
      'charm',
      'aim',
      'mischief',
      'bill',
      'stressball',
    ]);
    expect(CARDS.filter((card) => card.kind === 'attack').map((card) => card.id)).toEqual([
      'mischief',
      'bill',
      'stressball',
    ]);
  });

  it('labels every card', () => {
    for (const card of CARDS) expect(card.label.length).toBeGreaterThan(0);
  });
});

describe('cardById', () => {
  it('finds a card by id and answers null over garbage', () => {
    expect(cardById('boots')?.label).toBe('スピードくつ');
    for (const garbage of ['ninja', null, undefined, 3, {}, []]) {
      expect(cardById(garbage)).toBeNull();
    }
  });
});

describe('drawCard', () => {
  it('reaches every card across the range', () => {
    const drawn = new Set(CARDS.map((_, i) => drawCard((i + 0.5) / CARDS.length)));
    expect(drawn.size).toBe(CARDS.length);
  });

  it('stays inside the deck for a draw of exactly 1', () => {
    expect(drawCard(1)).toBe(CARDS[CARDS.length - 1]);
    expect(drawCard(0)).toBe(CARDS[0]);
  });
});

describe('prices', () => {
  it('scale by stage', () => {
    expect(buyPrice(0)).toBe(100);
    expect(buyPrice(4)).toBe(500);
    expect(billAmount(2)).toBe(300);
    expect(stressAmount(0)).toBe(20);
    expect(stressAmount(4)).toBe(100);
  });

  it('caps the hand at three', () => {
    expect(HAND_CAP).toBe(3);
  });
});

// The readers are the `partnerOf` pattern: a legacy document has none of
// these keys, and garbage off the network must read as the empty value.
describe('total readers', () => {
  it('read an absent or malformed hand as empty', () => {
    expect(handOf({})).toEqual([]);
    expect(handOf({ cards: 'nope' })).toEqual([]);
    expect(handOf({ cards: ['boots', 3, 'charm', null] })).toEqual(['boots', 'charm']);
  });

  it('read modifiers with safe defaults', () => {
    expect(rollDeltaOf({})).toBe(0);
    expect(rollDeltaOf({ rollDelta: 3 })).toBe(3);
    expect(rollDeltaOf({ rollDelta: Number.NaN })).toBe(0);
    expect(forcedRollOf({})).toBeNull();
    expect(forcedRollOf({ forcedRoll: 1 })).toBe(1);
    expect(forcedRollOf({ forcedRoll: 9 })).toBeNull();
    expect(forcedRollOf({ forcedRoll: 2.5 })).toBeNull();
    expect(shieldOf({})).toBe(false);
    expect(shieldOf({ shield: true })).toBe(true);
    expect(shieldOf({ shield: 'yes' })).toBe(false);
  });
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run src/__tests__/lifeCards.test.ts`
Expected: FAIL — module `../core/life/cards` does not exist.

- [ ] **Step 3: Implement `src/core/life/cards.ts`**

```ts
// The cards a player can hold, and everything about them that needs no
// game state. Balance edits live here, the way event balance lives in
// board.ts.

export type CardKind = 'self' | 'attack';

export interface Card {
  id: string;
  label: string;
  kind: CardKind;
}

/** The whole deck — a draw picks uniformly, like an event pool. */
export const CARDS: Card[] = [
  { id: 'boots', label: 'スピードくつ', kind: 'self' },
  { id: 'charm', label: 'おまもり', kind: 'self' },
  { id: 'aim', label: 'ねらいうち', kind: 'self' },
  { id: 'mischief', label: 'いじわる', kind: 'attack' },
  { id: 'bill', label: 'せいきゅう書', kind: 'attack' },
  { id: 'stressball', label: 'ストレスだま', kind: 'attack' },
];

/** The card `id` names, or null — total over garbage off the network. */
export function cardById(id: unknown): Card | null {
  if (typeof id !== 'string') return null;
  return CARDS.find((card) => card.id === id) ?? null;
}

/** A draw in [0,1] → a card; clamped like drawEvent, for the same reason. */
export function drawCard(draw: number): Card {
  return CARDS[Math.min(CARDS.length - 1, Math.floor(draw * CARDS.length))];
}

/** A hand never holds more than this; a draw over it deals nothing. */
export const HAND_CAP = 3;

/** What a card costs at the shop, escalating with the stage's stakes. */
export function buyPrice(stage: number): number {
  return 100 * (stage + 1);
}

/** What せいきゅう書 moves — the same stage money as the shop. */
export function billAmount(stage: number): number {
  return buyPrice(stage);
}

/** What ストレスだま inflicts. */
export function stressAmount(stage: number): number {
  return 20 * (stage + 1);
}

// The readers below are the `partnerOf` pattern (see romance.ts): a
// document from before cards existed has none of these keys, and garbage
// off the network must read as the empty value, never throw.

/** The player's hand: known-shaped entries only; absent reads as empty. */
export function handOf(player: { cards?: unknown }): string[] {
  const cards = player?.cards;
  if (!Array.isArray(cards)) return [];
  return cards.filter((id): id is string => typeof id === 'string');
}

/** Pending spin bonus; absent or garbage reads as 0. */
export function rollDeltaOf(player: { rollDelta?: unknown }): number {
  const delta = player?.rollDelta;
  return typeof delta === 'number' && Number.isFinite(delta) ? delta : 0;
}

/** Pending forced face; only a real face 1..6 counts. */
export function forcedRollOf(player: { forcedRoll?: unknown }): number | null {
  const face = player?.forcedRoll;
  return typeof face === 'number' && Number.isInteger(face) && face >= 1 && face <= 6
    ? face
    : null;
}

/** Whether おまもり is armed; absent or garbage reads as unarmed. */
export function shieldOf(player: { shield?: unknown }): boolean {
  return player?.shield === true;
}
```

Note: `handOf` filters rather than rejecting wholesale — a hand with one
junk entry keeps its good cards. `6` is written literally rather than
importing `ROULETTE_MAX` to keep this module a leaf (state.ts will import
cards.ts; the reverse import would be a cycle).

- [ ] **Step 4: Run to green**

Run: `npx vitest run src/__tests__/lifeCards.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/life/cards.ts src/__tests__/lifeCards.test.ts
git commit -m "人生ゲーム: カードのカタログと合計リーダー

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 2: Player fields

**Files:**
- Modify: `src/core/life/state.ts` (the `Player` interface and `createLife`)
- Test: `src/__tests__/lifeState.test.ts` (the `createLife` describe block)

**Interfaces:**
- Consumes: nothing new.
- Produces: `Player` gains `cards: string[]`, `rollDelta: number`, `forcedRoll: number | null`, `shield: boolean`; `createLife` initializes them to `[]`, `0`, `null`, `false`. Later tasks read them ONLY through Task 1's total readers.

- [ ] **Step 1: Update the createLife test to expect the new fields (red)**

In `src/__tests__/lifeState.test.ts`, the first test under `describe('createLife')` asserts the full player shape with `toEqual`. Add the four new fields to the expected object (order does not matter to `toEqual`):

```ts
    expect(state.players).toEqual([
      {
        id: 'p0',
        name: 'あなた',
        position: 0,
        stats: START_STATS,
        goal: false,
        job: null,
        graduated: null,
        partner: 'none',
        children: 0,
        cards: [],
        rollDelta: 0,
        forcedRoll: null,
        shield: false,
      },
    ]);
```

(Copy the current expected object from the file and add the last four keys — `partner`/`children` already exist post-romance; keep whatever is there.)

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run src/__tests__/lifeState.test.ts -t createLife`
Expected: FAIL — received object lacks `cards` etc.

- [ ] **Step 3: Implement**

In `src/core/life/state.ts`, extend the `Player` interface (after `children`):

```ts
  /** Card ids in hand, ≤ HAND_CAP. Absent on a legacy document; read via handOf. */
  cards: string[];
  /** Pending spin bonus from スピードくつ. Absent on a legacy document; read via rollDeltaOf. */
  rollDelta: number;
  /** Pending forced face from ねらいうち/いじわる. Absent on a legacy document; read via forcedRollOf. */
  forcedRoll: number | null;
  /** おまもり armed. Absent on a legacy document; read via shieldOf. */
  shield: boolean;
```

And in `createLife`'s player literal add:

```ts
      cards: [],
      rollDelta: 0,
      forcedRoll: null,
      shield: false,
```

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run`
Expected: PASS (only `createLife` pinned the exact shape; other tests build players from `createLife`). If any other `toEqual` on a full player object fails, add the same four fields there.

- [ ] **Step 5: Commit**

```bash
git add src/core/life/state.ts src/__tests__/lifeState.test.ts
git commit -m "人生ゲーム: プレイヤーが手札と保留効果を持つ

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 3: カードマス squares on the board

**Files:**
- Modify: `src/core/life/board.ts`
- Test: `src/__tests__/lifeBoard.test.ts`

**Interfaces:**
- Consumes: `CARDS` from Task 1 (for glyphs).
- Produces: `Square` gains optional `card?: true`; card squares are `{ label: 'カード', tier: null, card: true }`; exactly 2 per stage. `LIFE_GLYPHS` covers card labels.

- [ ] **Step 1: Write the failing tests**

In `src/__tests__/lifeBoard.test.ts`, add inside `describe('STAGES')`:

```ts
  // カードマス deal a card, not an event: tier stays null and the label is
  // drawn on the tile the way the endpoints' labels are.
  describe.each(stageCases)('%s card squares', (_name, stage) => {
    const cardSquares = stage.board.filter((square) => square.card === true);

    it('has exactly two, neither at an endpoint', () => {
      expect(cardSquares).toHaveLength(2);
      expect(stage.board[0].card).toBeUndefined();
      expect(stage.board[GOAL_INDEX].card).toBeUndefined();
    });

    it('labels them カード with no tier', () => {
      for (const square of cardSquares) {
        expect(square.label).toBe('カード');
        expect(square.tier).toBeNull();
      }
    });
  });
```

Then fix the three existing per-stage tests this widens (same describe block):

1. `'leaves the endpoints eventless and gives every other square a tier'` — card squares are also tierless now:

```ts
    it('leaves the endpoints and card squares eventless, tiers on the rest', () => {
      expect(stage.board[0].tier).toBeNull();
      expect(stage.board[GOAL_INDEX].tier).toBeNull();
      expect(tiersOf(stage)).toHaveLength(STAGE_LENGTH - 4);
    });
```

2. `'labels only the endpoints — the rest are read from their tier icon'` becomes:

```ts
    it('labels only the endpoints and the card squares', () => {
      expect(stage.board.filter((square) => square.label.length > 0)).toHaveLength(4);
    });
```

3. `'lands on a good square more often than a bad one'` — unchanged code, but it now runs over 18 tiered squares; it must still pass (the converted squares were `good`, chosen to preserve the majority).

Also extend the glyph test list: in `describe('LIFE_GLYPHS')` add:

```ts
  it('covers every card label', () => {
    const labels = CARDS.map((card) => card.label).join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
```

with `import { CARDS } from '../core/life/cards';` at the top.

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run src/__tests__/lifeBoard.test.ts`
Expected: FAIL — no `card` squares exist, glyphs missing.

- [ ] **Step 3: Implement in `src/core/life/board.ts`**

1. Extend `Square`:

```ts
export interface Square {
  /** Drawn on the tile. The endpoints and カードマス have one. */
  label: string;
  /** Which pool this square draws from; null on the endpoints and カードマス. */
  tier: Tier | null;
  /** Landing here deals a card instead of an event. */
  card?: true;
}
```

2. Add next to `tile`:

```ts
const cardTile = (): Square => ({ label: 'カード', tier: null, card: true });
```

3. In each of the five stages' `ends([...])` lists, replace two `tile('good')` entries with `cardTile()`. Pick the 4th and 15th entries of each middle list when they are `good`; where they are not, pick the nearest `good` entries — the tests pin only "exactly two, not endpoints, good-majority still holds", so any two `good` conversions per stage that keep the majority test green are correct.

4. Derive card glyphs — `LIFE_GLYPHS` already appends `square.label`, which now covers `カード`; add the deck labels by importing and appending:

```ts
import { CARDS } from './cards';
```

and change the end of the `LIFE_GLYPHS` expression to:

```ts
  ).join('') +
  CARDS.map((card) => card.label).join('') +
  UI_TEXT;
```

- [ ] **Step 4: Run to green**

Run: `npx vitest run src/__tests__/lifeBoard.test.ts && npx vitest run`
Expected: PASS. If `'lands on a good square more often than a bad one'` fails for a stage, you converted from the wrong tier — convert `good` tiles only.

- [ ] **Step 5: Commit**

```bash
git add src/core/life/board.ts src/__tests__/lifeBoard.test.ts
git commit -m "人生ゲーム: 盤面にカードマスをおく

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 4: The buy action

**Files:**
- Modify: `src/core/life/state.ts`
- Test: `src/__tests__/lifeState.test.ts`

**Interfaces:**
- Consumes: `buyPrice`, `drawCard`, `handOf`, `HAND_CAP` from Task 1.
- Produces:
  - `LifeAction` gains `| { type: 'buy'; draw: number }`
  - `canBuy(state: LifeState): boolean` exported — the UI's gate
  - `TurnLog` gains `bought?: string` (absent on every other log kind)
  - Buying does **not** pass the turn: the buyer still spins.

- [ ] **Step 1: Write the failing tests**

Add to `src/__tests__/lifeState.test.ts` (imports: add `canBuy` to the state import; add `import { buyPrice, CARDS, drawCard, HAND_CAP } from '../core/life/cards';`):

```ts
describe('the buy action', () => {
  const buy = (state: LifeState, draw = 0): LifeState => reduce(state, { type: 'buy', draw });

  it('sells the drawn card, charges the stage price, and keeps the turn', () => {
    const state = buy(createLife(['あなた', 'あいて']), 0.99);

    expect(state.players[0].cards).toEqual([drawCard(0.99).id]);
    expect(state.players[0].stats.money).toBe(START_STATS.money - buyPrice(0));
    expect(state.turn).toBe(0); // still the buyer's turn — they haven't thrown
  });

  it('mints a closed log naming the card, moving nobody', () => {
    const state = buy(createLife(['あなた']), 0);

    expect(state.last).toEqual({
      player: 0,
      roll: 0,
      from: 0,
      to: 0,
      event: null,
      advancedFrom: null,
      step: 2,
      bought: drawCard(0).id,
    });
  });

  it('refuses a buyer who cannot pay', () => {
    const base = createLife(['あなた']);
    const broke: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, stats: { ...p.stats, money: buyPrice(0) - 1 } })),
    };

    expect(buy(broke)).toBe(broke);
    expect(canBuy(broke)).toBe(false);
  });

  it('refuses a full hand', () => {
    const base = createLife(['あなた']);
    const full: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, cards: ['boots', 'boots', 'boots'] })),
    };

    expect(full.players[0].cards).toHaveLength(HAND_CAP);
    expect(buy(full)).toBe(full);
  });

  it('refuses a bad draw and a finished match', () => {
    const fresh = createLife(['あなた']);
    for (const draw of [-0.1, 1.1, Number.NaN]) {
      expect(reduce(fresh, { type: 'buy', draw })).toBe(fresh);
    }
    const done: LifeState = { ...fresh, finished: true };
    expect(buy(done)).toBe(done);
  });

  it('waits its turn behind 入試 and 就職', () => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);

    expect(mustExam(state)).toBe(true);
    expect(buy(state)).toBe(state);
    expect(canBuy(state)).toBe(false);
  });

  it('a spin log carries no bought key at all', () => {
    const landed = spin(createLife(['あなた']), 3, 0);

    expect(landed.last !== null && 'bought' in landed.last).toBe(false);
  });
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run src/__tests__/lifeState.test.ts -t "the buy action"`
Expected: FAIL — no `buy` action type / `canBuy` not exported.

- [ ] **Step 3: Implement in `src/core/life/state.ts`**

1. Imports: add `buyPrice, drawCard, handOf, HAND_CAP` from `./cards`.
2. `LifeAction` gains `| { type: 'buy'; draw: number }`.
3. `TurnLog` gains (below `exam`, same absent-not-undefined comment style):

```ts
  /**
   * The card just bought (or drawn from a カードマス, on a spin log) —
   * present only when a card changed hands; absent on every other kind
   * (never `undefined`-valued: Firestore rejects that).
   */
  bought?: string;
```

4. Add above `reduce`:

```ts
/**
 * Whether the turn player may buy a card right now: their own pre-spin
 * window, with room in the hand and money for the stage price. The same
 * gates that block a spin (入試, 就職, finished) block the shop.
 */
export function canBuy(state: LifeState): boolean {
  if (state.finished || mustChoose(state) || mustExam(state)) return false;

  const player = state.players[state.turn];
  if (player == null) return false;
  return handOf(player).length < HAND_CAP && player.stats.money >= buyPrice(state.stage);
}

/** Sells the turn player a card. Total: an illegal buy changes nothing. */
function buyCard(state: LifeState, draw: number): LifeState {
  if (!canBuy(state)) return state;
  if (typeof draw !== 'number' || !(draw >= 0 && draw <= 1)) return state;

  const index = state.turn;
  const player = state.players[index];
  const card = drawCard(draw);
  const players = state.players.map((p, i) =>
    i === index
      ? {
          ...p,
          cards: [...handOf(p), card.id],
          stats: { ...p.stats, money: p.stats.money - buyPrice(state.stage) },
        }
      : p,
  );
  return {
    ...state,
    players,
    // The turn does NOT pass: buying happens before the buyer's own throw.
    last: {
      player: index,
      roll: 0,
      from: player.position,
      to: player.position,
      event: null,
      advancedFrom: null,
      step: 2,
      bought: card.id,
    },
  };
}
```

5. In `reduce`, add before the spin handling:

```ts
  if (action.type === 'buy') return buyCard(state, action.draw);
```

(Place it with the other early branches, alongside `advance`/`choose`/`exam`.)

- [ ] **Step 4: Run to green**

Run: `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/life/state.ts src/__tests__/lifeState.test.ts
git commit -m "人生ゲーム: ターンのはじめにカードを買える

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 5: The play action — self cards

**Files:**
- Modify: `src/core/life/state.ts`
- Test: `src/__tests__/lifeState.test.ts`

**Interfaces:**
- Consumes: `cardById`, `handOf`, `rollDeltaOf`, `forcedRollOf` from Task 1; `canBuy`'s gate pattern.
- Produces:
  - `LifeAction` gains `| { type: 'play'; card: string; target?: number; face?: number }`
  - `canPlay(state: LifeState): boolean` exported (same gates as `canBuy` minus money/hand-room; true whenever the turn player holds any card in their pre-spin window)
  - `TurnLog` gains `card?: { id: string; target?: number; left: number }`
  - Effects: `boots` → `rollDelta + 3`; `charm` → `shield: true`; `aim` (requires `face` 1..6) → `forcedRoll: face`.

- [ ] **Step 1: Write the failing tests**

Add to `src/__tests__/lifeState.test.ts` (import `canPlay` from state):

```ts
describe('playing self cards', () => {
  /** A fresh two-player game with `hand` in player 0's hand. */
  const holding = (...hand: string[]): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: hand } : p)),
    };
  };
  const play = (state: LifeState, card: string, extra?: { target?: number; face?: number }) =>
    reduce(state, { type: 'play', card, ...extra });

  it('スピードくつ banks +3 for the next spin and stacks', () => {
    const once = play(holding('boots', 'boots'), 'boots');
    expect(once.players[0].rollDelta).toBe(3);
    expect(once.players[0].cards).toEqual(['boots']);
    expect(once.turn).toBe(0); // playing does not pass the turn

    const twice = play(once, 'boots');
    expect(twice.players[0].rollDelta).toBe(6);
    expect(twice.players[0].cards).toEqual([]);
  });

  it('おまもり arms the shield', () => {
    const state = play(holding('charm'), 'charm');
    expect(state.players[0].shield).toBe(true);
    expect(state.players[0].cards).toEqual([]);
  });

  it('ねらいうち forces the chosen face', () => {
    const state = play(holding('aim'), 'aim', { face: 5 });
    expect(state.players[0].forcedRoll).toBe(5);
  });

  it('refuses ねらいうち without a real face', () => {
    for (const face of [undefined, 0, 7, 2.5, Number.NaN] as const) {
      const state = holding('aim');
      expect(play(state, 'aim', { face })).toBe(state);
    }
  });

  it('mints a closed log naming the card and what is left', () => {
    const state = play(holding('charm', 'boots'), 'charm');

    expect(state.last).toEqual({
      player: 0,
      roll: 0,
      from: 0,
      to: 0,
      event: null,
      advancedFrom: null,
      step: 2,
      card: { id: 'charm', left: 1 },
    });
  });

  it('refuses a card not in hand, and an unknown card', () => {
    const empty = holding();
    expect(play(empty, 'boots')).toBe(empty);
    const state = holding('boots');
    expect(play(state, 'ninja')).toBe(state);
  });

  it('removes one copy, not every copy', () => {
    const state = play(holding('boots', 'boots'), 'boots');
    expect(state.players[0].cards).toEqual(['boots']);
  });

  it('waits its turn behind 入試, and canPlay agrees', () => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);
    const armed: LifeState = {
      ...state,
      players: state.players.map((p) => ({ ...p, cards: ['boots'] })),
    };

    expect(play(armed, 'boots')).toBe(armed);
    expect(canPlay(armed)).toBe(false);
    expect(canPlay(holding('boots'))).toBe(true);
    expect(canPlay(holding())).toBe(false);
  });
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run src/__tests__/lifeState.test.ts -t "playing self cards"`
Expected: FAIL.

- [ ] **Step 3: Implement in `src/core/life/state.ts`**

1. Import `cardById` (extend the `./cards` import).
2. `LifeAction` gains `| { type: 'play'; card: string; target?: number; face?: number }`.
3. `TurnLog` gains:

```ts
  /**
   * The card just played — present only on a play log. `left` is how many
   * cards remain in that hand, which makes two identical back-to-back
   * plays distinct turns for `turnKind`; `target` names the victim of an
   * attack card and is absent on a self card.
   */
  card?: { id: string; target?: number; left: number };
```

4. Add:

```ts
/**
 * Whether the turn player may play a card right now: their own pre-spin
 * window with anything in hand. The gates are `canBuy`'s, minus money.
 */
export function canPlay(state: LifeState): boolean {
  if (state.finished || mustChoose(state) || mustExam(state)) return false;

  const player = state.players[state.turn];
  return player != null && handOf(player).length > 0;
}

/** Plays one card from the turn player's hand. Total: illegal → unchanged. */
function playCard(state: LifeState, action: { card: string; target?: number; face?: number }): LifeState {
  if (!canPlay(state)) return state;

  const index = state.turn;
  const player = state.players[index];
  const card = cardById(action.card);
  const at = handOf(player).indexOf(action.card);
  if (card === null || at === -1) return state;

  // Each card resolves to a per-player patch; attack cards fill `hits` for
  // the target too. Task 6 adds the attack branch — until then attack
  // cards fall through to `return state`.
  let self: Partial<Player>;
  if (card.id === 'boots') {
    self = { rollDelta: rollDeltaOf(player) + 3 };
  } else if (card.id === 'charm') {
    self = { shield: true };
  } else if (card.id === 'aim') {
    const face = action.face;
    if (typeof face !== 'number' || !Number.isInteger(face) || face < 1 || face > ROULETTE_MAX) {
      return state;
    }
    self = { forcedRoll: face };
  } else {
    return state;
  }

  const hand = handOf(player);
  const cards = [...hand.slice(0, at), ...hand.slice(at + 1)];
  const players = state.players.map((p, i) => (i === index ? { ...p, ...self, cards } : p));
  return {
    ...state,
    players,
    // The turn does NOT pass: cards are played before the player's own throw.
    last: {
      player: index,
      roll: 0,
      from: player.position,
      to: player.position,
      event: null,
      advancedFrom: null,
      step: 2,
      card: { id: card.id, left: cards.length },
    },
  };
}
```

(Import `rollDeltaOf` too.) Wire into `reduce`:

```ts
  if (action.type === 'play') return playCard(state, action);
```

- [ ] **Step 4: Run to green**

Run: `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/life/state.ts src/__tests__/lifeState.test.ts
git commit -m "人生ゲーム: 自分にきくカードをつかえる

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 6: The play action — attack cards

**Files:**
- Modify: `src/core/life/state.ts` (inside `playCard`)
- Test: `src/__tests__/lifeState.test.ts`

**Interfaces:**
- Consumes: `billAmount`, `stressAmount` from Task 1; Task 5's `playCard` skeleton.
- Produces: `mischief` → target `forcedRoll: 1`; `bill` → `billAmount(stage)` moves target→self; `stressball` → target stress `+ stressAmount(stage)`. Log carries `card: { id, target, left }`.

- [ ] **Step 1: Write the failing tests**

Add to `src/__tests__/lifeState.test.ts` (import `billAmount`, `stressAmount` from cards):

```ts
describe('playing attack cards', () => {
  const armed = (card: string): LifeState => {
    const base = createLife(['あなた', 'あいて', 'だれか']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: [card] } : p)),
    };
  };
  const play = (state: LifeState, card: string, target?: number) =>
    reduce(state, { type: 'play', card, target });

  it('いじわる forces the target to a 1', () => {
    const state = play(armed('mischief'), 'mischief', 1);

    expect(state.players[1].forcedRoll).toBe(1);
    expect(state.players[0].forcedRoll).toBeNull();
    expect(state.players[0].cards).toEqual([]);
    expect(state.turn).toBe(0);
  });

  it('せいきゅう書 moves the stage price from target to player', () => {
    const state = play(armed('bill'), 'bill', 2);

    expect(state.players[0].stats.money).toBe(START_STATS.money + billAmount(0));
    expect(state.players[2].stats.money).toBe(START_STATS.money - billAmount(0));
    expect(state.players[1].stats.money).toBe(START_STATS.money);
  });

  it('ストレスだま lands stage-scaled stress on the target alone', () => {
    const state = play(armed('stressball'), 'stressball', 1);

    expect(state.players[1].stats.stress).toBe(stressAmount(0));
    expect(state.players[0].stats.stress).toBe(0);
  });

  it('names the victim in the log', () => {
    const state = play(armed('mischief'), 'mischief', 1);

    expect(state.last?.card).toEqual({ id: 'mischief', target: 1, left: 0 });
  });

  it('refuses a missing, self, or out-of-range target', () => {
    for (const target of [undefined, 0, 3, -1, 1.5] as const) {
      const state = armed('bill');
      expect(play(state, 'bill', target)).toBe(state);
    }
  });
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run src/__tests__/lifeState.test.ts -t "playing attack cards"`
Expected: FAIL — attack ids currently fall through to `return state`.

- [ ] **Step 3: Implement**

In `playCard`, replace the final `} else { return state; }` with the attack branch. The per-player patch model grows a `hit` patch applied to the target:

```ts
  let self: Partial<Player> = {};
  let hit: Partial<Player> | null = null;
  let target: number | undefined;
  if (card.kind === 'attack') {
    target = action.target;
    if (
      typeof target !== 'number' ||
      !Number.isInteger(target) ||
      target < 0 ||
      target >= state.players.length ||
      target === index
    ) {
      return state;
    }
    const victim = state.players[target];
    if (card.id === 'mischief') {
      hit = { forcedRoll: 1 };
    } else if (card.id === 'bill') {
      const amount = billAmount(state.stage);
      self = { stats: { ...player.stats, money: player.stats.money + amount } };
      hit = { stats: { ...victim.stats, money: victim.stats.money - amount } };
    } else {
      // stressball — the deck has no other attack ids; cardById vetted it.
      hit = { stats: { ...victim.stats, stress: victim.stats.stress + stressAmount(state.stage) } };
    }
  } else if (card.id === 'boots') {
    self = { rollDelta: rollDeltaOf(player) + 3 };
  } else if (card.id === 'charm') {
    self = { shield: true };
  } else {
    // aim — the deck's only remaining self id.
    const face = action.face;
    if (typeof face !== 'number' || !Number.isInteger(face) || face < 1 || face > ROULETTE_MAX) {
      return state;
    }
    self = { forcedRoll: face };
  }

  const hand = handOf(player);
  const cards = [...hand.slice(0, at), ...hand.slice(at + 1)];
  const players = state.players.map((p, i) => {
    if (i === index) return { ...p, ...self, cards };
    if (hit !== null && i === target) return { ...p, ...hit };
    return p;
  });
```

And build the log's card object with the target when present (absent, never undefined-valued):

```ts
      card: { id: card.id, left: cards.length, ...(target === undefined ? {} : { target }) },
```

- [ ] **Step 4: Run to green**

Run: `npx vitest run`
Expected: PASS — including Task 5's tests (the refactor must not change self-card behavior; the earlier `card: { id, left }` log shape still matches because `target` is spread in only when defined).

- [ ] **Step 5: Commit**

```bash
git add src/core/life/state.ts src/__tests__/lifeState.test.ts
git commit -m "人生ゲーム: 相手をねらうカードをつかえる

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 7: The spin consumes modifiers and カードマス deal cards

**Files:**
- Modify: `src/core/life/state.ts` (the spin branch of `reduce`)
- Test: `src/__tests__/lifeState.test.ts`

**Interfaces:**
- Consumes: `forcedRollOf`, `rollDeltaOf`, `shieldOf`, `drawCard`, `handOf`, `HAND_CAP` from Task 1.
- Produces:
  - Effective roll = `forcedRollOf(player) ?? max(1, roll + rollDeltaOf(player))`; both fields cleared on the mover by every spin.
  - おまもり: landing on a `bad`/`terrible` square with `shield` set draws no event, clears the shield, and the log carries `shielded: true`, `event: null`, `step: 2`.
  - カードマス landing: `drawCard(action.draw)` joins the hand (unless full), log carries `bought` with the id, `event: null`, `step: 2`.
  - `TurnLog` gains `shielded?: true`.

- [ ] **Step 1: Write the failing tests**

Add to `src/__tests__/lifeState.test.ts`:

```ts
describe('spins consuming card effects', () => {
  /** Player 0 with the given pending fields, fresh board. */
  const pending = (fields: Partial<Player>): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, ...fields } : p)),
    };
  };

  it('adds rollDelta to the throw and clears it', () => {
    const state = spin(pending({ rollDelta: 3 }), 2);

    expect(state.players[0].position).toBe(5);
    expect(state.players[0].rollDelta).toBe(0);
  });

  it('a forced roll wins over the thrown face and the delta, then clears', () => {
    const state = spin(pending({ forcedRoll: 1, rollDelta: 3 }), 6);

    expect(state.players[0].position).toBe(1);
    expect(state.players[0].forcedRoll).toBeNull();
    expect(state.players[0].rollDelta).toBe(0);
  });

  it('records the effective roll in the log, so the die animates what happened', () => {
    const state = spin(pending({ forcedRoll: 1 }), 6);

    expect(state.last?.roll).toBe(1);
    expect(state.last?.to).toBe(1);
  });

  it('おまもり eats the event on a bad square and is consumed', () => {
    // Find a bad-or-terrible square within one enhanced spin of スタート.
    const square = STAGES[0].board.findIndex(
      (s, i) => i >= 1 && i <= 6 && (s.tier === 'bad' || s.tier === 'terrible'),
    );
    if (square === -1) throw new Error('no bad square in reach');

    const state = spin(pending({ shield: true }), square, 0.5);

    expect(state.players[0].shield).toBe(false);
    expect(state.players[0].stats).toEqual(START_STATS);
    expect(state.last?.event).toBeNull();
    expect(state.last?.shielded).toBe(true);
    expect(state.last?.step).toBe(2);
  });

  it('おまもり ignores good squares and stays armed', () => {
    const square = STAGES[0].board.findIndex(
      (s, i) => i >= 1 && i <= 6 && (s.tier === 'good' || s.tier === 'great'),
    );
    if (square === -1) throw new Error('no good square in reach');

    const state = spin(pending({ shield: true }), square, 0);

    expect(state.players[0].shield).toBe(true);
    expect(state.last?.event).not.toBeNull();
    expect(state.last !== null && 'shielded' in state.last).toBe(false);
  });
});

describe('カードマス', () => {
  const cardSquare = (stage = 0): number =>
    STAGES[stage].board.findIndex((square) => square.card === true);

  it('deals the drawn card and no event', () => {
    const square = cardSquare();
    const state = spin(createLife(['あなた']), square, 0.99);

    expect(state.players[0].cards).toEqual([drawCard(0.99).id]);
    expect(state.players[0].stats).toEqual(START_STATS); // free, unlike buying
    expect(state.last?.event).toBeNull();
    expect(state.last?.bought).toBe(drawCard(0.99).id);
    expect(state.last?.step).toBe(2);
  });

  it('deals nothing over a full hand', () => {
    const base = createLife(['あなた']);
    const full: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, cards: ['boots', 'charm', 'aim'] })),
    };
    const state = spin(full, cardSquare(), 0.5);

    expect(state.players[0].cards).toEqual(['boots', 'charm', 'aim']);
    expect(state.last !== null && 'bought' in state.last).toBe(false);
  });
});
```

Note: `cardSquare()` may exceed `ROULETTE_MAX` — `spin(state, square)` is fine: tests mint the action directly and the reducer accepts any positive roll (it always has; `rollRoulette` bounds only real throws). If the first card square of stage 0 sits past position 12, walk there with two spins instead (`spin(spin(state, a), b)` with `a + b = square`, both ≤ 12 after boots… simplest: place stage 0's first card square at index ≤ 12 in Task 3 — the 4th middle entry satisfies this).

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run src/__tests__/lifeState.test.ts -t "consuming card effects"`
Expected: FAIL.

- [ ] **Step 3: Implement in the spin branch of `reduce`**

Right after the `mustExam` guard and `const player = state.players[index];`, compute the effective roll and clear the pending fields (the `moved` construction below already spreads `player`; clear on it):

```ts
  const forced = forcedRollOf(player);
  const roll = forced ?? Math.max(1, action.roll + rollDeltaOf(player));
  const to = Math.min(player.position + roll, GOAL_INDEX);
```

(The existing `const to = Math.min(player.position + action.roll, GOAL_INDEX);` is replaced by these lines; every later use of `action.roll` in this branch — including the log's `roll:` field — switches to `roll`, so the die animation shows the face that actually moved the token.)

Card square: after `const square = ...`, add before the event-drawing block:

```ts
  // カードマス deal a card, not an event — free, unlike the shop, which is
  // what the tile's promise is. A full hand walks away with nothing.
  const dealt =
    square.card === true && handOf(player).length < HAND_CAP ? drawCard(action.draw) : null;
```

Shield: wrap the event-drawing `if (square.tier)` as:

```ts
  const shielded = shieldOf(player) && (square.tier === 'bad' || square.tier === 'terrible');
  if (square.tier && !shielded) {
    // ... existing pool merge and draw, unchanged ...
  }
```

`moved` gains the clears, the consumed shield, and the dealt card:

```ts
  const moved: Player = {
    ...player,
    position: to,
    stats: event ? applyEffects(player.stats, event.effects) : player.stats,
    goal: to === GOAL_INDEX,
    rollDelta: 0,
    forcedRoll: null,
    shield: shielded ? false : shieldOf(player),
    ...(dealt ? { cards: [...handOf(player), dealt.id] } : {}),
    ...(romance ? { partner: romance.sets, children: childrenOf(player) + romance.babies } : {}),
  };
```

The returned log gains the two optional keys (absent-not-undefined):

```ts
      ...(shielded ? { shielded: true as const } : {}),
      ...(dealt ? { bought: dealt.id } : {}),
```

and `TurnLog` gains:

```ts
  /** おまもり fired on this landing: the square's event was never drawn. */
  shielded?: true;
```

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run`
Expected: PASS. Existing spin tests still pass because fresh players carry `rollDelta: 0`/`forcedRoll: null` (roll unchanged) — but two older tests may now conflict with Task 3's board edits (a walked square that became a カードマス): if a fixture that expected an event now lands a card, adjust that fixture's roll to a neighboring tiered square, not the assertion.

- [ ] **Step 5: Commit**

```bash
git add src/core/life/state.ts src/__tests__/lifeState.test.ts
git commit -m "人生ゲーム: スピンがカード効果を消費し、カードマスが配る

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 8: Room wrappers and isRenderable bounds

**Files:**
- Modify: `src/core/life/room.ts`
- Test: `src/__tests__/lifeRoom.test.ts`

**Interfaces:**
- Consumes: `canBuy`, `canPlay` from state; `cardById`, `HAND_CAP` from cards; `reduce`.
- Produces:
  - `applyBuy(room: Room, draw: number): Room` and `applyPlay(room: Room, play: { card: string; target?: number; face?: number }): Room` — modeled exactly on `applyChoose` (`src/core/life/room.ts:229`): no-op unless `phase === 'playing'` with a state, `names: nameSlots(room)` normalized.
  - `canUseCards(room: Room, clientId: string): boolean` — true when the room is renderable, it is this client's seat's turn, the last log is closed (`revealStep(last) >= 2` or `last === null`), and `canPlay(state) || canBuy(state)`.
  - `isRenderable` additionally rejects malformed `cards`/`rollDelta`/`forcedRoll`/`shield` on players and malformed `card`/`bought`/`shielded` log keys — while accepting their absence (legacy documents).

- [ ] **Step 1: Write the failing tests**

Add to `src/__tests__/lifeRoom.test.ts` (extend imports with `applyBuy, applyPlay, canUseCards` from room). The file's existing fixtures `playing([seat, clientId], ...)` and `lastLike(overrides)` are reused:

```ts
describe('card actions through the room', () => {
  it('applyBuy folds a buy for the turn player', () => {
    const room = applyBuy(playing([0, 'cid-a']), 0);

    expect(room.state?.players[0].cards).toHaveLength(1);
  });

  it('applyPlay folds a play', () => {
    const base = playing([0, 'cid-a']);
    const armed: Room = {
      ...base,
      state: base.state && {
        ...base.state,
        players: base.state.players.map((p) => ({ ...p, cards: ['charm'] })),
      },
    };
    const room = applyPlay(armed, { card: 'charm' });

    expect(room.state?.players[0].shield).toBe(true);
  });

  it('both no-op outside a live match', () => {
    const lobby = createRoom();
    expect(applyBuy(lobby, 0)).toBe(lobby);
    expect(applyPlay(lobby, { card: 'charm' })).toBe(lobby);
  });
});

describe('canUseCards', () => {
  it('is true for the turn player with a card or the price, in a closed window', () => {
    const base = playing([0, 'cid-a'], [1, 'cid-b']);
    expect(canUseCards(base, 'cid-a')).toBe(true); // START_STATS covers stage 0's price
    expect(canUseCards(base, 'cid-b')).toBe(false); // not their turn
    expect(canUseCards(base, 'cid-nobody')).toBe(false);
  });

  it('is false while a popup is open', () => {
    const base = playing([0, 'cid-a']);
    const open: Room = {
      ...base,
      state: base.state && {
        ...base.state,
        last: {
          player: 0,
          roll: 1,
          from: 0,
          to: 1,
          event: { label: 'x', effects: { money: 1 } },
          advancedFrom: null,
          step: 0,
        },
      },
    };

    expect(canUseCards(open, 'cid-a')).toBe(false);
  });

  it('is false for a broke, cardless player', () => {
    const base = playing([0, 'cid-a']);
    const broke: Room = {
      ...base,
      state: base.state && {
        ...base.state,
        players: base.state.players.map((p) => ({ ...p, stats: { ...p.stats, money: 0 } })),
      },
    };

    expect(canUseCards(broke, 'cid-a')).toBe(false);
  });
});

describe('isRenderable over card fields', () => {
  const withPlayer = (fields: Record<string, unknown>): Room => {
    const room = playing([0, 'cid-a']);
    return {
      ...room,
      state: room.state && {
        ...room.state,
        players: room.state.players.map((p) => ({ ...p, ...fields })),
      },
    } as Room;
  };

  it('accepts absence (legacy) and well-shaped card fields', () => {
    expect(isRenderable(playing([0, 'cid-a']))).toBe(true);
    expect(isRenderable(withPlayer({ cards: ['boots', 'charm'] }))).toBe(true);
    expect(isRenderable(withPlayer({ rollDelta: 3, forcedRoll: 1, shield: true }))).toBe(true);
  });

  it('rejects malformed hands', () => {
    expect(isRenderable(withPlayer({ cards: 'nope' }))).toBe(false);
    expect(isRenderable(withPlayer({ cards: ['ninja'] }))).toBe(false);
    expect(isRenderable(withPlayer({ cards: ['boots', 'boots', 'boots', 'boots'] }))).toBe(false);
  });

  it('rejects malformed modifiers', () => {
    expect(isRenderable(withPlayer({ rollDelta: Number.NaN }))).toBe(false);
    expect(isRenderable(withPlayer({ forcedRoll: 9 }))).toBe(false);
    expect(isRenderable(withPlayer({ shield: 'yes' }))).toBe(false);
  });

  it('bounds the play and buy log keys', () => {
    const room = playing([0, 'cid-a']);
    const withLast = (overrides: Record<string, unknown>): Room =>
      ({
        ...room,
        state: room.state && { ...room.state, last: lastLike(overrides) },
      }) as Room;

    expect(isRenderable(withLast({ card: { id: 'boots', left: 1 } }))).toBe(true);
    expect(isRenderable(withLast({ card: { id: 'mischief', target: 0, left: 0 } }))).toBe(true);
    expect(isRenderable(withLast({ bought: 'charm' }))).toBe(true);
    expect(isRenderable(withLast({ shielded: true }))).toBe(true);

    expect(isRenderable(withLast({ card: { id: 'ninja', left: 0 } }))).toBe(false);
    expect(isRenderable(withLast({ card: { id: 'boots', left: 99 } }))).toBe(false);
    expect(isRenderable(withLast({ card: { id: 'mischief', target: 5, left: 0 } }))).toBe(false);
    expect(isRenderable(withLast({ bought: 'ninja' }))).toBe(false);
    expect(isRenderable(withLast({ shielded: 'yes' }))).toBe(false);
  });
});
```

(If `playing()` seats fewer stats than `buyPrice(0)`, check the fixture — it starts from `createLife`, so money is 100 = stage 0 price; the first `canUseCards` test relies on that equality, `>=` in `canBuy`.)

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run src/__tests__/lifeRoom.test.ts -t card`
Expected: FAIL.

- [ ] **Step 3: Implement in `src/core/life/room.ts`**

Wrappers next to `applyChoose`:

```ts
/** Buys for the turn player; names normalized as in `applySpin`. */
export function applyBuy(room: Room, draw: number): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, names: nameSlots(room), state: reduce(room.state, { type: 'buy', draw }) };
}

/** Plays a card for the turn player; names normalized as in `applySpin`. */
export function applyPlay(
  room: Room,
  play: { card: string; target?: number; face?: number },
): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, names: nameSlots(room), state: reduce(room.state, { type: 'play', ...play }) };
}

/**
 * Whether `clientId` may open the カード panel: their own pre-spin window —
 * the same conditions that arm ルーレット — with a card to play or the
 * price of one. UI gating only: the reducer re-checks everything.
 */
export function canUseCards(room: Room, clientId: string): boolean {
  if (!isRenderable(room) || room.state === null) return false;
  if (room.owners[room.state.turn] !== clientId) return false;
  const last = room.state.last;
  if (last !== null && revealStep(last) < 2) return false;
  return canPlay(room.state) || canBuy(room.state);
}
```

(Imports: `canBuy, canPlay, revealStep` from `./state`; `cardById, HAND_CAP` from `./cards` for the validator below. Follow the file's existing import blocks.)

`isRenderable` additions — inside the per-player loop, after the `graduated` check:

```ts
    // Card fields: absent is legal (a pre-cards document); present must be
    // well-shaped — the hand is drawn as buttons and the modifiers feed
    // straight into movement arithmetic.
    const cards = (p as { cards?: unknown }).cards;
    if (cards !== undefined) {
      if (!Array.isArray(cards) || cards.length > HAND_CAP) return false;
      if (!cards.every((id) => cardById(id) !== null)) return false;
    }
    const rollDelta = (p as { rollDelta?: unknown }).rollDelta;
    if (
      rollDelta !== undefined &&
      (typeof rollDelta !== 'number' ||
        !Number.isFinite(rollDelta) ||
        Math.abs(rollDelta) > MAX_STAT_MAGNITUDE)
    ) {
      return false;
    }
    const forcedRoll = (p as { forcedRoll?: unknown }).forcedRoll;
    if (
      forcedRoll !== undefined &&
      forcedRoll !== null &&
      (typeof forcedRoll !== 'number' ||
        !Number.isInteger(forcedRoll) ||
        forcedRoll < 1 ||
        forcedRoll > ROULETTE_MAX)
    ) {
      return false;
    }
    const shield = (p as { shield?: unknown }).shield;
    if (shield !== undefined && typeof shield !== 'boolean') return false;
```

And inside the `last !== null` block, after the `exam` check:

```ts
    // A play log names the card and victim the splash draws; a buy (or a
    // カードマス landing) names what joined the hand. Bounded like `job`.
    const logCard = (l as { card?: unknown }).card;
    if (logCard !== undefined && logCard !== null) {
      if (typeof logCard !== 'object') return false;
      const c = logCard as { id?: unknown; target?: unknown; left?: unknown };
      if (cardById(c.id) === null) return false;
      if (
        typeof c.left !== 'number' ||
        !Number.isInteger(c.left) ||
        c.left < 0 ||
        c.left >= HAND_CAP
      ) {
        return false;
      }
      if (
        c.target !== undefined &&
        (typeof c.target !== 'number' ||
          !Number.isInteger(c.target) ||
          c.target < 0 ||
          c.target >= players.length)
      ) {
        return false;
      }
    }
    const bought = (l as { bought?: unknown }).bought;
    if (bought !== undefined && cardById(bought) === null) return false;
    const logShielded = (l as { shielded?: unknown }).shielded;
    if (logShielded !== undefined && logShielded !== true) return false;
```

- [ ] **Step 4: Run to green**

Run: `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/life/room.ts src/__tests__/lifeRoom.test.ts
git commit -m "人生ゲーム: 部屋がカード操作を運び、検証する

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 9: Pure UI models — hand panel, turnKind, overlay rules

**Files:**
- Create: `src/ui/lifeCards.ts`
- Modify: `src/ui/lifeEvent.ts` (`turnKind`, `OpenPanels`, `boardButtons`)
- Modify: `src/core/life/board.ts` (`UI_TEXT` additions)
- Test: `src/__tests__/lifeCards.test.ts`, `src/__tests__/lifeEvent.test.ts`, `src/__tests__/lifeBoard.test.ts` (glyphs)

**Interfaces:**
- Consumes: `CARDS`, `cardById`, `buyPrice`, `handOf`, `HAND_CAP`, `Card` from cards; `canBuy`, `canPlay`, `LifeState` from state.
- Produces (the scene draws exactly these):
  - `interface HandRow { id: string; label: string; kind: CardKind }`
  - `handPanel(state: LifeState): { rows: HandRow[]; price: number; canBuyNow: boolean }` — rows for the turn player's hand; total (empty on garbage).
  - `targetOptions(state: LifeState): { index: number; name: string }[]` — every player except the turn player.
  - `turnKind` learns: play log → `` `play:${id}:${target ?? ''}:${left ?? ''}` ``; buy log → `` `buy:${bought}` ``; shield spin stays `'spin'` (movement fields already distinguish it).
  - `OpenPanels` gains `hand: boolean`; `boardButtons` treats an open hand panel like the status panel (both buttons off — it is locally dismissible, so it strands nobody).

- [ ] **Step 1: Write the failing tests**

Append to `src/__tests__/lifeCards.test.ts`:

```ts
import { createLife, type LifeState } from '../core/life/state';
import { handPanel, targetOptions } from '../ui/lifeCards';

describe('handPanel', () => {
  const withHand = (...hand: string[]): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: hand } : p)),
    };
  };

  it('lists the turn player’s hand with labels and kinds', () => {
    expect(handPanel(withHand('boots', 'bill')).rows).toEqual([
      { id: 'boots', label: 'スピードくつ', kind: 'self' },
      { id: 'bill', label: 'せいきゅう書', kind: 'attack' },
    ]);
  });

  it('prices the shop by stage and knows when buying is possible', () => {
    const panel = handPanel(withHand());
    expect(panel.price).toBe(100);
    expect(panel.canBuyNow).toBe(true);

    const broke = withHand();
    const poor: LifeState = {
      ...broke,
      players: broke.players.map((p) => ({ ...p, stats: { ...p.stats, money: 0 } })),
    };
    expect(handPanel(poor).canBuyNow).toBe(false);
  });

  it('skips junk hand entries rather than crashing', () => {
    const state = withHand('boots', 'ninja');
    expect(handPanel(state).rows.map((row) => row.id)).toEqual(['boots']);
  });
});

describe('targetOptions', () => {
  it('offers every player but the turn player', () => {
    const state = createLife(['あなた', 'あいて', 'だれか']);
    expect(targetOptions(state)).toEqual([
      { index: 1, name: 'あいて' },
      { index: 2, name: 'だれか' },
    ]);
  });
});
```

Append to `src/__tests__/lifeEvent.test.ts`, inside `describe('turnKind')` (the `base` fixture already exists there):

```ts
  it('separates plays, buys, and the spins around them', () => {
    const play: TurnLog = { ...base, card: { id: 'boots', left: 1 } };
    const buy: TurnLog = { ...base, bought: 'boots' };

    expect(turnKind(play)).not.toBe(turnKind(buy));
    expect(turnKind(play)).not.toBe('spin');
    expect(turnKind(buy)).not.toBe('spin');
  });

  it('two identical back-to-back plays are distinct via left', () => {
    const first: TurnLog = { ...base, card: { id: 'boots', left: 1 } };
    const second: TurnLog = { ...base, card: { id: 'boots', left: 0 } };

    expect(turnKind(first)).not.toBe(turnKind(second));
  });

  it('same play, two snapshots, same kind', () => {
    const log: TurnLog = { ...base, card: { id: 'bill', target: 1, left: 0 } };

    expect(turnKind(log)).toBe(turnKind({ ...log, card: { id: 'bill', target: 1, left: 0 } }));
  });
```

And a `boardButtons` case (same file, in its describe):

```ts
  it('disables both under the hand panel, like the status panel', () => {
    expect(
      boardButtons({ event: false, result: false, status: false, job: false, exam: false, hand: true }),
    ).toEqual({ reset: false, status: false });
  });
```

Every existing `boardButtons` call in the test file gains `hand: false` (mechanical: add the key to each literal, or the type errors will list them).

- [ ] **Step 2: Run and watch it fail**

Run: `npx vitest run src/__tests__/lifeCards.test.ts src/__tests__/lifeEvent.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src/ui/lifeCards.ts`:

```ts
// What the カード panel shows. Pure like lifeEvent: the scene asks what to
// draw and draws it, and the answer is testable without a canvas.

import { buyPrice, type CardKind, cardById, handOf } from '../core/life/cards';
import { canBuy, type LifeState } from '../core/life/state';

export interface HandRow {
  id: string;
  label: string;
  kind: CardKind;
}

/**
 * The turn player's hand as rows, the shop price, and whether the shop is
 * open to them right now. Junk hand entries are skipped, not drawn.
 */
export function handPanel(state: LifeState): {
  rows: HandRow[];
  price: number;
  canBuyNow: boolean;
} {
  const player = state.players[state.turn];
  const rows = player
    ? handOf(player).flatMap((id): HandRow[] => {
        const card = cardById(id);
        return card ? [{ id: card.id, label: card.label, kind: card.kind }] : [];
      })
    : [];
  return { rows, price: buyPrice(state.stage), canBuyNow: canBuy(state) };
}

/** Whom an attack card may hit: everyone at the table but the player. */
export function targetOptions(state: LifeState): { index: number; name: string }[] {
  return state.players.flatMap((player, index) =>
    index === state.turn ? [] : [{ index, name: player.name }],
  );
}
```

In `src/ui/lifeEvent.ts`:

1. `turnKind` — after the `job`/`exam` branches, before `return 'spin'`:

```ts
  const { card, bought } = log as { card?: unknown; bought?: unknown };
  if (card !== null && typeof card === 'object') {
    const c = card as { id?: unknown; target?: unknown; left?: unknown };
    return `play:${String(c.id)}:${c.target ?? ''}:${c.left ?? ''}`;
  }
  if (typeof bought === 'string') return `buy:${bought}`;
```

Caveat: a カードマス *spin* log also carries `bought` — it must stay a spin for the walk animation. Guard the buy branch on no movement: `if (typeof bought === 'string' && (log as { roll?: unknown }).roll === 0) return \`buy:${bought}\`;`. Add a test for it:

```ts
  it('a カードマス landing is still a spin, not a buy', () => {
    const landing: TurnLog = { ...base, roll: 3, to: 3, bought: 'boots' };
    expect(turnKind(landing)).toBe('spin');
  });
```

2. `OpenPanels` gains `hand: boolean;` and `boardButtons`'s first line becomes:

```ts
  if (open.result || open.status || open.hand) return { reset: false, status: false };
```

In `src/core/life/board.ts`, extend `UI_TEXT` with the fixed カード copy the scene will draw (Task 10 uses exactly these strings):

```ts
  // The カード button, hand panel and pickers.
  'カードつかうかうまいえらんでだれにどの目？もどる' +
```

- [ ] **Step 4: Run to green**

Run: `npx vitest run`
Expected: PASS (including glyph tests — every Task 10 string must be composed of `UI_TEXT`/label glyphs; if a later copy tweak adds a character, it goes here too).

- [ ] **Step 5: Commit**

```bash
git add src/ui/lifeCards.ts src/ui/lifeEvent.ts src/core/life/board.ts src/__tests__/lifeCards.test.ts src/__tests__/lifeEvent.test.ts
git commit -m "人生ゲーム: カードUIの純粋モデルとターン識別

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 10: LifeScene wiring

**Files:**
- Modify: `src/scenes/LifeScene.ts`

This task is scene plumbing over the pure models — no new logic, so no new unit tests beyond what Tasks 1–9 pinned; the deliverable is verified by the full suite staying green plus the manual pass in Task 11. Read these existing pieces first and mirror them exactly:

- `buildStatusUi` / `setStatusActive` — panel construction, show/hide, `swallowGameInput`, `popIn`.
- The job modal (`buildJobUi` and its `chooseJob` pointer handler) — rows of `makeButton`s that write via `this.commitOrRestore(applyChoose(this.room, id), ...)`.
- `refreshSpin` — where button enablement is recomputed from the newest snapshot.
- `playTurn`'s `log.job != null` branch — how a born-closed log gets its own splash.
- `openPanels()` (the method feeding `boardButtons`) — add the hand panel flag.

- [ ] **Step 1: カード button**

Next to where `statusButton` is built, add a `cardsButton` (`makeButton(this, x, y, ...,'カード', 'secondary', ...)` at a spot mirroring ステータス on the opposite side; reuse the same y). Give it a small count badge text (`this.cardsCount`) updated in `renderAll` from `handOf(state.players[myIndex]).length`. Pointer handler: `if (canUseCards(this.room, this.clientId)) this.setHandActive(true);`. Enablement: in `refreshSpin` (and wherever `statusButton` is toggled), set interactive/alpha from `canUseCards(this.room, this.clientId)`; hidden entirely for spectators (`myPlayerIndex() === null`).

- [ ] **Step 2: Hand panel**

`buildHandUi()` mirroring `buildStatusUi`: dim layer + rounded panel + title `カード`. Contents rebuilt on open from `handPanel(this.state)`:

- One row per `HandRow`: label text + a つかう `makeButton`. Handler for a `self` card: `aim` opens the face picker (Step 3); others commit immediately: `this.setHandActive(false); this.commitOrRestore(applyPlay(this.room, { card: id }), () => {}, 'play');`.
- For an `attack` card: open the target picker (Step 3) remembering the pending id.
- A shop row: label `かう ${price}` with the money icon the status panel uses; enabled from `canBuyNow`; handler `this.commitOrRestore(applyBuy(this.room, Math.random()), ...)` then close.
- A とじる/もどる button closing the panel (`setHandActive(false)`).

Rows are rebuilt each open (destroy children of an inner container and re-add) — the hand is small and this avoids stale-cell bookkeeping. `setHandActive` follows `setStatusActive`: toggle visibility + `disableInteractive()`/`setInteractive()` on every button (hidden Phaser containers still hit-test), call `swallowGameInput` on open, feed `hand:` into `openPanels()`.

- [ ] **Step 3: Pickers**

Two small inline modes of the same panel (swap the rows for options, keep the backdrop):

- Target picker: title `だれに？`, one button per `targetOptions(this.state)` entry (player name in their color via `PLAYER_COLORS_CSS[seatOfPlayer(...)]`), handler commits `applyPlay(this.room, { card: pendingId, target: option.index })` and closes. Plus もどる.
- Face picker (`aim`): title `どの目？`, six buttons `1`..`6`, handler commits `applyPlay(this.room, { card: 'aim', face })` and closes. Plus もどる.

- [ ] **Step 4: Splashes**

In `playTurn`, before the `log.job != null` branch, add a `log.card != null` branch: a born-closed log (no die, no walk) whose beat is a banner — reuse the stage-splash/turn-banner text machinery the job splash uses: `「{name} が {label} をつかった」` and, when `log.card.target != null`, ` → {targetName}`. `turnKind` (Task 9) already keeps redelivered snapshots from replaying it. A `log.bought != null && log.roll === 0` buy log needs no splash (the panel closing + badge update is feedback for the buyer; others see the banner text only if you want — skip in v1). A `log.shielded` spin: after the walk, splash `おまもり` (add `おまもりはつどう` — glyphs: add to UI_TEXT in Task 9's string if used) instead of opening an event popup (the log is already born closed, so only the splash is new).

- [ ] **Step 5: Board tiles**

Card squares already carry `label: 'カード'` and the tile-drawing path draws endpoint labels — confirm the path keys off `square.label` (it does for スタート/ゴール); if it special-cases indices 0/23 instead, switch it to "has a label". No new textures.

- [ ] **Step 6: Full suite + typecheck + lint**

Run: `npx vitest run && npx tsc --noEmit && npm run lint --silent`
Expected: all green. (tsc will catch any `OpenPanels` call sites missing `hand:` — fix them by including the real panel state.)

- [ ] **Step 7: Commit**

```bash
git add src/scenes/LifeScene.ts
git commit -m "人生ゲーム: カードボタン、手札パネル、スプラッシュ

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 11: Verification and PR

- [ ] **Step 1: Full verification**

Run: `npx vitest run && npx tsc --noEmit && npm run lint --silent && npm run build --silent`
Expected: all green.

- [ ] **Step 2: Manual sanity pass (best effort)**

`VITE_EMULATORS=1 npm run dev` with Firebase emulators if available; open `?debug=true`, claim a seat, start, buy a card, play it, land on a カードマス. If the emulator setup is unavailable in this environment, note it in the PR body as unverified-visually (precedent: PR #42 did the same for popup placement).

- [ ] **Step 3: Push and open the PR**

```bash
git push -u origin life-cards
gh pr create --title "人生ゲーム: カード" --body "..."
```

Body: summarize spec (6 cards, カードマス, shop, hand cap 3, turn-start window), link `docs/superpowers/specs/2026-09-07-life-cards-design.md`, list verification results honestly. End with the 🤖 footer. Watch for Codex per the usual flow.
