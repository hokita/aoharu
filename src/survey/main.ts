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

const PENDING_KEY = 'aoharu:survey:pending';

function readPending(): PendingSubmission | null {
  try {
    return parsePending(sessionStorage.getItem(PENDING_KEY));
  } catch {
    return null;
  }
}

function writePending(value: PendingSubmission | null): void {
  try {
    if (value === null) {
      sessionStorage.removeItem(PENDING_KEY);
    } else {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(value));
    }
  } catch {}
}

let pending: PendingSubmission | null = readPending();

const SLOW_SUBMIT_MS = 30_000;

let slowTimer: ReturnType<typeof setTimeout> | null = null;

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

function say(text: string): void {
  message.textContent = text;
}

function showRemaining(): void {
  const used = [...draft.text].length;
  textHint.textContent = `あと${Math.max(0, MAX_TEXT_LENGTH - used)}文字`;
}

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
  const id =
    pending !== null && sameSuggestion(pending.suggestion, suggestion)
      ? pending.id
      : newSuggestionId();
  pending = { id, suggestion };
  writePending(pending);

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
    form.hidden = true;
    thanks.hidden = false;
    back.hidden = true;
  } catch (error) {
    if (slowTimer !== null) {
      clearTimeout(slowTimer);
      slowTimer = null;
    }
    console.warn('submitSuggestion failed', error);
    say('おくれませんでした。もういちどためしてね');
    setFormEnabled(true);
  }
}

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
setFormEnabled(true);
syncText();
syncName();
showRemaining();
