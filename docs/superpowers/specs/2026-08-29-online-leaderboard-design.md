# Online Leaderboard — Design

Date: 2026-08-29
Status: approved

## Goal

A shared online ranking for aoharu games. Everyone sees the same top-5
list per game; a player whose score enters the top 5 is prompted for a
name on the spot. Scores are accepted only through a server-side
function so the database cannot be written to from browser dev tools.

## Decisions (from brainstorming)

- **Top 5 per game.** Currently only 青鳥 (`bird`).
- **Name prompt every time**, nothing remembered or pre-filled.
- **Ranking visible in two places:** the game-over panel and the menu.
- **Server-validated writes** (Approach A): a callable Cloud Function
  with sanity checks. No session tokens, no replay validation — a
  determined cheater can still fake a plausible score; casual
  dev-tools tampering is blocked. Accepted trade-off.

## Architecture

Three pieces:

1. **Firestore** — one document per game: `leaderboards/{gameKey}`
   (today just `leaderboards/bird`) holding the sorted top-5 entries
   array. Security rules: public read, all client writes denied.
2. **Cloud Function** — callable `submitScore` in a new `functions/`
   pnpm-workspace package. The only write path (Admin SDK bypasses
   rules). Updates the doc in a transaction so concurrent submissions
   cannot clobber each other.
3. **Browser** — reads the leaderboard doc directly with the Firebase
   web SDK (one read = whole top 5); calls `submitScore` via
   `httpsCallable`.

Both Firestore and the function live in **asia-northeast1 (Tokyo)**.

## Data model

```
leaderboards/{gameKey}:
  entries: [ { name: string, score: number, at: timestamp } ]  // sorted desc, max 5
```

### Validation (in the function)

- `gameKey` must be a known game (`bird`).
- `score` must be an integer in 1–999.
- `name`: trimmed, control characters stripped, 1–10 characters
  (Japanese/IME text fine).

### Core logic

`applyScore(entries, candidate) → { entries, qualified }` — pure
function: insert, sort descending by score, ties broken by earlier
submission (existing entries win over the newcomer at equal score),
trim to 5. Lives in the functions package, unit-tested without
Firebase.

## UI flow

### Game over (BirdScene)

- The game-over panel gains a top-5 list, fetched when the scene
  starts (and refreshed after a successful submit).
- If the run's score qualifies (beats 5th place, or the list has fewer
  than 5 entries — checked client-side against the fetched list), an
  HTML `<input>` overlay appears over the canvas for name entry. HTML
  rather than canvas text so Japanese IME input works. Submit calls
  the function; the panel then shows the updated list with the new row
  highlighted. A キャンセル option skips submitting.
- The function re-checks qualification server-side; if a concurrent
  submission pushed the score out, it returns `qualified: false` and
  the UI just shows the current list.

### Menu (MenuScene)

- Shows the bird game's top 5 in a compact panel. One game today; when
  a second game arrives this becomes per-game.

### Failures

- Ranking fetch fails → "ランキングを取得できませんでした" in place of
  the list.
- Submit fails → brief error message; the run is otherwise unaffected.
- The existing localStorage personal best (`src/core/highScore.ts`)
  is untouched by any of this and keeps working offline.

## Testing

Red/green TDD on the pure parts:

- `applyScore` (functions package, vitest — package joins the pnpm
  workspace).
- Client-side `qualifies(entries, score)` and name sanitization in
  `src/core/`.

Firebase-touching glue (SDK init, doc read, callable call, DOM
overlay) stays thin and is verified manually against the Firebase
emulator before deploying.

## Rollout

Manual steps (user, Firebase console):

1. Upgrade project `aoharu-34d5b0` to the **Blaze plan** (expected
   cost at this traffic: ~¥0, but a billing account must be attached).
2. Create the **Firestore database**, location asia-northeast1.

In this repo:

- `functions/` package (TypeScript, callable function).
- `firestore.rules` + `firebase.json` updates (rules, functions).
- Client: `src/firebase.ts` (SDK init), `src/core/leaderboard.ts`
  (fetch / qualifies / submit), name-entry overlay, scene wiring.
- GitHub Actions deploy workflow extended to deploy the function and
  rules alongside hosting.
