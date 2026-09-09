// The one thing left to say when the game loop has stopped.
//
// DOM, not Phaser, and that is the whole point: by the time this is called the
// loop is dead, so nothing drawn into the canvas would ever be painted. Built
// like ui/nameInput.ts's overlay for the same reason — inline styles, no
// stylesheet, so it cannot depend on anything that may not have loaded.

const FONT = '"Zen Maru Gothic", sans-serif';

let mounted = false;

/**
 * Covers the frozen canvas with a message and a reload button.
 *
 * Idempotent: `createLoopWatchdog` already reports once, and this is the
 * second half of that guarantee — a stray second call must not stack a
 * darker overlay on the first.
 */
export function showCrashNotice(): void {
  if (mounted) return;
  mounted = true;

  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:2000;display:flex;align-items:center;' +
    'justify-content:center;background:rgba(6,18,31,0.88)';

  const panel = document.createElement('div');
  panel.style.cssText =
    'background:#0b1226;border:2px solid #ffb347;border-radius:8px;' +
    'padding:24px;display:flex;flex-direction:column;gap:16px;' +
    `width:min(320px,85vw);font-family:${FONT};color:#e8f4ff;text-align:center`;

  const label = document.createElement('div');
  label.textContent = 'ゲームがとまりました';
  label.style.cssText = 'font-size:20px';

  const hint = document.createElement('div');
  hint.textContent = 'よみこみなおしてください';
  hint.style.cssText = 'font-size:16px;color:#9fb4d8';

  const reload = document.createElement('button');
  reload.type = 'button';
  reload.textContent = 'リロード';
  reload.style.cssText =
    'font-size:18px;padding:10px 0;border-radius:4px;cursor:pointer;' +
    `font-family:${FONT};background:#ffb347;color:#06121f;border:none`;
  reload.addEventListener('click', () => window.location.reload());

  panel.append(label, hint, reload);
  overlay.append(panel);
  document.body.append(overlay);
}
