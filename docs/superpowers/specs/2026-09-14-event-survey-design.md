# イベントぼしゅう — design

Approved in conversation, 2026-09-14. A survey page where the people who
play the game send in event ideas, so the pools in `src/core/life/board.ts`
grow from what players actually want to see rather than from one author's
imagination.

## Goals

- A form anyone can reach and fill in on a phone: what the event is, when
  in the life it happens, whether it is good news or bad, and optionally
  who sent it.
- Submissions land somewhere the author can read them in the Firebase
  console without tooling.
- Visible to ordinary visitors, not gated behind `?debug=true` — the game
  itself is still `unreleased`, and collecting ideas before it ships is
  the point.

## Non-goals (v1)

- No ingestion path: nothing carries a submission into `board.ts`. Adding
  an event stays a hand edit, deliberately — player-written text that
  other children will read needs a human in the loop.
- No moderation UI, no editing, no voting, no browsing others' ideas.
- No stat effects on the form. The author rebalances numbers anyway, and
  six numeric fields would cost more submissions than they are worth.
- No rate limiting. App Check plus a `noindex` site shared with friends
  bounds the threat to one bored acquaintance; a create-only collection
  means the worst case is junk rows the author deletes in the console.

## The form

One page at `/survey.html`, titled 「イベントをおくる」, in 人生ゲーム's
daylight palette — white panel, `#ffb347` accent, `#22406b` ink, Zen Maru
Gothic — so it reads as part of the game. Plain DOM, no Phaser, and it
scrolls like an ordinary page: a form with a soft keyboard open needs to,
which is exactly what `index.html`'s fixed canvas forbids.

| Control | Field | Rules |
|---|---|---|
| どんなイベント？ | `text` | Required, 1–20 code points. Placeholder shows a real one: 「文化祭で大かっさい」. |
| いつのこと？ | `stage` | Five buttons from `STAGE_NAMES`: 高校1年 / 高校2年 / 高校3年 / 大学 / 社会人. |
| いいこと？ わるいこと？ | `tier` | Four buttons onto `TIERS`: すごくいいこと `great` / いいこと `good` / わるいこと `bad` / すごくわるいこと `terrible`. |
| なまえ（なくてもOK） | `name` | Optional, ≤10 code points, via `clampFieldValue` and `MAX_NAME_LENGTH`. |

20 characters for `text` is sized from the pools themselves: the longest
label in `board.ts` today is 「お祝い会をひらいてもらう」 at 12, so 20 leaves
room for a longer idea while keeping a pasted essay out of a label slot
the board has to draw.

The four tier buttons are worded for a child and carry the `board.ts` key
underneath. Asking for the tier is what makes a submission actionable — it
is the one thing that decides which pool the idea belongs to, and a player
can answer it without knowing anything about the game's internals.

Pressing 「おくる」 swaps the panel for a thank-you state offering
「もう一つおくる」 (resets the form) and 「ゲームにもどる」 (navigates to `/`).

## Where it lands

A new `suggestions` collection, one auto-id document per submission:

```ts
interface Suggestion {
  text: string;   // 1..20
  stage: string;  // one of STAGE_NAMES
  tier: string;   // one of TIERS
  name: string;   // '' when omitted, else 1..10
  createdAt: Timestamp; // serverTimestamp()
}
```

`stage` and `tier` are stored as the strings `board.ts` already uses rather
than as indices. The console is the reading surface, so the document has to
be legible there, and pasting an accepted idea into a pool should need no
decoding. An index would also silently re-point at a different stage the
day `STAGE_NAMES` gains an entry.

`firestore.rules` gains a `match /suggestions/{id}` block allowing **create
only** — no read, no update, no delete from any client:

```
allow create: if request.resource.data.keys().hasOnly([...])
              && request.resource.data.keys().hasAll([...])
              && request.resource.data.text is string
              && request.resource.data.text.size() >= 1
              && request.resource.data.text.size() <= 40
              && request.resource.data.name is string
              && request.resource.data.name.size() <= 20
              && request.resource.data.stage in [<the five names>]
              && request.resource.data.tier in ['great','good','bad','terrible']
              && request.resource.data.createdAt == request.time;
allow read, update, delete: if false;
```

Create-only is what makes a publicly writable collection safe to leave
open: nobody can read another player's idea, edit one, or wipe the
collection. It is also why the console is the only reader — a rule that let
the app list submissions would let anyone list them.

Note that `size()` on a Firestore string counts UTF-16 code units, not code
points or UTF-8 bytes, while `trimToCodePoints` counts code points. A code
point is at most two UTF-16 units (surrogate pair for emoji), so the bounds
here are MAX_TEXT_LENGTH*2 and MAX_NAME_LENGTH*2: the rule is therefore the
outer bound and the client is the real limit; the rule's job is to stop an
essay, not to agree with the client to the character.

## Code layout

| File | Role |
|---|---|
| `survey.html` | Second Vite entry; `build.rollupOptions.input` in `vite.config.ts` gains both pages. |
| `src/core/suggestion.ts` | **Pure.** `STAGE_CHOICES` / `TIER_CHOICES` derived from `board.ts`, `sanitizeSuggestion(raw) → Suggestion \| null`, `MAX_TEXT_LENGTH`. |
| `src/survey/main.ts` | DOM wiring: builds the controls, tracks selection, submit and thank-you states, error state. |
| `src/survey/draft.ts` | **Pure.** `Draft`, `draftError(draft) → string \| null` — what the player should be told, kept apart from `sanitizeSuggestion`'s "is this a legal document". |
| `src/firebase.ts` | `submitSuggestion(s)` — `addDoc` + `serverTimestamp()`, thin glue like everything else in the file. |
| `firestore.rules` | The create-only block. |
| `src/__tests__/suggestion.test.ts` | The TDD target. |
| `src/__tests__/surveyDraft.test.ts` | Tests `draft.ts`'s wording, without a DOM. |

This is the split the repo already keeps between `core/leaderboard.ts`
(pure, tested) and `firebase.ts` (untested glue). Deriving the choices from
`STAGE_NAMES` and `TIERS` rather than writing them out means a sixth stage
cannot be added to `board.ts` and then quietly go unasked-about — the same
reason `LIFE_GLYPHS` derives from the pools.

## Getting there

A footer button 「イベントをおくる」 on `MenuScene`, in the existing
`CARD_BOTTOM_MARGIN` space below the game cards, visible to every visitor
and **not** filtered by `isDebug`. It sets `window.location.href` to
`/survey.html`; the thank-you screen navigates back to `/`.

That 人生ゲーム is still `unreleased: true` is not a contradiction. The
survey exists to fill the game's pools before it ships, so it has to be
reachable by people who cannot yet see the game.

## Testing

TDD on `src/core/suggestion.ts`, run under vitest's node environment with
hand-written fakes, matching `nameInput.test.ts`'s style:

- Empty and whitespace-only `text` is rejected.
- Over-length `text` is rejected by `sanitizeSuggestion` (surrogate pairs
  counted as one code point, as `trimToCodePoints` already holds); the field
  itself clamps to 20 code points as the player types, so the rejection path
  is normally unreachable from the form.
- A `stage` or `tier` outside the lists is rejected — garbage from a
  hand-edited DOM must not reach Firestore.
- An absent `name` normalises to `''`; an over-length one clamps to 10.
- Invariant: `STAGE_CHOICES` equals `STAGE_NAMES`, and `TIER_CHOICES`
  covers `TIERS` exactly.

## Failure

A rejected write keeps everything the player typed and shows
「おくれませんでした。もういちどためしてね」 under the button. The submission is
not retried automatically. This is the same degrade-don't-crash posture as
`MenuScene`'s leaderboard fetch: the page is worth nothing if a flaky
network eats the sentence someone just wrote.
