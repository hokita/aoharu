// The survey page's wiring. Every decision it makes lives in
// core/suggestion.ts or survey/draft.ts — this file only moves values
// between the DOM and those, which is why it has no tests of its own.

import { clampFieldValue, MAX_NAME_LENGTH } from '../core/leaderboard';
import type { Tier } from '../core/life/board';
import {
  MAX_TEXT_LENGTH,
  STAGE_CHOICES,
  type Suggestion,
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

/**
 * The document id minted for the last attempt, paired with the exact
 * suggestion it was minted for — or null between submissions.
 *
 * The id is kept across a retry after a timeout, but only for a retry of the
 * *same* payload: `sameSuggestion` decides that, not just "was there a
 * pending attempt". The form stays editable while a timeout is showing, so a
 * retry after editing the idea must mint a fresh id rather than reuse one
 * bound to text the player no longer wants sent — see sameSuggestion in
 * core/suggestion.ts. Cleared on success and on `reset()` so the next idea
 * gets its own document.
 *
 * The trade: if the original slow write also lands, editing after a timeout
 * leaves two rows in the console — the old text and the new. That is
 * accepted. The player really did submit the first text once; the author
 * moderates the console anyway; and the alternatives are worse — silently
 * resending the stale snapshot, or telling the player their edit was saved
 * when the old text is what actually landed. An unedited retry still reuses
 * the id, so the duplicate Codex's first finding named stays impossible.
 */
let pending: { id: string; suggestion: Suggestion } | null = null;

/**
 * How long to wait for `submitSuggestion` before giving up on it.
 *
 * `addDoc`'s promise resolves on server acknowledgement. With no
 * connectivity the Firestore SDK buffers the mutation locally instead of
 * rejecting, so the promise never settles at all — `send` would stay
 * disabled and 「おくっているよ…」 would sit on screen forever, with the
 * catch block below never reached. A write unacknowledged after ten seconds
 * is one the player should be told about, not one that is necessarily lost
 * — Firestore may still deliver it once connectivity returns.
 */
const SUBMIT_TIMEOUT_MS = 10_000;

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
  pending = null;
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
  // Reused only when this is the same payload the pending id was minted for
  // (a retry of the exact same attempt); minted fresh for anything else,
  // including a first-ever submission and a retry after an edit.
  const id =
    pending !== null && sameSuggestion(pending.suggestion, suggestion)
      ? pending.id
      : newSuggestionId();
  pending = { id, suggestion };
  try {
    await Promise.race([
      submitSuggestion(id, suggestion),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('timeout')), SUBMIT_TIMEOUT_MS);
      }),
    ]);
    pending = null;
    // The thank-you panel has its own 「ゲームにもどる」 button; leaving the
    // footer anchor visible underneath would put two identical affordances
    // on screen at once.
    form.hidden = true;
    thanks.hidden = false;
    back.hidden = true;
  } catch (error) {
    // Everything the player typed stays on screen: a flaky network must not
    // eat the sentence they just wrote.
    console.warn('submitSuggestion failed', error);
    say('おくれませんでした。もういちどためしてね');
  } finally {
    send.disabled = false;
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
// Not a hardcoded empty draft any more: a browser can restore form values
// (Firefox on reload, bfcache, autofill) without firing `input`, which would
// otherwise leave draft.text === '' while the field reads full — and then
// 「おくる」 answers 「イベントをかいてね」 about visibly-filled text.
syncText();
syncName();
showRemaining();
