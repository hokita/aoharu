// The survey page's wiring. Every decision it makes lives in
// core/suggestion.ts or survey/draft.ts — this file only moves values
// between the DOM and those, which is why it has no tests of its own.

import { clampFieldValue } from '../core/leaderboard';
import type { Tier } from '../core/life/board';
import {
  MAX_TEXT_LENGTH,
  type PendingSubmission,
  parsePending,
  STAGE_CHOICES,
  sameSuggestion,
  sanitizeSuggestion,
  TIER_CHOICES,
} from '../core/suggestion';
import { newSuggestionId, submitSuggestion } from '../firebase';
import { type Draft, draftError, EMPTY_DRAFT } from './draft';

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
const back = byId('back');
const textInput = byId<HTMLInputElement>('text');
const nameInput = byId<HTMLInputElement>('name');
const textHint = byId('text-hint');
const stages = byId('stages');
const tiers = byId('tiers');
const send = byId<HTMLButtonElement>('send');
const message = byId('message');

let draft: Draft = { ...EMPTY_DRAFT };

/** Where `pending` is mirrored in sessionStorage — see `readPending`/`writePending`. */
const PENDING_KEY = 'aoharu:survey:pending';

/**
 * Reads `pending` back from sessionStorage, or null if there is none — or if
 * storage is unreadable (Safari private mode) or holds something that is not
 * a `PendingSubmission` (`parsePending` is total over that).
 *
 * Guarded the way `clientId.ts` guards `localStorage`: a throwing storage
 * must degrade to today's in-memory-only behaviour, never break the page.
 */
function readPending(): PendingSubmission | null {
  try {
    return parsePending(sessionStorage.getItem(PENDING_KEY));
  } catch {
    return null;
  }
}

/**
 * Mirrors `pending` into sessionStorage, or clears it for null.
 *
 * Guarded like `readPending`: a throw here (Safari private mode, a full
 * quota) leaves `pending` itself as the only copy, same as before this
 * existed.
 */
function writePending(value: PendingSubmission | null): void {
  try {
    if (value === null) {
      sessionStorage.removeItem(PENDING_KEY);
    } else {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(value));
    }
  } catch {
    // Storage unwritable: pending stays in-memory only, same as before a
    // reload could ever recover it.
  }
}

/**
 * The document id minted for the last attempt, paired with the exact
 * suggestion it was minted for — or null between submissions.
 *
 * The form is frozen for the entire duration of a write (see
 * `setFormEnabled`), so `pending` is only ever read after that write has
 * settled — there is no longer a window where a second write could go out
 * for an attempt still in flight. What it is for now is narrower: a retry
 * after a *definitive rejection*, including one shaped like a reload — a
 * player who reloads mid-write loses the in-memory copy, but `setFormEnabled`
 * at boot re-enables the very form a write is still (or was) outstanding
 * for, so the reload is a retry path like any other. That is why this is
 * mirrored into sessionStorage via `writePending` and restored at boot via
 * `readPending`: without it, reselecting the same stage/tier and pressing
 * 送る again after such a reload would call `newSuggestionId()` and create a
 * duplicate document for a write that had already landed. sessionStorage is
 * the right lifetime for it — it survives a reload and dies with the tab,
 * same as an in-flight submission's relevance does. The form unfreezes once
 * `submit()`'s catch block runs, so the player can edit before pressing 送る
 * again — the id is reused only if `sameSuggestion` says the retry is
 * unedited, and minted fresh otherwise, so a retry after an edit (or a
 * reload followed by different content) never sends the new text as an
 * update to a document bound to the old one. Cleared on success and on
 * `reset()` so the next idea gets its own document.
 */
let pending: PendingSubmission | null = readPending();

/**
 * How long a write may sit unacknowledged before the message says so.
 *
 * This does not time the write out. The original design raced
 * `submitSuggestion` against a timeout and rejected on whichever lost, which
 * is what let a merely slow write and a genuine failure look identical to
 * the caller — the retry it invited reused the id, but a create-only rule
 * then saw that retry as an update and rejected it outright, even though
 * the first write had already landed. The write is now always awaited to
 * completion, however long that takes; this timer only swaps the message so
 * the player is not staring at 「おくっているよ…」 believing nothing is
 * happening half a minute in. It does not reject, re-enable the form, or
 * start a second write.
 */
const SLOW_SUBMIT_MS = 30_000;

/** The id of the message-swap timer started by `submit()`, or null between writes. */
let slowTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Enables or disables every control the player could use to change the
 * draft or fire another submission while one is in flight.
 *
 * With the whole form frozen, the draft on screen cannot drift from the
 * snapshot that was actually sent — there is no way for the player to
 * change the text, name, stage, or tier and then have a slow write resolve
 * successfully against the *old* values while the thank-you panel implies
 * the values currently visible were the ones saved.
 */
function setFormEnabled(enabled: boolean): void {
  textInput.disabled = !enabled;
  nameInput.disabled = !enabled;
  send.disabled = !enabled;
  for (const button of stages.querySelectorAll<HTMLButtonElement>('button')) {
    button.disabled = !enabled;
  }
  for (const button of tiers.querySelectorAll<HTMLButtonElement>('button')) {
    button.disabled = !enabled;
  }
}

// No maxLength on either field: a browser that enforces it against the
// in-progress composition buffer, not just the committed result, can truncate
// a legal value before compositionend ever fires — composing 20 kana as an
// unconverted romaji reading is ~40 characters, which is already at (or past)
// a naive cap despite committing to exactly 20. The composition guard above
// cannot recover text the browser already rejected. `clampFieldValue` in the
// `input` handlers below is the real limit; it runs after composition commits
// and counts code points properly. Mirrors ui/nameInput.ts's `input`.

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
  pending = null;
  writePending(null);
  if (slowTimer !== null) {
    clearTimeout(slowTimer);
    slowTimer = null;
  }
  setFormEnabled(true);
  textInput.value = '';
  nameInput.value = '';
  repaint(stages, null);
  repaint(tiers, null);
  say('');
  showRemaining();
  thanks.hidden = true;
  form.hidden = false;
  back.hidden = false;
}

async function submit(): Promise<void> {
  // Refuse to start a write with no network, rather than start one that
  // cannot finish. Firestore buffers a mutation locally instead of
  // rejecting when there is no connectivity, so `setDoc`'s promise never
  // settles at all offline — nothing to await, nothing to cancel, and
  // nothing to accidentally duplicate on retry. This is what actually kills
  // the original hang: it was never a timeout problem, it was a "we started
  // a write that cannot complete" problem. Known limitation:
  // navigator.onLine reports link-layer connectivity, not that the write
  // will succeed — a captive portal or a dead uplink still reads as online,
  // so that case falls through to the slow-write handling below.
  if (!navigator.onLine) {
    say('インターネットにつながっていないみたい。つながってから、もういちどおしてね');
    return;
  }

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

  setFormEnabled(false);
  say('おくっているよ…');
  // Reused only when this is the same payload the pending id was minted for
  // (a retry after a definitive rejection); minted fresh for anything else,
  // including a first-ever submission. With the form frozen for the whole
  // duration of a write, a retry can only happen after that write has
  // already settled one way or the other, so this can never fire while an
  // attempt for the same id is still in flight.
  const id =
    pending !== null && sameSuggestion(pending.suggestion, suggestion)
      ? pending.id
      : newSuggestionId();
  pending = { id, suggestion };
  writePending(pending);

  // Swaps the message if the write is still unacknowledged after a while;
  // never rejects, never re-enables the form, never starts another write.
  // See the comment on SLOW_SUBMIT_MS.
  slowTimer = setTimeout(() => {
    say('まだ かくにんできていないよ…');
  }, SLOW_SUBMIT_MS);

  try {
    await submitSuggestion(id, suggestion);
    if (slowTimer !== null) {
      clearTimeout(slowTimer);
      slowTimer = null;
    }
    pending = null;
    writePending(null);
    // The thank-you panel has its own 「ゲームにもどる」 button; leaving the
    // footer anchor visible underneath would put two identical affordances
    // on screen at once. The form stays frozen underneath — reset() is what
    // unfreezes it, when the player asks to send another idea.
    form.hidden = true;
    thanks.hidden = false;
    back.hidden = true;
  } catch (error) {
    if (slowTimer !== null) {
      clearTimeout(slowTimer);
      slowTimer = null;
    }
    // Everything the player typed stays on screen: a flaky network must not
    // eat the sentence they just wrote. This is a definitive rejection —
    // not a merely slow write, since the write is always awaited to
    // completion above — so a genuine retry is safe to invite.
    console.warn('submitSuggestion failed', error);
    say('おくれませんでした。もういちどためしてね');
    setFormEnabled(true);
  }
}

// Trimming mid-composition would fight the IME (it rewrites the field as you
// convert, which the browser reports as `input`), so the clamp and the draft
// update are skipped until composition commits. Without this, composing a
// 15-kana phrase puts ~30 characters of romaji reading in the field, the
// 20-code-point clamp fires mid-composition, and the reading is eaten before
// conversion ever happens. Mirrors ui/nameInput.ts's `syncField`.
let textComposing = false;
let nameComposing = false;

function syncText(): void {
  if (!textComposing) {
    const clamped = clampFieldValue(textInput.value, MAX_TEXT_LENGTH);
    if (clamped !== textInput.value) textInput.value = clamped;
    draft = { ...draft, text: textInput.value };
  }
  showRemaining();
  say('');
}

function syncName(): void {
  if (!nameComposing) {
    const clamped = clampFieldValue(nameInput.value);
    if (clamped !== nameInput.value) nameInput.value = clamped;
    draft = { ...draft, name: nameInput.value };
  }
}

textInput.addEventListener('compositionstart', () => {
  textComposing = true;
});
textInput.addEventListener('compositionend', () => {
  textComposing = false;
  syncText();
});
textInput.addEventListener('input', syncText);

nameInput.addEventListener('compositionstart', () => {
  nameComposing = true;
});
nameInput.addEventListener('compositionend', () => {
  nameComposing = false;
  syncName();
});
nameInput.addEventListener('input', syncName);

send.addEventListener('click', () => {
  void submit();
});

byId('again').addEventListener('click', reset);
byId('home').addEventListener('click', () => {
  window.location.href = '/';
});

buildChoices();
// The same restore that brings values back also brings back the `disabled`
// this page wrote during a send: Firefox keeps a control's dynamic disabled
// state across a reload, so a player who reloads mid-write — or reloads the
// thank-you screen, whose form underneath is disabled — would land on a page
// with no write in flight and a dead 「おくる」. Nothing else re-enables at
// boot, so it has to happen here, before the values are read back.
setFormEnabled(true);
// Not a hardcoded empty draft any more: a browser can restore form values
// (Firefox on reload, bfcache, autofill) without firing `input`, which would
// otherwise leave draft.text === '' while the field reads full — and then
// 「おくる」 answers 「イベントをかいてね」 about visibly-filled text.
syncText();
syncName();
showRemaining();
