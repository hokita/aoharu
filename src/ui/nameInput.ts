import { clampFieldValue, sanitizeName } from '../core/leaderboard';

const FONT = '"DotGothic16", sans-serif';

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
    label.textContent = options.label ?? 'ランキング入り！なまえを入力';
    label.style.cssText = 'font-size:18px';

    const input = document.createElement('input');
    input.type = 'text';
    // No maxLength: it counts UTF-16 units, so it would stop at five emoji
    // even though ten code points are allowed. The input handler below
    // enforces the real limit instead.
    input.style.cssText =
      'font-size:20px;padding:8px;border-radius:4px;border:1px solid #9fb4d8;' +
      `background:#131d36;color:#e8f4ff;text-align:center;font-family:${FONT}`;
    input.value = clampFieldValue(options.value ?? '');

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
