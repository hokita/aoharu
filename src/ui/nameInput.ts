import { clampFieldValue, sanitizeName } from '../core/leaderboard';

const FONT = '"Zen Maru Gothic", sans-serif';

/**
 * `promptName` is shared by both games — 青鳥's own high-score prompt (which
 * keeps its night sky by design) and 人生ゲーム's lobby (repainted for
 * daylight) — so its palette cannot be hardcoded to either one. `'night'` is
 * the default: it is what every caller got before the day palette existed,
 * and 青鳥 must keep getting it without asking for anything.
 */
export type NamePromptTheme = 'night' | 'day';

interface PromptPalette {
  overlayBg: string;
  panelBg: string;
  panelBorder: string;
  ink: string;
  inputBorder: string;
  inputBg: string;
  primaryBg: string;
  primaryInk: string;
  secondaryInk: string;
  secondaryBorder: string;
}

/** 青鳥's night sky, and every caller's palette before the day theme existed. */
const NIGHT_PALETTE: PromptPalette = {
  overlayBg: 'rgba(11,18,38,0.6)',
  panelBg: '#0b1226',
  panelBorder: '#4da6ff',
  ink: '#e8f4ff',
  inputBorder: '#9fb4d8',
  inputBg: '#131d36',
  primaryBg: '#4da6ff',
  primaryInk: '#06121f',
  secondaryInk: '#e8f4ff',
  secondaryBorder: '#9fb4d8',
};

/**
 * 人生ゲーム's daylight palette. Same tokens as
 * BUTTON_STYLE.primary/BUTTON_LABEL_CSS.primary and the ghost variant in
 * lifeChrome.ts — this is a DOM control, not a Phaser one, so the values are
 * copied by hand rather than imported, but the confirm control reads as the
 * same accent everywhere else in the redesign. `secondaryInk` is darkened
 * from lifeChrome.ts's ghost ink — #4a7bb0 at the time this was tuned, since
 * retuned again to #4573a6 for the same reason (see BUTTON_LABEL_CSS's own
 * comment) — to #3d6690, same hue and saturation, 6.0:1 on white. This
 * modal's text is held to 4.5:1 because it is a form a player reads and
 * types into, not decoration. Do not weaken that: it is what this palette
 * was tuned to.
 */
const DAY_PALETTE: PromptPalette = {
  overlayBg: 'rgba(11,18,38,0.6)',
  panelBg: '#ffffff',
  panelBorder: '#ffb347',
  ink: '#22406b',
  inputBorder: '#b8d9f7',
  inputBg: '#ffffff',
  primaryBg: '#f7c948',
  primaryInk: '#5a4310',
  secondaryInk: '#3d6690',
  secondaryBorder: '#b8d9f7',
};

/**
 * The presses Phaser listens for on `window`, which a modal keeps to itself.
 *
 * Phaser's window-level handlers process an event precisely when its target is
 * *not* the canvas (`onMouseDownWindow`, `onTouchStartWindow`, and their `up`
 * halves), so a press anywhere on this overlay is also fed to the scene
 * underneath as a tap at those coordinates. In the lobby that lands on a seat
 * row behind the panel: the press opens a *second* prompt over the first, the
 * release therefore lands on a different element than the press did, no click
 * is ever produced, and every button in the modal looks dead. Each further
 * press stacks another prompt.
 */
export const PRESS_EVENTS = ['mousedown', 'touchstart'] as const;

/**
 * The releases — swallowed only when this overlay saw the matching press.
 *
 * The press that *opens* a prompt lands on the canvas, because the scene
 * mounts it from inside its own `pointerdown` handler: by the time the mouse
 * comes up, the overlay exists and the release retargets to it. Swallowing
 * that one would leave Phaser holding a pointer that never comes up — the seat
 * row stuck mid-press, and a stale held pointer carried into whatever scene
 * follows. (Touch never had that half of the problem: a touch sequence keeps
 * targeting the element it began on, so the canvas still gets its own
 * `touchend`.)
 */
export const RELEASE_EVENTS = ['mouseup', 'touchend', 'touchcancel'] as const;

/** Minimal shape of what `swallowGameInput` needs — the overlay element. */
interface EventTargetLike {
  addEventListener(type: string, handler: (event: { stopPropagation: () => void }) => void): void;
}

/**
 * Keeps presses inside a modal from reaching the game behind it.
 *
 * `stopPropagation`, not `preventDefault`: the press must still do its normal
 * work on the button or field it landed on — focus, activation, the IME — it
 * just must not carry on up to the window listeners. Phaser's canvas-level
 * listeners never see these events at all, because the overlay covers it.
 */
export function swallowGameInput(overlay: EventTargetLike): void {
  // Whether the press half of the gesture in flight was ours. A release is
  // only ours to swallow if it was — see RELEASE_EVENTS.
  let pressed = false;

  for (const type of PRESS_EVENTS) {
    overlay.addEventListener(type, (event) => {
      pressed = true;
      event.stopPropagation();
    });
  }

  for (const type of RELEASE_EVENTS) {
    overlay.addEventListener(type, (event) => {
      if (pressed) event.stopPropagation();
      pressed = false;
    });
  }
}

export interface NamePromptOptions {
  /** The line above the field. */
  label?: string;
  /** What the field starts with — e.g. the name this player used last time. */
  value?: string;
  /**
   * Closes the modal and resolves null when aborted.
   *
   * The overlay is `position:fixed` over the whole viewport, so a prompt left
   * mounted after the scene that opened it goes away would swallow every tap
   * on the scene that replaced it. Whoever opens a prompt that can be
   * outlived has to be able to take it back.
   */
  signal?: AbortSignal;
  /** Which game's palette to wear. Defaults to `'night'` — see NamePromptTheme. */
  theme?: NamePromptTheme;
}

/**
 * Shows a modal name-entry form over the canvas. Resolves with the sanitized
 * name, or null if the player cancels. IME-friendly: it is a real <input>.
 */
export function promptName(options: NamePromptOptions = {}): Promise<string | null> {
  return new Promise((resolve) => {
    if (options.signal?.aborted) {
      resolve(null);
      return;
    }

    const palette = options.theme === 'day' ? DAY_PALETTE : NIGHT_PALETTE;

    const overlay = document.createElement('div');
    // A modal covers the game, so the game must not also receive what the
    // modal is handed — see swallowGameInput.
    swallowGameInput(overlay);
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:1000;display:flex;align-items:center;' +
      `justify-content:center;background:${palette.overlayBg}`;

    const panel = document.createElement('div');
    panel.style.cssText =
      `background:${palette.panelBg};border:2px solid ${palette.panelBorder};border-radius:8px;` +
      'padding:24px;display:flex;flex-direction:column;gap:16px;' +
      `width:min(320px,85vw);font-family:${FONT};color:${palette.ink};text-align:center`;

    const label = document.createElement('div');
    label.textContent = options.label ?? 'ランキング入り！なまえを入力';
    label.style.cssText = 'font-size:18px';

    const input = document.createElement('input');
    input.type = 'text';
    // No maxLength: it counts UTF-16 units, so it would stop at five emoji
    // even though ten code points are allowed. The input handler below
    // enforces the real limit instead.
    input.style.cssText =
      `font-size:20px;padding:8px;border-radius:4px;border:1px solid ${palette.inputBorder};` +
      `background:${palette.inputBg};color:${palette.ink};text-align:center;font-family:${FONT}`;
    input.value = clampFieldValue(options.value ?? '');

    const makeButton = (text: string, primary: boolean): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.style.cssText =
        'font-size:18px;padding:10px 0;border-radius:4px;cursor:pointer;' +
        `font-family:${FONT};` +
        (primary
          ? `background:${palette.primaryBg};color:${palette.primaryInk};border:none`
          : `background:transparent;color:${palette.secondaryInk};border:1px solid ${palette.secondaryBorder}`);
      return b;
    };

    const ok = makeButton('とうろく', true);
    const cancel = makeButton('キャンセル', false);
    ok.disabled = true;

    const finish = (value: string | null): void => {
      options.signal?.removeEventListener('abort', abort);
      overlay.remove();
      resolve(value);
    };
    const abort = (): void => finish(null);
    options.signal?.addEventListener('abort', abort);

    // Trimming mid-composition would fight the IME (it rewrites the field as
    // you convert), so the limit is applied once the composition commits.
    let composing = false;
    const syncField = (): void => {
      if (!composing) input.value = clampFieldValue(input.value);
      ok.disabled = sanitizeName(input.value) === null;
      ok.style.opacity = ok.disabled ? '0.4' : '1';
    };
    input.addEventListener('compositionstart', () => {
      composing = true;
    });
    input.addEventListener('compositionend', () => {
      composing = false;
      syncField();
    });
    input.addEventListener('input', syncField);
    // Not a hardcoded disabled state any more: the field can arrive prefilled
    // with a remembered name, which is immediately submittable.
    syncField();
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
