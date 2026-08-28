# Online Leaderboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A shared online top-5 ranking per game, readable by everyone, writable only through a server-validated Cloud Function, with in-game name entry when a score qualifies.

**Architecture:** Firestore holds one doc per game (`leaderboards/bird`) with the sorted top-5 entries array; rules allow public read and deny all client writes. A callable Cloud Function `submitScore` (new `functions/` pnpm-workspace package, region asia-northeast1) is the only write path and updates the doc in a transaction. The browser reads the doc directly with the Firebase web SDK and calls the function via `httpsCallable`.

**Tech Stack:** Phaser 3, TypeScript, Vite, vitest, Firebase (Hosting, Firestore, Cloud Functions gen2 / Node 22, `firebase` web SDK, `firebase-admin`, `firebase-functions` v6).

**Spec:** `docs/superpowers/specs/2026-08-29-online-leaderboard-design.md`

## Global Constraints

- Top **5** entries per game; ties broken by earlier submission (existing entries beat the newcomer at equal score).
- `gameKey` is lowercase `bird` (the Firestore doc id); the Phaser scene key stays `Bird` and is unrelated.
- Score: integer **1–999**. Name: trimmed, control/format characters stripped, **1–10 code points**.
- Entry shape everywhere: `{ name: string; score: number; at: number }` — `at` is epoch milliseconds (the spec's "timestamp"; a plain number keeps the core pure and JSON-serializable through the callable).
- Region **asia-northeast1** for both the function and Firestore.
- All UI text is Japanese in DotGothic16, matching existing scenes (`TEXT_STYLE` in BirdScene, `FONT` in MenuScene).
- localStorage personal best (`src/core/highScore.ts`) is untouched.
- TDD for pure logic; Firebase/DOM glue stays thin and is verified against the emulator in Task 8.
- Run all tests with `pnpm test` from the repo root (root vitest also picks up `functions/src/__tests__/`).

---

### Task 1: Functions package with pure leaderboard core

**Files:**
- Modify: `pnpm-workspace.yaml`
- Create: `functions/package.json`
- Create: `functions/tsconfig.json`
- Create: `functions/.gitignore`
- Create: `functions/src/core.ts`
- Test: `functions/src/__tests__/core.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces (used by Task 2):
  - `interface Entry { name: string; score: number; at: number }`
  - `applyScore(entries: Entry[], candidate: Entry): { entries: Entry[]; qualified: boolean }`
  - `isValidScore(v: unknown): v is number`
  - `sanitizeName(raw: unknown): string | null`
  - `const MAX_SCORE = 999`, `const TOP_N = 5`, `const MAX_NAME_LENGTH = 10`

- [ ] **Step 1: Declare the workspace and scaffold the package**

Replace the whole `pnpm-workspace.yaml` with:

```yaml
packages:
  - 'functions'

allowBuilds:
  esbuild: true
```

Create `functions/package.json` (CommonJS on purpose — the root is `"type": "module"`, but this package has its own package.json without that field, which keeps the Firebase Functions build conventional):

```json
{
  "name": "aoharu-functions",
  "private": true,
  "version": "0.0.0",
  "main": "lib/index.js",
  "engines": { "node": "22" },
  "scripts": { "build": "tsc" },
  "dependencies": {
    "firebase-admin": "^13.0.0",
    "firebase-functions": "^6.1.0"
  },
  "devDependencies": {
    "typescript": "^5.6.0"
  }
}
```

Create `functions/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "moduleResolution": "node",
    "outDir": "lib",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "sourceMap": true
  },
  "include": ["src"],
  "exclude": ["src/__tests__"]
}
```

Create `functions/.gitignore`:

```
lib/
node_modules/
```

Run: `pnpm install`
Expected: succeeds; `functions/node_modules` appears.

- [ ] **Step 2: Write the failing tests**

Create `functions/src/__tests__/core.test.ts` (root vitest discovers this path; vitest itself resolves from the root install):

```ts
import { describe, expect, it } from 'vitest';

import { applyScore, isValidScore, sanitizeName, type Entry } from '../core';

const e = (name: string, score: number, at = 0): Entry => ({ name, score, at });

describe('applyScore', () => {
  it('adds to an empty board and qualifies', () => {
    const r = applyScore([], e('とり', 3, 100));
    expect(r.qualified).toBe(true);
    expect(r.entries).toEqual([e('とり', 3, 100)]);
  });

  it('inserts in descending score order', () => {
    const board = [e('a', 10), e('b', 4)];
    const r = applyScore(board, e('c', 7, 1));
    expect(r.entries.map((x) => x.name)).toEqual(['a', 'c', 'b']);
    expect(r.qualified).toBe(true);
  });

  it('trims to five entries', () => {
    const board = [e('a', 50), e('b', 40), e('c', 30), e('d', 20), e('e', 10)];
    const r = applyScore(board, e('f', 25, 1));
    expect(r.entries).toHaveLength(5);
    expect(r.entries.map((x) => x.name)).toEqual(['a', 'b', 'c', 'd', 'f']);
    expect(r.qualified).toBe(true);
  });

  it('an existing entry wins a tie: matching 5th place does not qualify', () => {
    const board = [e('a', 50), e('b', 40), e('c', 30), e('d', 20), e('e', 10)];
    const r = applyScore(board, e('f', 10, 1));
    expect(r.qualified).toBe(false);
    expect(r.entries).toEqual(board);
  });

  it('a tie mid-board keeps the existing entry ahead of the newcomer', () => {
    const board = [e('a', 50), e('b', 30)];
    const r = applyScore(board, e('c', 30, 1));
    expect(r.entries.map((x) => x.name)).toEqual(['a', 'b', 'c']);
  });

  it('does not mutate the input array', () => {
    const board = [e('a', 50)];
    applyScore(board, e('b', 60, 1));
    expect(board).toEqual([e('a', 50)]);
  });
});

describe('isValidScore', () => {
  it.each([1, 500, 999])('accepts %d', (n) => {
    expect(isValidScore(n)).toBe(true);
  });
  it.each([0, -1, 1000, 1.5, NaN, Infinity, '5', null, undefined, {}])(
    'rejects %p',
    (v) => {
      expect(isValidScore(v)).toBe(false);
    },
  );
});

describe('sanitizeName', () => {
  it('trims surrounding whitespace', () => {
    expect(sanitizeName('  とり  ')).toBe('とり');
  });
  it('strips control and format characters', () => {
    expect(sanitizeName('と\u0000り\u200b')).toBe('とり');
  });
  it('accepts a 10-code-point Japanese name', () => {
    expect(sanitizeName('あいうえおかきくけこ')).toBe('あいうえおかきくけこ');
  });
  it('rejects an 11-code-point name', () => {
    expect(sanitizeName('あいうえおかきくけこさ')).toBeNull();
  });
  it('rejects empty and whitespace-only input', () => {
    expect(sanitizeName('')).toBeNull();
    expect(sanitizeName('   ')).toBeNull();
  });
  it('rejects non-strings', () => {
    expect(sanitizeName(42)).toBeNull();
    expect(sanitizeName(null)).toBeNull();
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL — cannot resolve `../core`.

- [ ] **Step 4: Implement the core**

Create `functions/src/core.ts`:

```ts
// Pure leaderboard logic — no Firebase imports, unit-tested without emulators.

export const TOP_N = 5;
export const MAX_SCORE = 999;
export const MAX_NAME_LENGTH = 10;

export interface Entry {
  name: string;
  score: number;
  /** Epoch milliseconds of submission. */
  at: number;
}

/**
 * Inserts `candidate` into the board: descending by score, ties broken by
 * earlier submission (the sort is stable and the candidate is appended last,
 * so existing entries stay ahead at equal score), trimmed to TOP_N.
 */
export function applyScore(
  entries: Entry[],
  candidate: Entry,
): { entries: Entry[]; qualified: boolean } {
  const merged = [...entries, candidate];
  merged.sort((a, b) => b.score - a.score);
  const top = merged.slice(0, TOP_N);
  return { entries: top, qualified: top.includes(candidate) };
}

export function isValidScore(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_SCORE;
}

/** Returns the cleaned name, or null if nothing valid remains. */
export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  const length = [...cleaned].length;
  return length >= 1 && length <= MAX_NAME_LENGTH ? cleaned : null;
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS — new core tests plus all existing suites.

- [ ] **Step 6: Commit**

```bash
git add pnpm-workspace.yaml functions/ pnpm-lock.yaml
git commit -m "feat: functions package with pure leaderboard core"
```

---

### Task 2: submitScore callable, Firestore rules, firebase.json

**Files:**
- Create: `functions/src/index.ts`
- Create: `firestore.rules`
- Modify: `firebase.json`

**Interfaces:**
- Consumes: `applyScore`, `isValidScore`, `sanitizeName`, `Entry` from `functions/src/core.ts` (Task 1).
- Produces: deployed callable `submitScore` in asia-northeast1. Request data `{ gameKey: string; score: number; name: string }`; response `{ qualified: boolean; entries: Entry[] }`; throws `HttpsError('invalid-argument', …)` on bad input. Firestore doc `leaderboards/{gameKey}` shaped `{ entries: Entry[] }`.

- [ ] **Step 1: Write the function**

Create `functions/src/index.ts`:

```ts
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { applyScore, isValidScore, sanitizeName, type Entry } from './core';

const GAME_KEYS = new Set(['bird']);

initializeApp();
const db = getFirestore();

export const submitScore = onCall({ region: 'asia-northeast1' }, async (request) => {
  const data = (request.data ?? {}) as Record<string, unknown>;

  const gameKey = data.gameKey;
  if (typeof gameKey !== 'string' || !GAME_KEYS.has(gameKey)) {
    throw new HttpsError('invalid-argument', 'unknown game');
  }
  if (!isValidScore(data.score)) {
    throw new HttpsError('invalid-argument', 'invalid score');
  }
  const name = sanitizeName(data.name);
  if (name === null) {
    throw new HttpsError('invalid-argument', 'invalid name');
  }
  const score = data.score;

  const ref = db.collection('leaderboards').doc(gameKey);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const entries = (snap.data()?.entries ?? []) as Entry[];
    const result = applyScore(entries, { name, score, at: Date.now() });
    if (result.qualified) tx.set(ref, { entries: result.entries });
    return result;
  });
});
```

- [ ] **Step 2: Write the security rules**

Create `firestore.rules` (read-only to clients; the Admin SDK in the function bypasses rules, so this denies every browser write):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /leaderboards/{gameKey} {
      allow read: if true;
      allow write: if false;
    }
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

- [ ] **Step 3: Wire firebase.json**

Replace `firebase.json` with:

```json
{
  "hosting": {
    "public": "dist",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"]
  },
  "firestore": {
    "rules": "firestore.rules"
  },
  "functions": [
    {
      "source": "functions",
      "codebase": "default",
      "predeploy": ["pnpm --dir \"$RESOURCE_DIR\" run build"]
    }
  ],
  "emulators": {
    "firestore": { "port": 8080 },
    "functions": { "port": 5001 },
    "ui": { "enabled": true }
  }
}
```

- [ ] **Step 4: Verify the function compiles and tests stay green**

Run: `pnpm --dir functions build && pnpm test`
Expected: tsc exits 0 (creates `functions/lib/`), all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add functions/src/index.ts firestore.rules firebase.json
git commit -m "feat: submitScore callable with read-only Firestore rules"
```

---

### Task 3: Client pure core — qualifies and sanitizeName

**Files:**
- Create: `src/core/leaderboard.ts`
- Test: `src/__tests__/leaderboard.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces (used by Tasks 4–7):
  - `const BIRD_GAME_KEY = 'bird'`
  - `interface Entry { name: string; score: number; at: number }`
  - `qualifies(entries: Entry[], score: number): boolean` — `entries` must be sorted descending (the server invariant)
  - `sanitizeName(raw: string): string | null`
  - `const MAX_NAME_LENGTH = 10`

This intentionally duplicates two small functions from `functions/src/core.ts` rather than sharing a package across the bundler/functions boundary — the trade-off the spec accepts to keep both sides trivially buildable.

- [ ] **Step 1: Write the failing tests**

Create `src/__tests__/leaderboard.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import { qualifies, sanitizeName, type Entry } from '../core/leaderboard';

const e = (name: string, score: number): Entry => ({ name, score, at: 0 });

describe('qualifies', () => {
  const fullBoard = [e('a', 50), e('b', 40), e('c', 30), e('d', 20), e('e', 10)];

  it('any positive score qualifies on a board with fewer than five entries', () => {
    expect(qualifies([], 1)).toBe(true);
    expect(qualifies([e('a', 99)], 1)).toBe(true);
  });

  it('beating fifth place qualifies', () => {
    expect(qualifies(fullBoard, 11)).toBe(true);
  });

  it('matching fifth place does not qualify (existing entry wins the tie)', () => {
    expect(qualifies(fullBoard, 10)).toBe(false);
  });

  it('below fifth place does not qualify', () => {
    expect(qualifies(fullBoard, 9)).toBe(false);
  });

  it('zero never qualifies', () => {
    expect(qualifies([], 0)).toBe(false);
  });
});

describe('sanitizeName', () => {
  it('trims and strips control characters', () => {
    expect(sanitizeName(' と\u0000り ')).toBe('とり');
  });
  it('accepts up to 10 code points and rejects 11', () => {
    expect(sanitizeName('あいうえおかきくけこ')).toBe('あいうえおかきくけこ');
    expect(sanitizeName('あいうえおかきくけこさ')).toBeNull();
  });
  it('rejects empty results', () => {
    expect(sanitizeName('   ')).toBeNull();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL — cannot resolve `../core/leaderboard`.

- [ ] **Step 3: Implement**

Create `src/core/leaderboard.ts`:

```ts
// Pure client-side leaderboard logic. Mirrors the authoritative rules in
// functions/src/core.ts — the server re-checks everything; this exists so
// the UI can decide locally whether to prompt for a name.

export const BIRD_GAME_KEY = 'bird';
export const TOP_N = 5;
export const MAX_NAME_LENGTH = 10;

export interface Entry {
  name: string;
  score: number;
  /** Epoch milliseconds of submission. */
  at: number;
}

/** `entries` is the fetched board, sorted descending (the server invariant). */
export function qualifies(entries: Entry[], score: number): boolean {
  if (score < 1) return false;
  if (entries.length < TOP_N) return true;
  return score > entries[entries.length - 1].score;
}

/** Returns the cleaned name, or null if nothing valid remains. */
export function sanitizeName(raw: string): string | null {
  const cleaned = raw.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  const length = [...cleaned].length;
  return length >= 1 && length <= MAX_NAME_LENGTH ? cleaned : null;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/leaderboard.ts src/__tests__/leaderboard.test.ts
git commit -m "feat: client-side qualification and name sanitization"
```

---

### Task 4: Firebase web SDK glue

**Files:**
- Modify: `package.json` (root — add `firebase` dependency)
- Create: `src/firebase.ts`

**Interfaces:**
- Consumes: `Entry` from `src/core/leaderboard.ts` (Task 3); the deployed/emulated `submitScore` callable (Task 2).
- Produces (used by Tasks 6–7):
  - `fetchTop(gameKey: string): Promise<Entry[]>` — rejects on network/permission failure
  - `submitScoreOnline(gameKey: string, score: number, name: string): Promise<{ qualified: boolean; entries: Entry[] }>`

- [ ] **Step 1: Add the dependency**

Run: `pnpm add firebase`
Expected: `firebase` lands in root dependencies.

- [ ] **Step 2: Get the web app config**

Run: `npx firebase-tools@15.28.2 apps:sdkconfig web --project aoharu-34d5b0`

- If it prints a config object, use those exact values in Step 3.
- If it reports no web app exists, first run `npx firebase-tools@15.28.2 apps:create web aoharu --project aoharu-34d5b0`, then re-run the sdkconfig command.
- If it reports not logged in, stop and ask the user to run `! npx firebase login` in the session, then retry.

These values are public identifiers (they ship in the JS bundle of every Firebase web app); committing them is normal and safe — security comes from the rules and the function, not from hiding the config.

- [ ] **Step 3: Write the glue module**

Create `src/firebase.ts`, substituting the real config from Step 2 for the UPPERCASE placeholders:

```ts
// All Firebase-touching client code lives here; everything is thin glue over
// the SDK so the logic in src/core/leaderboard.ts stays pure and tested.

import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

import type { Entry } from './core/leaderboard';

const app = initializeApp({
  apiKey: 'FROM_SDKCONFIG',
  authDomain: 'FROM_SDKCONFIG',
  projectId: 'aoharu-34d5b0',
  storageBucket: 'FROM_SDKCONFIG',
  messagingSenderId: 'FROM_SDKCONFIG',
  appId: 'FROM_SDKCONFIG',
});

const db = getFirestore(app);
const fns = getFunctions(app, 'asia-northeast1');

// Opt-in so a plain `pnpm dev` still talks to production data:
// VITE_EMULATORS=1 pnpm dev
if (import.meta.env.VITE_EMULATORS === '1') {
  connectFirestoreEmulator(db, 'localhost', 8080);
  connectFunctionsEmulator(fns, 'localhost', 5001);
}

export async function fetchTop(gameKey: string): Promise<Entry[]> {
  const snap = await getDoc(doc(db, 'leaderboards', gameKey));
  return (snap.data()?.entries ?? []) as Entry[];
}

export interface SubmitResult {
  qualified: boolean;
  entries: Entry[];
}

export async function submitScoreOnline(
  gameKey: string,
  score: number,
  name: string,
): Promise<SubmitResult> {
  const call = httpsCallable<{ gameKey: string; score: number; name: string }, SubmitResult>(
    fns,
    'submitScore',
  );
  return (await call({ gameKey, score, name })).data;
}
```

- [ ] **Step 4: Verify the build**

Run: `pnpm run build && pnpm test`
Expected: tsc + vite succeed (note: `noUnusedLocals` is on — `src/firebase.ts` has no importers yet, but its own exports keep it compiling; the file just must not have unused locals). Tests PASS.

- [ ] **Step 5: Commit**

```bash
git add package.json pnpm-lock.yaml src/firebase.ts
git commit -m "feat: firebase web SDK glue for leaderboard reads and submits"
```

---

### Task 5: Name-entry DOM overlay

**Files:**
- Create: `src/ui/nameInput.ts`

**Interfaces:**
- Consumes: `sanitizeName`, `MAX_NAME_LENGTH` from `src/core/leaderboard.ts` (Task 3).
- Produces (used by Task 6): `promptName(): Promise<string | null>` — resolves with a sanitized name on とうろく, `null` on キャンセル. Never rejects.

- [ ] **Step 1: Write the overlay**

An HTML overlay rather than canvas text so Japanese IME input works. Styling mirrors the game-over panel (navy `#0b1226`, accent `#4da6ff`, DotGothic16). Create `src/ui/nameInput.ts`:

```ts
import { MAX_NAME_LENGTH, sanitizeName } from '../core/leaderboard';

const FONT = '"DotGothic16", sans-serif';

/**
 * Shows a modal name-entry form over the canvas. Resolves with the sanitized
 * name, or null if the player cancels. IME-friendly: it is a real <input>.
 */
export function promptName(): Promise<string | null> {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:1000;display:flex;align-items:center;' +
      'justify-content:center;background:rgba(11,18,38,0.6)';

    const panel = document.createElement('div');
    panel.style.cssText =
      'background:#0b1226;border:2px solid #4da6ff;border-radius:8px;' +
      'padding:24px;display:flex;flex-direction:column;gap:16px;' +
      `width:min(320px,85vw);font-family:${FONT};color:#e8f4ff;text-align:center`;

    const label = document.createElement('div');
    label.textContent = 'ランキング入り！なまえを入力';
    label.style.cssText = 'font-size:18px';

    const input = document.createElement('input');
    input.type = 'text';
    // maxLength counts UTF-16 units, not code points — close enough for the
    // field; sanitizeName is the real gate.
    input.maxLength = MAX_NAME_LENGTH;
    input.style.cssText =
      'font-size:20px;padding:8px;border-radius:4px;border:1px solid #9fb4d8;' +
      `background:#131d36;color:#e8f4ff;text-align:center;font-family:${FONT}`;

    const makeButton = (text: string, primary: boolean): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.style.cssText =
        'font-size:18px;padding:10px 0;border-radius:4px;cursor:pointer;' +
        `font-family:${FONT};` +
        (primary
          ? 'background:#4da6ff;color:#06121f;border:none'
          : 'background:transparent;color:#e8f4ff;border:1px solid #9fb4d8');
      return b;
    };

    const ok = makeButton('とうろく', true);
    const cancel = makeButton('キャンセル', false);
    ok.disabled = true;

    const finish = (value: string | null): void => {
      overlay.remove();
      resolve(value);
    };

    input.addEventListener('input', () => {
      ok.disabled = sanitizeName(input.value) === null;
      ok.style.opacity = ok.disabled ? '0.4' : '1';
    });
    ok.style.opacity = '0.4';
    ok.addEventListener('click', () => {
      const name = sanitizeName(input.value);
      if (name !== null) finish(name);
    });
    cancel.addEventListener('click', () => finish(null));
    input.addEventListener('keydown', (ev) => {
      // isComposing: Enter inside IME conversion must not submit.
      if (ev.key === 'Enter' && !ev.isComposing) ok.click();
    });

    panel.append(label, input, ok, cancel);
    overlay.append(panel);
    document.body.append(overlay);
    input.focus();
  });
}
```

- [ ] **Step 2: Verify the build**

Run: `pnpm run build && pnpm test`
Expected: PASS. (Behavior is DOM glue; it gets exercised end-to-end in Task 8.)

- [ ] **Step 3: Commit**

```bash
git add src/ui/nameInput.ts
git commit -m "feat: IME-friendly name entry overlay"
```

---

### Task 6: BirdScene — ranking on the game-over panel and the submit flow

**Files:**
- Modify: `src/scenes/BirdScene.ts`

**Interfaces:**
- Consumes: `BIRD_GAME_KEY`, `qualifies`, `Entry` (Task 3); `fetchTop`, `submitScoreOnline` (Task 4); `promptName` (Task 5).
- Produces: nothing new for later tasks.

Flow per spec: fetch the board when the scene starts; on game over show the top 5 in the panel; if the score qualifies (client check), open the name prompt; submit; re-render with the new row highlighted. Fetch failure → 「ランキングを取得できませんでした」 and no prompt (qualification is unknowable). Submit failure → 「とうろくに失敗しました」. The server may return `qualified: false` on a lost race — then just render the current board without a highlight.

- [ ] **Step 1: Add imports and fields**

In `src/scenes/BirdScene.ts` add imports:

```ts
import { BIRD_GAME_KEY, qualifies, type Entry } from '../core/leaderboard';
import { fetchTop, submitScoreOnline } from '../firebase';
import { promptName } from '../ui/nameInput';
```

Add fields next to the existing UI fields:

```ts
private rankingRows: Phaser.GameObjects.Text[] = [];
private rankingStatus!: Phaser.GameObjects.Text;
private topPromise!: Promise<Entry[]>;
```

At the end of `create()` (after `this.resetRun();`), start the fetch:

```ts
this.topPromise = fetchTop(BIRD_GAME_KEY);
// Swallow here; runRankingFlow awaits and handles the real failure. Without
// this, a fetch that fails before game over is an unhandled rejection.
this.topPromise.catch(() => {});
```

- [ ] **Step 2: Rebuild the game-over panel with a ranking section**

Replace the body of `buildGameOverUi()` with (panel grows from 350 to 560 tall to fit five rows; buttons move down):

```ts
private buildGameOverUi(): void {
  const cx = WIDTH / 2;
  const cy = HEIGHT / 2 - 30;

  const panel = this.add.rectangle(cx, cy, WIDTH - 80, 560, 0x0b1226, 0.92);
  panel.setStrokeStyle(2, 0x4da6ff);

  const title = this.add
    .text(cx, cy - 230, 'ゲームオーバー', { ...TEXT_STYLE, fontSize: '34px' })
    .setOrigin(0.5);

  this.finalScoreText = this.add
    .text(cx, cy - 175, '', { ...TEXT_STYLE, fontSize: '24px', align: 'center' })
    .setOrigin(0.5);

  const rankingLabel = this.add
    .text(cx, cy - 120, 'ランキング', { ...TEXT_STYLE, fontSize: '22px', color: '#9fb4d8' })
    .setOrigin(0.5);

  this.rankingRows = [0, 1, 2, 3, 4].map((i) =>
    this.add
      .text(cx - 140, cy - 80 + i * 36, `${i + 1}  ---`, {
        ...TEXT_STYLE,
        fontSize: '20px',
        color: '#9fb4d8',
      })
      .setOrigin(0, 0.5),
  );

  this.rankingStatus = this.add
    .text(cx, cy + 115, '', { ...TEXT_STYLE, fontSize: '16px', color: '#9fb4d8' })
    .setOrigin(0.5);

  this.retryButton = this.add
    .rectangle(cx, cy + 170, 220, 56, 0x4da6ff)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', () => this.resetRun());
  const retryLabel = this.add
    .text(cx, cy + 170, 'もう一度', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
    .setOrigin(0.5);

  this.toMenuButton = this.add
    .rectangle(cx, cy + 240, 220, 56, 0x0b1226)
    .setStrokeStyle(2, 0x9fb4d8)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', () => this.scene.start('Menu'));
  const toMenuLabel = this.add
    .text(cx, cy + 240, 'メニューへ', { ...TEXT_STYLE, fontSize: '24px' })
    .setOrigin(0.5);

  this.gameOverUi = this.add
    .container(0, 0, [
      panel,
      title,
      this.finalScoreText,
      rankingLabel,
      ...this.rankingRows,
      this.rankingStatus,
      this.retryButton,
      retryLabel,
      this.toMenuButton,
      toMenuLabel,
    ])
    .setDepth(20)
    .setVisible(false);
}
```

Also change the `finalScoreText` content in `enterGameOver` from two lines to one so it fits the tighter layout (see Step 3).

- [ ] **Step 3: Wire the flow into game over**

Replace `enterGameOver()` and add the two new methods:

```ts
private enterGameOver(): void {
  this.phase = 'gameOver';
  const best = saveBest(this.scene.key, this.scoreState.value); // persist immediately, not on button press
  this.finalScoreText.setText(`スコア: ${this.scoreState.value}　ベスト: ${best}`);
  this.setGameOverUiActive(true);
  void this.runRankingFlow(this.scoreState.value);
}

private async runRankingFlow(score: number): Promise<void> {
  let entries: Entry[];
  try {
    entries = await this.topPromise;
  } catch {
    if (this.sys.isActive() && this.phase === 'gameOver') {
      this.rankingStatus.setText('ランキングを取得できませんでした');
    }
    return;
  }
  // The player may have already tapped もう一度 or left the scene while the
  // fetch was in flight — never touch the panel (or prompt) if so.
  if (!this.sys.isActive() || this.phase !== 'gameOver') return;

  this.renderRanking(entries);
  if (!qualifies(entries, score)) return;

  const name = await promptName();
  if (name === null || !this.sys.isActive() || this.phase !== 'gameOver') return;

  try {
    const result = await submitScoreOnline(BIRD_GAME_KEY, score, name);
    this.topPromise = Promise.resolve(result.entries);
    if (!this.sys.isActive() || this.phase !== 'gameOver') return;
    this.renderRanking(result.entries, result.qualified ? { name, score } : undefined);
  } catch {
    if (this.sys.isActive() && this.phase === 'gameOver') {
      this.rankingStatus.setText('とうろくに失敗しました');
    }
  }
}

private renderRanking(entries: Entry[], highlight?: { name: string; score: number }): void {
  let highlightUsed = false;
  this.rankingRows.forEach((row, i) => {
    const entry = entries[i];
    if (!entry) {
      row.setText(`${i + 1}  ---`).setColor('#9fb4d8');
      return;
    }
    const isNew =
      !highlightUsed &&
      highlight !== undefined &&
      entry.name === highlight.name &&
      entry.score === highlight.score;
    if (isNew) highlightUsed = true;
    row.setText(`${i + 1}  ${entry.name}  ${entry.score}`);
    row.setColor(isNew ? '#ffd76a' : '#e8f4ff');
  });
  this.rankingStatus.setText('');
}
```

Also add to `resetRun()` (before the closing brace) so a fresh run starts with a clean panel state:

```ts
this.rankingRows.forEach((row, i) => row.setText(`${i + 1}  ---`).setColor('#9fb4d8'));
this.rankingStatus.setText('');
```

Ordering note: the existing `create()` calls `buildGameOverUi()` before `resetRun()`, so `rankingRows` is already populated when this new reset code first runs. Keep that ordering.

- [ ] **Step 4: Verify the build and tests**

Run: `pnpm run build && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/scenes/BirdScene.ts
git commit -m "feat: game-over ranking display and name-entry submit flow"
```

---

### Task 7: MenuScene ranking panel

**Files:**
- Modify: `src/games.ts`
- Modify: `src/scenes/MenuScene.ts`

**Interfaces:**
- Consumes: `Entry` (Task 3); `fetchTop` (Task 4).
- Produces: `GameEntry` gains `gameKey: string` (the Firestore doc id, lowercase — distinct from `sceneKey`).

- [ ] **Step 1: Add gameKey to the game registry**

In `src/games.ts`, add to the interface (after `sceneKey`):

```ts
  /** Firestore leaderboard doc id (lowercase, stable). */
  gameKey: string;
```

and to the 青鳥 entry:

```ts
    gameKey: 'bird',
```

- [ ] **Step 2: Build the ranking panel**

In `src/scenes/MenuScene.ts` add imports:

```ts
import { type Entry } from '../core/leaderboard';
import { fetchTop } from '../firebase';
```

Add to `create()` after the `GAMES.forEach` line:

```ts
this.buildRankingPanel();
```

Add the method (below `buildCard`). Geometry: the single card occupies y 260–380; the ground starts at 842; the panel sits between:

```ts
private buildRankingPanel(): void {
  const cx = WIDTH / 2;

  this.add
    .rectangle(cx, 620, CARD_WIDTH, 330, 0x0b1226, 0.85)
    .setStrokeStyle(2, 0x4da6ff);
  this.add
    .text(cx, 495, 'ランキング', { fontFamily: FONT, fontSize: '24px', color: '#e8f4ff' })
    .setOrigin(0.5);

  const rows = [0, 1, 2, 3, 4].map((i) =>
    this.add
      .text(cx - 140, 545 + i * 42, `${i + 1}  ...`, {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#9fb4d8',
      })
      .setOrigin(0, 0.5),
  );

  fetchTop(GAMES[0].gameKey)
    .then((entries) => {
      if (!this.sys.isActive()) return; // scene may have been left mid-fetch
      rows.forEach((row, i) => {
        const entry: Entry | undefined = entries[i];
        if (!entry) {
          row.setText(`${i + 1}  ---`);
          return;
        }
        row.setText(`${i + 1}  ${entry.name}  ${entry.score}`).setColor('#e8f4ff');
      });
    })
    .catch(() => {
      if (!this.sys.isActive()) return;
      rows.forEach((row) => row.setText(''));
      rows[0].setText('ランキングを取得できませんでした').setFontSize(15);
    });
}
```

- [ ] **Step 3: Verify the build and tests**

Run: `pnpm run build && pnpm test`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/games.ts src/scenes/MenuScene.ts
git commit -m "feat: top-5 ranking panel on the menu"
```

---

### Task 8: End-to-end verification against the emulator

**Files:** none created (manual verification task).

**Interfaces:** exercises everything from Tasks 1–7 together.

- [ ] **Step 1: Start the emulators**

The Firestore emulator needs a Java runtime; if `java -version` fails, tell the user before proceeding.

```bash
pnpm --dir functions build
npx firebase-tools@15.28.2 emulators:start --project aoharu-34d5b0
```

Expected: functions emulator lists `submitScore`, Firestore emulator on 8080, UI on 4000.

- [ ] **Step 2: Start the dev server against the emulators**

In a second terminal:

```bash
VITE_EMULATORS=1 pnpm dev
```

- [ ] **Step 3: Walk the checklist in the browser**

Open the dev URL and verify, in order:

1. Menu shows the ranking panel with `1 ---` … `5 ---` (empty board).
2. Play, die with score ≥ 1 → game-over panel shows the empty top 5 and the name prompt appears.
3. Japanese IME input works in the field; とうろく is disabled while the field is empty/whitespace.
4. Submit a name → the list re-renders with the new row in gold (`#ffd76a`).
5. キャンセル on a later qualifying run → no submit, panel just shows the board.
6. Fill the board with 5 scores, then die with a score at or below 5th place → no prompt.
7. Return to the menu → ranking panel shows the same entries.
8. Stop the emulators, reload, play → game still runs; game-over shows 「ランキングを取得できませんでした」; menu shows the failure line. Local ベスト still updates.
9. In the emulator UI (localhost:4000), confirm `leaderboards/bird` holds `{ entries: [...] }` sorted descending, max 5, and that a manual client write attempt is not possible (rules deny).

Record any deviation, fix, and re-verify before moving on.

- [ ] **Step 4: Commit any fixes**

```bash
git add -A
git commit -m "fix: issues found in emulator end-to-end pass"
```

(Skip the commit if nothing changed.)

---

### Task 9: Deploy pipeline and rollout notes

**Files:**
- Modify: `.github/workflows/deploy.yml`
- Modify: `README.md`

**Interfaces:**
- Consumes: everything deployed in Tasks 1–7.
- Produces: CI that deploys hosting + functions + rules on main.

- [ ] **Step 1: Extend the workflow**

In `.github/workflows/deploy.yml`:

Add to the `paths:` list:

```yaml
      - 'functions/**'
      - 'firestore.rules'
```

Replace the final deploy step with:

```yaml
      - name: Deploy to Firebase
        run: npx firebase-tools@15.28.2 deploy --only hosting,functions,firestore:rules --project aoharu-34d5b0 --non-interactive --force
```

(`--force` lets non-interactive runs proceed past confirmation prompts, e.g. deleting a renamed function.)

- [ ] **Step 2: Document the rollout steps in the README**

Append to `README.md` a short section:

```markdown
## Leaderboard rollout (one-time)

Before the first functions deploy:

1. Firebase console → upgrade `aoharu-34d5b0` to the Blaze plan; set a
   Google Cloud budget alert (e.g. ¥100).
2. Firebase console → create the Firestore database, location
   `asia-northeast1`.
3. First functions deploy from an owner account (enables the required
   Google Cloud APIs interactively):
   `npx firebase-tools@15.28.2 deploy --only functions,firestore:rules --project aoharu-34d5b0`
4. Grant the CI deploy service account the extra roles functions need
   (fill in the two placeholders from the Google Cloud console):

   ```bash
   gcloud projects add-iam-policy-binding aoharu-34d5b0 \
     --member "serviceAccount:CI_SERVICE_ACCOUNT_EMAIL" --role roles/firebase.admin
   gcloud iam service-accounts add-iam-policy-binding \
     PROJECT_NUMBER-compute@developer.gserviceaccount.com \
     --member "serviceAccount:CI_SERVICE_ACCOUNT_EMAIL" --role roles/iam.serviceAccountUser
   ```
5. Artifact Registry (stores the function's container image) is free to
   500 MB; add a cleanup policy or occasionally delete old images in the
   console to stay at ¥0.
```

- [ ] **Step 3: Verify and commit**

Run: `pnpm run build && pnpm test`
Expected: PASS (workflow/README changes can't break them; this is the final gate).

```bash
git add .github/workflows/deploy.yml README.md
git commit -m "ci: deploy functions and firestore rules alongside hosting"
```
