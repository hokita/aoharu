import { clampFieldValue, sanitizeName } from '@aoharu/life-core';
import { px, TYPE } from './typeScale';

const FONT = '"Zen Maru Gothic", sans-serif';

type NamePromptTheme = 'night' | 'day';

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

export const PRESS_EVENTS = ['mousedown', 'touchstart'] as const;

export const RELEASE_EVENTS = ['mouseup', 'touchend', 'touchcancel'] as const;

interface SwallowedEvent {
  stopPropagation: () => void;
  preventDefault: () => void;
  repeat?: boolean;
  code?: string;
  target?: unknown;
}

interface EventTargetLike {
  addEventListener(type: string, handler: (event: SwallowedEvent) => void): void;
}

interface KeyGuard {
  press(event: SwallowedEvent): void;
  release(event: SwallowedEvent): void;
}

function keyGuard(): KeyGuard {
  const down = new Set<string | undefined>();
  return {
    press(event) {
      const heldSinceBefore = event.repeat === true && !down.has(event.code);
      if (heldSinceBefore) event.preventDefault();
      else down.add(event.code);
      event.stopPropagation();
    },
    release(event) {
      if (down.delete(event.code)) event.stopPropagation();
    },
  };
}

export function swallowGameInput(overlay: EventTargetLike): KeyGuard {
  let pressed = false;
  const keys = keyGuard();
  overlay.addEventListener('keydown', keys.press);
  overlay.addEventListener('keyup', keys.release);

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
  return keys;
}

interface KeySource {
  addEventListener(type: string, handler: (event: SwallowedEvent) => void, capture: boolean): void;
  removeEventListener(
    type: string,
    handler: (event: SwallowedEvent) => void,
    capture: boolean,
  ): void;
}

export function blockKeysOutside(
  overlay: { contains(node: unknown): boolean },
  source: KeySource,
  keys: KeyGuard,
): () => void {
  const outside = (handle: (event: SwallowedEvent) => void) => (event: SwallowedEvent) => {
    if (!overlay.contains(event.target)) handle(event);
  };
  const press = outside(keys.press);
  const release = outside(keys.release);
  source.addEventListener('keydown', press, true);
  source.addEventListener('keyup', release, true);
  return () => {
    source.removeEventListener('keydown', press, true);
    source.removeEventListener('keyup', release, true);
  };
}

type PromptPlacement = 'center' | 'top';

export interface PromptLook {
  theme?: NamePromptTheme;
  placement?: PromptPlacement;
}

export interface NamePromptOptions extends PromptLook {
  label?: string;
  value?: string;
  signal?: AbortSignal;
}

const SHORT_SCREEN = 640;
const CENTRED = 'align-items:center';
const AT_TOP = 'align-items:flex-start;padding-top:calc(env(safe-area-inset-top, 0px)';
const ROOMY = { overlay: `${AT_TOP} + 24px)`, panel: 'padding:24px;gap:16px' } as const;
const TIGHT = { overlay: `${AT_TOP} + 8px)`, panel: 'padding:12px;gap:8px' } as const;

interface PromptLayout {
  overlay: string;
  panel: string;
}

export function promptLayoutCss(
  placement: PromptPlacement | undefined,
  viewportHeight: number,
): PromptLayout {
  if (placement !== 'top') return { overlay: CENTRED, panel: ROOMY.panel };
  return viewportHeight < SHORT_SCREEN ? TIGHT : ROOMY;
}

export function promptName(options: NamePromptOptions = {}): Promise<string | null> {
  return new Promise((resolve) => {
    if (options.signal?.aborted) {
      resolve(null);
      return;
    }

    const palette = options.theme === 'day' ? DAY_PALETTE : NIGHT_PALETTE;

    const layout = promptLayoutCss(options.placement, window.innerHeight);

    const overlay = document.createElement('div');
    const unblockKeys = blockKeysOutside(
      { contains: (node) => node instanceof Node && overlay.contains(node) },
      window,
      swallowGameInput(overlay),
    );
    overlay.style.cssText =
      `position:fixed;inset:0;z-index:1000;display:flex;${layout.overlay};` +
      `justify-content:center;background:${palette.overlayBg}`;

    const panel = document.createElement('div');
    panel.style.cssText =
      `background:${palette.panelBg};border:2px solid ${palette.panelBorder};border-radius:8px;` +
      `${layout.panel};display:flex;flex-direction:column;` +
      `width:min(320px,85vw);font-family:${FONT};color:${palette.ink};text-align:center`;

    const label = document.createElement('div');
    label.textContent = options.label ?? 'ランキング入り！なまえを入力';
    label.style.cssText = `font-size:${px(TYPE.label)}`;

    const input = document.createElement('input');
    input.type = 'text';
    input.style.cssText =
      `font-size:${px(TYPE.label)};padding:8px;border-radius:4px;border:1px solid ${palette.inputBorder};` +
      `background:${palette.inputBg};color:${palette.ink};text-align:center;font-family:${FONT}`;
    input.value = clampFieldValue(options.value ?? '');

    const makeButton = (text: string, primary: boolean): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.style.cssText =
        `font-size:${px(TYPE.label)};padding:10px 0;border-radius:4px;cursor:pointer;` +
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
      unblockKeys();
      overlay.remove();
      resolve(value);
    };
    const abort = (): void => finish(null);
    options.signal?.addEventListener('abort', abort);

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
    syncField();
    ok.addEventListener('click', () => {
      const name = sanitizeName(input.value);
      if (name !== null) finish(name);
    });
    cancel.addEventListener('click', () => finish(null));
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.isComposing) ok.click();
    });

    panel.append(label, input, ok, cancel);
    overlay.append(panel);
    document.body.append(overlay);
    input.focus();
  });
}
