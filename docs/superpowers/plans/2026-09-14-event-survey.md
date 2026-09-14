# イベントぼしゅう (Event Survey) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A page at `/survey.html` where players send in event ideas for 人生ゲーム — event text, stage, tier, optional name — written to a create-only Firestore `suggestions` collection the author reads in the Firebase console.

**Architecture:** A second Vite entry, plain DOM, no Phaser. Validation lives pure in `src/core/suggestion.ts` (tested) and `src/survey/draft.ts` (tested); `src/survey/main.ts` is wiring only; `src/firebase.ts` gains one thin `addDoc` call. Security rules bound the document's shape and allow `create` alone. A footer button on `MenuScene` links to the page for every visitor.

**Tech Stack:** TypeScript, Vite 5 (multi-page build), Firebase Firestore v12 modular SDK + App Check, Phaser 3 (menu entry point only), vitest (node environment, hand-written fakes — there is no jsdom in this repo), Biome.

**Spec:** `docs/superpowers/specs/2026-09-14-event-survey-design.md`

## Global Constraints

- Japanese UI copy throughout. Font is Zen Maru Gothic, declared as `'"Zen Maru Gothic", sans-serif'`.
- Palette is 人生ゲーム's daylight set, copied verbatim from `src/ui/nameInput.ts`'s `DAY_PALETTE`: panel `#ffffff`, panel border `#ffb347`, ink `#22406b`, input border `#b8d9f7`, input background `#ffffff`, primary button `#f7c948` on ink `#5a4310`, secondary ink `#3d6690`, secondary border `#b8d9f7`.
- Tier badge colours, from `src/ui/lifeTheme.ts`'s `TIER_THEME`: great `#f6c344`, good `#79cf9b`, bad `#9fb3cc`, terrible `#e8695f`.
- `MAX_TEXT_LENGTH = 20` code points for the event text; names stay at `MAX_NAME_LENGTH = 10` from `src/core/leaderboard.ts`.
- Stage and tier are stored as the strings `src/core/life/board.ts` already uses (`'高校1年'`…, `'great'`…), never as indices, and the form's choices are **derived** from `STAGE_NAMES` and `TIERS` rather than written out.
- The survey is visible to every visitor — never filtered by `isDebug`.
- Tests run under vitest's node environment. There is no DOM. Do not import `jsdom` or add a test environment; test pure functions and use hand-written fakes, as `src/__tests__/nameInput.test.ts` does.
- Run the suite from **inside this worktree** (`pnpm test`). Running vitest from the repo root globs `.worktrees/`.
- Lint with `pnpm lint` (Biome, `--error-on-warnings`) before every commit.

---

### Task 1: Pure validation — `src/core/suggestion.ts`

The form's rules, with no DOM and no Firebase in the room. `src/core/leaderboard.ts` already owns the clamp-and-sanitize pattern for the leaderboard's name field; this task generalises those two functions so a second field with a different limit can reuse them, then builds the suggestion validator on top.

**Files:**
- Modify: `src/core/leaderboard.ts` (generalise `clampFieldValue` and `sanitizeName`)
- Create: `src/core/suggestion.ts`
- Test: `src/__tests__/suggestion.test.ts`, `src/__tests__/leaderboard.test.ts` (add cases)

**Interfaces:**
- Consumes: `MAX_NAME_LENGTH`, `trimToCodePoints` from `src/core/leaderboard.ts`; `STAGE_NAMES`, `TIERS`, `Tier` from `src/core/life/board.ts`.
- Produces:
  - `sanitizeField(raw: string, max: number): string | null` and `clampFieldValue(raw: string, max?: number): string` (exported from `src/core/leaderboard.ts`)
  - `MAX_TEXT_LENGTH: 20`, `STAGE_CHOICES: readonly string[]`, `TIER_CHOICES: readonly TierChoice[]`, `interface TierChoice { value: Tier; label: string }`, `interface Suggestion { text: string; stage: string; tier: Tier; name: string }`, `sanitizeSuggestion(raw: RawSuggestion): Suggestion | null` (exported from `src/core/suggestion.ts`)

- [ ] **Step 1: Write the failing tests**

Create `src/__tests__/suggestion.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import { STAGE_NAMES, TIERS } from '../core/life/board';
import {
  MAX_TEXT_LENGTH,
  STAGE_CHOICES,
  TIER_CHOICES,
  sanitizeSuggestion,
} from '../core/suggestion';

const valid = { text: '文化祭で大かっさい', stage: '高校1年', tier: 'great', name: 'ひで' };

describe('STAGE_CHOICES / TIER_CHOICES', () => {
  // Derived, not written out: a sixth stage added to board.ts must show up on
  // the form rather than quietly going unasked-about.
  it('offers exactly the board’s stages, in board order', () => {
    expect([...STAGE_CHOICES]).toEqual([...STAGE_NAMES]);
  });

  it('offers exactly the board’s tiers, in board order', () => {
    expect(TIER_CHOICES.map((choice) => choice.value)).toEqual([...TIERS]);
  });

  it('labels every tier in words a child can answer', () => {
    expect(TIER_CHOICES.map((choice) => choice.label)).toEqual([
      'すごくいいこと',
      'いいこと',
      'わるいこと',
      'すごくわるいこと',
    ]);
  });
});

describe('sanitizeSuggestion', () => {
  it('accepts a filled-in form', () => {
    expect(sanitizeSuggestion(valid)).toEqual(valid);
  });

  it('rejects empty and whitespace-only text', () => {
    expect(sanitizeSuggestion({ ...valid, text: '' })).toBeNull();
    expect(sanitizeSuggestion({ ...valid, text: '   ' })).toBeNull();
  });

  it('trims the text it keeps', () => {
    expect(sanitizeSuggestion({ ...valid, text: '  おこづかい  ' })?.text).toBe('おこづかい');
  });

  it('rejects text longer than the cap', () => {
    expect(sanitizeSuggestion({ ...valid, text: 'あ'.repeat(MAX_TEXT_LENGTH + 1) })).toBeNull();
  });

  it('counts a surrogate pair as one character', () => {
    const text = '🎉'.repeat(MAX_TEXT_LENGTH);
    expect(sanitizeSuggestion({ ...valid, text })?.text).toBe(text);
  });

  it('rejects a stage the board does not have', () => {
    expect(sanitizeSuggestion({ ...valid, stage: '幼稚園' })).toBeNull();
  });

  it('rejects a tier the board does not have', () => {
    expect(sanitizeSuggestion({ ...valid, tier: 'amazing' })).toBeNull();
  });

  // The page is the only caller today, but a hand-edited DOM is a caller too.
  it('rejects garbage in place of strings', () => {
    expect(sanitizeSuggestion({ ...valid, text: 42 })).toBeNull();
    expect(sanitizeSuggestion({ ...valid, stage: null })).toBeNull();
    expect(sanitizeSuggestion({ ...valid, tier: undefined })).toBeNull();
  });

  it('normalises an absent, empty or unusable name to the empty string', () => {
    expect(sanitizeSuggestion({ ...valid, name: undefined })?.name).toBe('');
    expect(sanitizeSuggestion({ ...valid, name: '  ' })?.name).toBe('');
    expect(sanitizeSuggestion({ ...valid, name: 'あ'.repeat(11) })?.name).toBe('');
  });

  it('keeps a usable name, trimmed', () => {
    expect(sanitizeSuggestion({ ...valid, name: ' ひで ' })?.name).toBe('ひで');
  });
});
```

Add to `src/__tests__/leaderboard.test.ts`:

```ts
describe('clampFieldValue with an explicit max', () => {
  it('clamps to the max it is given, not to MAX_NAME_LENGTH', () => {
    expect(clampFieldValue('あ'.repeat(30), 20)).toBe('あ'.repeat(20));
  });

  it('still clamps to MAX_NAME_LENGTH when given no max', () => {
    expect(clampFieldValue('あ'.repeat(30))).toBe('あ'.repeat(10));
  });
});
```

(Extend the file's existing imports with `clampFieldValue` if it is not already imported.)

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/__tests__/suggestion.test.ts src/__tests__/leaderboard.test.ts`
Expected: FAIL — `Failed to resolve import "../core/suggestion"`, and the `clampFieldValue` max case failing on arity.

- [ ] **Step 3: Generalise the two leaderboard helpers**

In `src/core/leaderboard.ts`, replace `clampFieldValue` and `sanitizeName` with these. Keep the existing doc comments on both — only the signatures and bodies change:

```ts
export function clampFieldValue(raw: string, max: number = MAX_NAME_LENGTH): string {
  return trimToCodePoints(raw.replace(FORMATTING, '').trimStart(), max);
}

/**
 * The cleaned value, or null if nothing usable remains inside `max` code
 * points. `sanitizeName` is this with the leaderboard's own limit; the survey
 * passes its own, so the measuring lives in one place.
 */
export function sanitizeField(raw: string, max: number): string | null {
  const cleaned = raw.replace(FORMATTING, '').trim();
  const length = [...cleaned].length;
  return length >= 1 && length <= max ? cleaned : null;
}

/** Returns the cleaned name, or null if nothing valid remains. */
export function sanitizeName(raw: string): string | null {
  return sanitizeField(raw, MAX_NAME_LENGTH);
}
```

Both public signatures still accept exactly what every existing caller passes, so `nameInput.ts`, `MenuScene` and `functions/` are untouched.

- [ ] **Step 4: Write `src/core/suggestion.ts`**

```ts
// What a player may send in through the survey, and nothing about how it is
// asked for or where it is stored. Pure, like core/leaderboard.ts: the page
// wires it to the DOM and firebase.ts writes the result.

import { MAX_NAME_LENGTH, sanitizeField } from './leaderboard';
import { STAGE_NAMES, TIERS, type Tier } from './life/board';

/**
 * The cap on an event's text, in code points.
 *
 * Sized from the pools themselves: the longest label in board.ts is
 * 「お祝い会をひらいてもらう」 at 12 characters, so 20 leaves room for a longer
 * idea while keeping a pasted essay out of a slot the board has to draw.
 */
export const MAX_TEXT_LENGTH = 20;

/**
 * The stages the form offers — board.ts's own, in board order.
 *
 * Derived rather than written out, for the same reason LIFE_GLYPHS is: a
 * sixth stage must not be addable to the board and then quietly go
 * unasked-about here.
 */
export const STAGE_CHOICES: readonly string[] = STAGE_NAMES;

export interface TierChoice {
  value: Tier;
  /** How the tier is asked about — a child answers this, not `value`. */
  label: string;
}

const TIER_LABELS: Record<Tier, string> = {
  great: 'すごくいいこと',
  good: 'いいこと',
  bad: 'わるいこと',
  terrible: 'すごくわるいこと',
};

export const TIER_CHOICES: readonly TierChoice[] = TIERS.map((value) => ({
  value,
  label: TIER_LABELS[value],
}));

/** One submission, as it is stored (minus the server's own `createdAt`). */
export interface Suggestion {
  text: string;
  /** One of STAGE_CHOICES. Stored as the name, never as an index. */
  stage: string;
  tier: Tier;
  /** '' when the player did not give one. */
  name: string;
}

/** The form's fields as the DOM hands them over — anything, in principle. */
export interface RawSuggestion {
  text?: unknown;
  stage?: unknown;
  tier?: unknown;
  name?: unknown;
}

const isTier = (value: unknown): value is Tier =>
  typeof value === 'string' && (TIERS as readonly string[]).includes(value);

/**
 * The submission this form describes, or null if it is not one.
 *
 * Total over garbage, like `cardById` and `partnerOf`: the DOM is editable by
 * whoever is looking at it, so a stage or tier the board has never heard of
 * is a value this has to reject rather than a case that cannot happen.
 */
export function sanitizeSuggestion(raw: RawSuggestion): Suggestion | null {
  const text = typeof raw.text === 'string' ? sanitizeField(raw.text, MAX_TEXT_LENGTH) : null;
  if (text === null) return null;

  if (typeof raw.stage !== 'string' || !STAGE_CHOICES.includes(raw.stage)) return null;
  if (!isTier(raw.tier)) return null;

  // A name is optional, so an unusable one is dropped rather than fatal —
  // losing the credit beats losing the idea.
  const name = typeof raw.name === 'string' ? sanitizeField(raw.name, MAX_NAME_LENGTH) : null;

  return { text, stage: raw.stage, tier: raw.tier, name: name ?? '' };
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm vitest run src/__tests__/suggestion.test.ts src/__tests__/leaderboard.test.ts`
Expected: PASS, all cases.

- [ ] **Step 6: Run the full suite and the linter**

Run: `pnpm test && pnpm lint`
Expected: PASS — the generalised helpers must not have disturbed `leaderboard`, `nameInput` or `rankingFlow`.

- [ ] **Step 7: Commit**

```bash
git add src/core/suggestion.ts src/core/leaderboard.ts src/__tests__/suggestion.test.ts src/__tests__/leaderboard.test.ts
git commit -m "$(cat <<'EOF'
イベントぼしゅう: 投稿のバリデーション

A pure validator for a survey submission — event text, stage, tier and an
optional name — with the choices derived from board.ts so the form and the
pools cannot drift. Generalises leaderboard.ts's clamp/sanitize pair so a
second field with its own limit reuses the measuring.

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: The write path — rules and `submitSuggestion`

A create-only collection, and the one line of Firebase glue that writes to it. No UI yet: this task is done when a submission can be written and the rules reject a malformed one.

**Files:**
- Modify: `firestore.rules` (new `match /suggestions/{id}` block and its validator)
- Modify: `src/firebase.ts` (new export, new SDK imports)
- Modify: `README.md` (a line under the Firestore notes saying where submissions land)

**Interfaces:**
- Consumes: `Suggestion` from `src/core/suggestion.ts` (Task 1); `db` (module-private) in `src/firebase.ts`.
- Produces: `submitSuggestion(suggestion: Suggestion): Promise<void>` from `src/firebase.ts`.

- [ ] **Step 1: Add the rules block**

In `firestore.rules`, inside `match /databases/{database}/documents`, after the `match /rooms/life` block and before the catch-all `match /{document=**}`:

```
    // Event ideas sent in through /survey.html.
    //
    // Create-only, and that is what makes a publicly writable collection safe
    // to leave open: nobody can read another player's idea, edit one, or wipe
    // the collection. It is also why the console is the only reader — a rule
    // letting the app list submissions would let anyone list them.
    match /suggestions/{id} {
      allow read, update, delete: if false;
      allow create: if isValidSuggestion();
    }

    // Note that size() on a string counts UTF-8 *bytes*, while the client
    // measures code points (core/suggestion.ts). These are therefore the outer
    // bound — 20 code points of Japanese is at most 80 bytes, 10 of a name at
    // most 40 — and the client is the real limit. The job here is to stop an
    // essay, not to agree with the client to the character.
    function isValidSuggestion() {
      return request.resource.data.keys().hasOnly(
               ['text', 'stage', 'tier', 'name', 'createdAt'])
          && request.resource.data.keys().hasAll(
               ['text', 'stage', 'tier', 'name', 'createdAt'])
          && request.resource.data.text is string
          && request.resource.data.text.size() >= 1
          && request.resource.data.text.size() <= 80
          && request.resource.data.name is string
          && request.resource.data.name.size() <= 40
          && request.resource.data.stage in ['高校1年', '高校2年', '高校3年', '大学', '社会人']
          && request.resource.data.tier in ['great', 'good', 'bad', 'terrible']
          && request.resource.data.createdAt == request.time;
    }
```

- [ ] **Step 2: Add the client write**

In `src/firebase.ts`, extend the `firebase/firestore` import with `addDoc`, `collection` and `serverTimestamp` (keep the list alphabetical, as it is now), add the type import, and append the function after `commitRoom`:

```ts
import type { Suggestion } from './core/suggestion';
```

```ts
/**
 * Sends one event idea from /survey.html.
 *
 * `createdAt` is the server's clock rather than the browser's: the rules pin
 * it to `request.time`, so a client cannot backdate or bunch submissions, and
 * the console sorts by something real.
 */
export async function submitSuggestion(suggestion: Suggestion): Promise<void> {
  await addDoc(collection(db, 'suggestions'), {
    ...suggestion,
    createdAt: serverTimestamp(),
  });
}
```

- [ ] **Step 3: Document where submissions land**

In `README.md`, add this paragraph at the end of the `## Cost controls` section:

```markdown
Survey submissions from `/survey.html` land in the Firestore `suggestions`
collection, one document per idea (`text`, `stage`, `tier`, `name`,
`createdAt`). The rules allow `create` alone — no client can read, edit or
delete them — so the Firebase console is the only place to read them, and
deleting junk is a console job too.
```

- [ ] **Step 4: Verify the rules compile and the types hold**

Run: `pnpm build`
Expected: PASS (`tsc --noEmit` covers the new `firebase.ts` export).

Then, with the emulator, confirm the rules parse:

```bash
npx firebase-tools@15.28.2 emulators:start --only firestore --project aoharu-34d5b0
```
Expected: the emulator starts and prints no rules compilation error. Stop it with Ctrl-C. A syntax error in `firestore.rules` surfaces here as `Error parsing rules` with a line number — fix and re-run before committing. (If `firebase-tools` cannot be fetched in this environment, note it and rely on the deploy step in CI instead.)

- [ ] **Step 5: Commit**

```bash
git add firestore.rules src/firebase.ts README.md
git commit -m "$(cat <<'EOF'
イベントぼしゅう: create のみの suggestions コレクション

Rules bound the document's shape and allow create alone, so a publicly
writable collection can be left open: no client can read, edit or wipe the
ideas. submitSuggestion stamps createdAt from the server's clock, which the
rules pin to request.time.

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: The page — `survey.html` and its wiring

The form itself, as a second Vite entry. The decision the page makes beyond Task 1's validator is *what to tell the player when the form is not yet submittable*, and that lives pure in `src/survey/draft.ts` where it can be tested.

**Files:**
- Create: `survey.html` (repo root, beside `index.html`)
- Create: `src/survey/draft.ts`
- Create: `src/survey/main.ts`
- Test: `src/__tests__/surveyDraft.test.ts`
- Modify: `vite.config.ts` (multi-page input)
- Modify: `.github/workflows/deploy.yml` (add `survey.html` to the `paths` filter)

**Interfaces:**
- Consumes: `MAX_TEXT_LENGTH`, `STAGE_CHOICES`, `TIER_CHOICES`, `Suggestion`, `sanitizeSuggestion` from `src/core/suggestion.ts`; `clampFieldValue`, `MAX_NAME_LENGTH` from `src/core/leaderboard.ts`; `submitSuggestion` from `src/firebase.ts`.
- Produces: `interface Draft { text: string; stage: string | null; tier: Tier | null; name: string }`, `EMPTY_DRAFT: Draft`, `draftError(draft: Draft): string | null` from `src/survey/draft.ts`.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/surveyDraft.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import { MAX_TEXT_LENGTH } from '../core/suggestion';
import { type Draft, EMPTY_DRAFT, draftError } from '../survey/draft';

const filled: Draft = { text: 'おこづかい', stage: '高校1年', tier: 'good', name: '' };

describe('draftError', () => {
  it('passes a filled-in draft', () => {
    expect(draftError(filled)).toBeNull();
  });

  it('names the missing field rather than failing silently', () => {
    expect(draftError({ ...filled, text: '  ' })).toBe('イベントをかいてね');
    expect(draftError({ ...filled, stage: null })).toBe('いつのことかをえらんでね');
    expect(draftError({ ...filled, tier: null })).toBe('いいことか、わるいことかをえらんでね');
  });

  // Text first: a player who has typed nothing should be told that, not sent
  // hunting for a button they have not reached yet.
  it('reports the topmost unfinished field when several are empty', () => {
    expect(draftError(EMPTY_DRAFT)).toBe('イベントをかいてね');
  });

  it('starts empty', () => {
    expect(EMPTY_DRAFT).toEqual({ text: '', stage: null, tier: null, name: '' });
  });

  it('accepts text right up to the cap', () => {
    expect(draftError({ ...filled, text: 'あ'.repeat(MAX_TEXT_LENGTH) })).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run src/__tests__/surveyDraft.test.ts`
Expected: FAIL — `Failed to resolve import "../survey/draft"`.

- [ ] **Step 3: Write `src/survey/draft.ts`**

```ts
// What the survey form is holding, and what to say when it is not finished.
//
// Kept apart from core/suggestion.ts because the two answer different
// questions: sanitizeSuggestion answers "is this a legal document", which is
// what the network and the rules care about, while this answers "what should
// the player be told", which is what the page cares about. Pure, so the
// wording is testable without a DOM.

import type { Tier } from '../core/life/board';

export interface Draft {
  text: string;
  /** One of STAGE_CHOICES, or null while nothing is picked. */
  stage: string | null;
  tier: Tier | null;
  name: string;
}

export const EMPTY_DRAFT: Draft = { text: '', stage: null, tier: null, name: '' };

/**
 * The nudge to show, or null when the draft can be sent.
 *
 * One message at a time, in the order the fields are laid out: a list of
 * everything still missing reads as a scolding, and the player is going to
 * fix them top to bottom anyway.
 */
export function draftError(draft: Draft): string | null {
  if (draft.text.trim() === '') return 'イベントをかいてね';
  if (draft.stage === null) return 'いつのことかをえらんでね';
  if (draft.tier === null) return 'いいことか、わるいことかをえらんでね';
  return null;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm vitest run src/__tests__/surveyDraft.test.ts`
Expected: PASS.

- [ ] **Step 5: Write `survey.html`**

At the repo root. The controls the page generates (stage and tier buttons) are empty containers here — they are built in TS from `board.ts`'s own lists, so this file never names a stage:

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="theme-color" content="#ffb347" />
    <title>イベントをおくる｜あおはる</title>
    <meta name="description" content="人生ゲームのイベントをかんがえて、おくってね。" />
    <link rel="icon" href="/favicon.ico" sizes="48x48 32x32 16x16" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      rel="stylesheet"
      href="https://fonts.googleapis.com/css2?family=Zen+Maru+Gothic:wght@400;500;700&display=swap"
    />
    <style>
      /* 人生ゲーム's daylight palette, copied from ui/nameInput.ts's
         DAY_PALETTE. This is a DOM page, not a Phaser scene, so the values are
         copied by hand rather than imported — the same trade nameInput.ts
         already makes. */
      :root {
        --ink: #22406b;
        --ink-soft: #3d6690;
        --panel: #ffffff;
        --accent: #ffb347;
        --field-border: #b8d9f7;
        --primary: #f7c948;
        --primary-ink: #5a4310;
        --great: #f6c344;
        --good: #79cf9b;
        --bad: #9fb3cc;
        --terrible: #e8695f;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        margin: 0;
        padding: 0;
        color-scheme: light;
        /* Unlike index.html this page scrolls: a form with the soft keyboard
           open has to. */
        background: linear-gradient(180deg, #2484f0 0%, #a3c5f3 55%, #e8f1fb 100%);
        background-attachment: fixed;
        color: var(--ink);
        font-family: "Zen Maru Gothic", sans-serif;
      }

      main {
        max-width: 420px;
        margin: 0 auto;
        /* env() keeps the panel clear of the notch and the home indicator. */
        padding: calc(24px + env(safe-area-inset-top)) 16px
          calc(32px + env(safe-area-inset-bottom));
      }

      h1 {
        font-size: 22px;
        text-align: center;
        color: #ffffff;
        text-shadow: 0 2px 8px rgba(11, 18, 38, 0.35);
        margin: 0 0 6px;
      }

      .lead {
        text-align: center;
        color: #ffffff;
        text-shadow: 0 1px 6px rgba(11, 18, 38, 0.35);
        font-size: 14px;
        margin: 0 0 20px;
      }

      .panel {
        background: var(--panel);
        border: 2px solid var(--accent);
        border-radius: 16px;
        padding: 20px 18px;
        box-shadow: 0 10px 30px rgba(11, 18, 38, 0.18);
      }

      label,
      .field-label {
        display: block;
        font-size: 15px;
        font-weight: 700;
        margin: 0 0 8px;
      }

      .field {
        margin: 0 0 22px;
      }

      input[type="text"] {
        width: 100%;
        font-family: inherit;
        font-size: 17px;
        color: var(--ink);
        background: #ffffff;
        border: 2px solid var(--field-border);
        border-radius: 10px;
        padding: 11px 12px;
      }

      input[type="text"]:focus {
        outline: none;
        border-color: var(--accent);
      }

      .hint {
        font-size: 12px;
        color: var(--ink-soft);
        margin: 6px 0 0;
      }

      .choices {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      .choice {
        font-family: inherit;
        font-size: 15px;
        color: var(--ink-soft);
        background: #ffffff;
        border: 2px solid var(--field-border);
        border-radius: 999px;
        padding: 9px 14px;
        cursor: pointer;
      }

      .choice[aria-pressed="true"] {
        color: var(--ink);
        border-color: var(--accent);
        background: #fff6e6;
        font-weight: 700;
      }

      .choice .dot {
        display: inline-block;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        margin-right: 6px;
        vertical-align: -1px;
      }

      .send {
        width: 100%;
        font-family: inherit;
        font-size: 18px;
        font-weight: 700;
        color: var(--primary-ink);
        background: var(--primary);
        border: none;
        border-radius: 12px;
        padding: 14px;
        cursor: pointer;
      }

      .send:disabled {
        opacity: 0.6;
        cursor: default;
      }

      .message {
        min-height: 20px;
        font-size: 14px;
        text-align: center;
        margin: 10px 0 0;
        color: #c0392b;
      }

      .back {
        display: block;
        text-align: center;
        margin: 18px 0 0;
        color: #ffffff;
        font-size: 14px;
      }

      .thanks {
        text-align: center;
      }

      .thanks h2 {
        font-size: 20px;
        margin: 0 0 12px;
      }

      .ghost {
        font-family: inherit;
        font-size: 16px;
        color: var(--ink-soft);
        background: #ffffff;
        border: 2px solid var(--field-border);
        border-radius: 12px;
        padding: 12px 18px;
        margin: 6px 4px 0;
        cursor: pointer;
      }

      [hidden] {
        display: none !important;
      }
    </style>
  </head>
  <body>
    <main>
      <h1>イベントをおくる</h1>
      <p class="lead">人生ゲームでおきてほしいことを、おしえてね。</p>

      <section class="panel" id="form">
        <div class="field">
          <label for="text">どんなイベント？</label>
          <input id="text" type="text" placeholder="文化祭で大かっさい" autocomplete="off" />
          <p class="hint" id="text-hint"></p>
        </div>

        <div class="field">
          <span class="field-label">いつのこと？</span>
          <div class="choices" id="stages"></div>
        </div>

        <div class="field">
          <span class="field-label">いいこと？ わるいこと？</span>
          <div class="choices" id="tiers"></div>
        </div>

        <div class="field">
          <label for="name">なまえ（なくてもOK）</label>
          <input id="name" type="text" placeholder="ひで" autocomplete="off" />
        </div>

        <button class="send" id="send" type="button">おくる</button>
        <p class="message" id="message" role="status"></p>
      </section>

      <section class="panel thanks" id="thanks" hidden>
        <h2>ありがとう！</h2>
        <p>おくってくれたイベント、ゲームにはいるかも。</p>
        <button class="ghost" id="again" type="button">もう一つおくる</button>
        <button class="ghost" id="home" type="button">ゲームにもどる</button>
      </section>

      <a class="back" href="/">← ゲームにもどる</a>
    </main>
    <script type="module" src="/src/survey/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 6: Write `src/survey/main.ts`**

```ts
// The survey page's wiring. Every decision it makes lives in
// core/suggestion.ts or survey/draft.ts — this file only moves values
// between the DOM and those, which is why it has no tests of its own.

import { clampFieldValue, MAX_NAME_LENGTH } from '../core/leaderboard';
import type { Tier } from '../core/life/board';
import {
  MAX_TEXT_LENGTH,
  STAGE_CHOICES,
  TIER_CHOICES,
  sanitizeSuggestion,
} from '../core/suggestion';
import { submitSuggestion } from '../firebase';
import { type Draft, EMPTY_DRAFT, draftError } from './draft';

const TIER_COLORS: Record<Tier, string> = {
  great: 'var(--great)',
  good: 'var(--good)',
  bad: 'var(--bad)',
  terrible: 'var(--terrible)',
};

const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`missing #${id}`);
  return element as T;
};

const form = byId('form');
const thanks = byId('thanks');
const textInput = byId<HTMLInputElement>('text');
const nameInput = byId<HTMLInputElement>('name');
const textHint = byId('text-hint');
const stages = byId('stages');
const tiers = byId('tiers');
const send = byId<HTMLButtonElement>('send');
const message = byId('message');

let draft: Draft = { ...EMPTY_DRAFT };

// maxLength counts UTF-16 units, so doubling leaves room for surrogate pairs
// to reach the clamp below rather than being cut in half by the browser. The
// `input` handlers are the real limit; this only stops a runaway paste.
textInput.maxLength = MAX_TEXT_LENGTH * 2;
nameInput.maxLength = MAX_NAME_LENGTH * 2;

function say(text: string): void {
  message.textContent = text;
}

function showRemaining(): void {
  const used = [...draft.text].length;
  textHint.textContent = `あと${Math.max(0, MAX_TEXT_LENGTH - used)}文字`;
}

/** Repaints one row of choices so exactly the picked one reads as pressed. */
function repaint(row: HTMLElement, picked: string | null): void {
  for (const button of row.querySelectorAll<HTMLButtonElement>('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.value === picked));
  }
}

function buildChoices(): void {
  for (const stage of STAGE_CHOICES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'choice';
    button.dataset.value = stage;
    button.textContent = stage;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      draft = { ...draft, stage };
      repaint(stages, stage);
      say('');
    });
    stages.append(button);
  }

  for (const choice of TIER_CHOICES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'choice';
    button.dataset.value = choice.value;
    button.setAttribute('aria-pressed', 'false');

    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = TIER_COLORS[choice.value];
    button.append(dot, document.createTextNode(choice.label));

    button.addEventListener('click', () => {
      draft = { ...draft, tier: choice.value };
      repaint(tiers, choice.value);
      say('');
    });
    tiers.append(button);
  }
}

function reset(): void {
  draft = { ...EMPTY_DRAFT };
  textInput.value = '';
  nameInput.value = '';
  repaint(stages, null);
  repaint(tiers, null);
  say('');
  showRemaining();
  thanks.hidden = true;
  form.hidden = false;
}

async function submit(): Promise<void> {
  const problem = draftError(draft);
  if (problem !== null) {
    say(problem);
    return;
  }

  const suggestion = sanitizeSuggestion(draft);
  if (suggestion === null) {
    say('おくれないみたい。かきなおしてね');
    return;
  }

  send.disabled = true;
  say('おくっているよ…');
  try {
    await submitSuggestion(suggestion);
    form.hidden = true;
    thanks.hidden = false;
  } catch (error) {
    // Everything the player typed stays on screen: a flaky network must not
    // eat the sentence they just wrote.
    console.warn('submitSuggestion failed', error);
    say('おくれませんでした。もういちどためしてね');
  } finally {
    send.disabled = false;
  }
}

textInput.addEventListener('input', () => {
  const clamped = clampFieldValue(textInput.value, MAX_TEXT_LENGTH);
  if (clamped !== textInput.value) textInput.value = clamped;
  draft = { ...draft, text: clamped };
  showRemaining();
  say('');
});

nameInput.addEventListener('input', () => {
  const clamped = clampFieldValue(nameInput.value);
  if (clamped !== nameInput.value) nameInput.value = clamped;
  draft = { ...draft, name: clamped };
});

send.addEventListener('click', () => {
  void submit();
});

byId('again').addEventListener('click', reset);
byId('home').addEventListener('click', () => {
  window.location.href = '/';
});

buildChoices();
showRemaining();
```

- [ ] **Step 7: Teach Vite about the second page**

Replace `vite.config.ts` entirely:

```ts
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Two pages, not one: index.html is the game's canvas, survey.html is the
// event form. Naming index.html explicitly is required — the moment
// rollupOptions.input is set, Vite stops inferring it.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        survey: fileURLToPath(new URL('./survey.html', import.meta.url)),
      },
    },
  },
});
```

- [ ] **Step 8: Teach CI that the page exists**

In `.github/workflows/deploy.yml`, under `on.push.paths`, add `survey.html` directly after the `index.html` line:

```yaml
      - 'index.html'
      # Without this a survey-only change never deploys, exactly as the
      # firestore.rules line below notes for rules.
      - 'survey.html'
```

- [ ] **Step 9: Verify the build produces both pages**

Run: `pnpm build && ls dist`
Expected: PASS, and `dist/` contains **both** `index.html` and `survey.html`.

- [ ] **Step 10: Verify the page in a browser**

Run: `pnpm dev`, then open `http://localhost:5173/survey.html`.

Check, in order:
1. Five stage buttons read 高校1年 … 社会人; four tier buttons read すごくいいこと … すごくわるいこと with their colour dots.
2. 「おくる」 with nothing filled in shows 「イベントをかいてね」; picking text but no stage shows 「いつのことかをえらんでね」.
3. Typing past 20 characters stops at 20 and the counter reaches 「あと0文字」.
4. A complete submission reaches the thank-you panel, and 「もう一つおくる」 returns to an empty form.
5. The submitted document appears in the Firestore emulator UI (`VITE_EMULATORS=1 pnpm dev` with `npx firebase-tools@15.28.2 emulators:start --only firestore`) under `suggestions`, carrying the stage and tier as strings.

Note: on `localhost` App Check's debug token is unregistered, so a **production** write from dev fails with a 403 — run this check against the emulator, where App Check is not enforced.

- [ ] **Step 11: Run the suite and the linter**

Run: `pnpm test && pnpm lint`
Expected: PASS.

- [ ] **Step 12: Commit**

```bash
git add survey.html src/survey vite.config.ts .github/workflows/deploy.yml src/__tests__/surveyDraft.test.ts
git commit -m "$(cat <<'EOF'
イベントぼしゅう: /survey.html

A second Vite entry: a plain-DOM form in 人生ゲーム's daylight palette, with
the stage and tier choices generated from board.ts so the form cannot drift
from the pools. What to tell a player about an unfinished form lives pure in
survey/draft.ts; main.ts is wiring only.

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: The way in — a footer button on the menu

**Files:**
- Modify: `src/ui/menuLayout.ts` (new `surveyButtonY`, `SURVEY_BUTTON_HEIGHT`, `SURVEY_BUTTON_WIDTH`)
- Modify: `src/scenes/MenuScene.ts` (build the button in `create()`)
- Test: `src/__tests__/menuLayout.test.ts` (add a describe block)

**Interfaces:**
- Consumes: `CARD_BOTTOM_MARGIN`, `cardHeight`, `cardTops` from `src/ui/menuLayout.ts`; `HEIGHT`, `WIDTH` from `src/gameConfig.ts`.
- Produces: `SURVEY_BUTTON_HEIGHT: 40`, `SURVEY_BUTTON_WIDTH: 200`, `surveyButtonY(canvasHeight: number): number` from `src/ui/menuLayout.ts`.

- [ ] **Step 1: Write the failing test**

Append to `src/__tests__/menuLayout.test.ts` (extend the existing import from `../ui/menuLayout` with the three new names):

```ts
describe('surveyButtonY', () => {
  // The stack hangs from CARD_BOTTOM_MARGIN above the bottom edge; the button
  // lives in that gap, which is the only space on the menu nothing else uses.
  it('sits below the card stack', () => {
    const bottomOfStack = CANVAS - CARD_BOTTOM_MARGIN;
    expect(surveyButtonY(CANVAS) - SURVEY_BUTTON_HEIGHT / 2).toBeGreaterThan(bottomOfStack);
  });

  // Phaser coordinates, not CSS insets: the canvas is full-bleed, so clearance
  // from the home indicator has to be built into the layout itself.
  it('keeps clear of the bottom edge', () => {
    expect(CANVAS - (surveyButtonY(CANVAS) + SURVEY_BUTTON_HEIGHT / 2)).toBeGreaterThanOrEqual(24);
  });

  it('tracks the canvas height it is given', () => {
    expect(surveyButtonY(1000) - surveyButtonY(900)).toBe(100);
  });
});
```

`CANVAS` is the 932 constant already at the top of that file; the new names
(`SURVEY_BUTTON_HEIGHT`, `surveyButtonY`) join the existing import list from
`../ui/menuLayout`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run src/__tests__/menuLayout.test.ts`
Expected: FAIL — `surveyButtonY is not a function` (or an import error on the new names).

- [ ] **Step 3: Add the geometry**

Append to `src/ui/menuLayout.ts`:

```ts
export const SURVEY_BUTTON_WIDTH = 200;
export const SURVEY_BUTTON_HEIGHT = 40;

/**
 * Centre of the 「イベントをおくる」 button.
 *
 * It lives in the gap `CARD_BOTTOM_MARGIN` already leaves under the stack —
 * the one band of the menu nothing else occupies — and is measured from the
 * bottom edge so it keeps its clearance from the home indicator whatever the
 * canvas height is. Clearance is in Phaser coordinates because the canvas is
 * full-bleed: CSS insets on #app would letterbox the game instead.
 */
export function surveyButtonY(canvasHeight: number): number {
  return canvasHeight - 48;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm vitest run src/__tests__/menuLayout.test.ts`
Expected: PASS.

- [ ] **Step 5: Build the button in the scene**

In `src/scenes/MenuScene.ts`, extend the `../ui/menuLayout` import with `SURVEY_BUTTON_HEIGHT`, `SURVEY_BUTTON_WIDTH` and `surveyButtonY`, then add this call at the end of `create()`, after the entrance tweens:

```ts
    this.buildSurveyButton();
```

and this method after `drawSky()`:

```ts
  /**
   * The way to /survey.html, where players send in event ideas.
   *
   * Deliberately not filtered by `isDebug`, unlike the game cards: 人生ゲーム
   * is still unreleased, and the survey exists to fill its pools *before* it
   * ships — so it has to be reachable by people who cannot yet see the game.
   */
  private buildSurveyButton(): void {
    const y = surveyButtonY(HEIGHT);

    const panel = this.add
      .rectangle(WIDTH / 2, y, SURVEY_BUTTON_WIDTH, SURVEY_BUTTON_HEIGHT, 0x101c38, PANEL_ALPHA)
      .setStrokeStyle(2, 0xffb347)
      .setInteractive({ useHandCursor: true });
    const label = this.add
      .text(WIDTH / 2, y, 'イベントをおくる', {
        fontFamily: FONT,
        fontSize: '15px',
        color: BRIGHT,
      })
      .setOrigin(0.5);

    panel.on('pointerup', () => {
      window.location.href = '/survey.html';
    });

    // Entrance to match the cards', so it does not pop in ahead of them.
    [panel, label].forEach((object) => {
      object.setAlpha(0);
    });
    this.tweens.add({
      targets: [panel, label],
      alpha: 1,
      duration: 220,
      delay: this.cards.length * 80,
      ease: 'Sine.easeOut',
    });
  }
```

- [ ] **Step 6: Preload the button's glyphs**

Phaser paints text onto canvas, and canvas never reflows when a webfont arrives late — a label drawn before its Zen Maru Gothic subset loaded keeps the fallback font for the whole session. `MenuScene` already imports `ensureGlyphs` (`src/ui/fontReady.ts`, signature `ensureGlyphs(text: string): Promise<void>`); `repaintText` from the same module is the repaint half. Extend the import to `import { ensureGlyphs, repaintText } from '../ui/fontReady';` and end `buildSurveyButton()` with:

```ts
    // Repainted once the subset lands, the same way a fetched board is.
    const generation = this.buildGen;
    void ensureGlyphs(LABEL).then(() => {
      if (this.buildGen === generation && label.active) repaintText(label, LABEL);
    });
```

with `const LABEL = 'イベントをおくる';` at the top of the method, and the label built from it. The `buildGen` guard is the one `fetchBoard` already uses: a promise started by one `create()` must not touch the next one's destroyed objects.

- [ ] **Step 7: Verify in the browser**

Run: `pnpm dev`, open `http://localhost:5173/`.
Expected: 「イベントをおくる」 sits under the card stack, clear of the bottom edge, **with no `?debug=true` in the URL**. Tapping it opens the survey page. Then reload with `?debug=true` and confirm it is still there and the 人生ゲーム card has appeared above it.

- [ ] **Step 8: Run the suite and the linter**

Run: `pnpm test && pnpm lint`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/ui/menuLayout.ts src/scenes/MenuScene.ts src/__tests__/menuLayout.test.ts
git commit -m "$(cat <<'EOF'
メニュー: イベントをおくる ボタン

A footer button to /survey.html in the band CARD_BOTTOM_MARGIN already
leaves under the card stack. Not filtered by isDebug, unlike the cards: the
survey fills 人生ゲーム's pools before it ships, so it has to be reachable by
people who cannot yet see the game.

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Done when

- `pnpm test` and `pnpm lint` pass, and `pnpm build` emits both `dist/index.html` and `dist/survey.html`.
- The menu shows 「イベントをおくる」 without `?debug=true`, and it opens the form.
- A complete submission writes one `suggestions` document carrying `text`, `stage` (a stage *name*), `tier`, `name` and a server `createdAt`.
- The rules reject a document with an unknown key, a missing field, a stage or tier outside the lists, or a client-supplied `createdAt`, and reject every read, update and delete.
- `.github/workflows/deploy.yml` deploys on a change to `survey.html`.
