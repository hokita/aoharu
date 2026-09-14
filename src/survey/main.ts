// The survey page's wiring. Every decision it makes lives in
// core/suggestion.ts or survey/draft.ts — this file only moves values
// between the DOM and those, which is why it has no tests of its own.

import { clampFieldValue, MAX_NAME_LENGTH } from '../core/leaderboard';
import type { Tier } from '../core/life/board';
import {
  MAX_TEXT_LENGTH,
  STAGE_CHOICES,
  sanitizeSuggestion,
  TIER_CHOICES,
} from '../core/suggestion';
import { submitSuggestion } from '../firebase';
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
