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
  // Same daylight intent as ui/nameInput.ts's overlay: white surface, dark
  // ink, the accent border every panel in the game uses. Hardcoded, not
  // imported — this file's whole job is to still work when something else
  // has broken, so it must not depend on a module the crash could implicate.
  panel.style.cssText =
    'background:#ffffff;border:2px solid #ffb347;border-radius:8px;' +
    'padding:24px;display:flex;flex-direction:column;gap:16px;' +
    `width:min(320px,85vw);font-family:${FONT};color:#22406b;text-align:center`;

  const label = document.createElement('div');
  label.textContent = 'ゲームがとまりました';
  label.style.cssText = 'font-size:20px';

  const hint = document.createElement('div');
  hint.textContent = 'よみこみなおしてください';
  // Darkened from the old #9fb4d8 (2.1:1 on white — the old dim token, but
  // this text is read at the worst possible moment, so it is held to the
  // same 4.5:1 floor as ui/nameInput.ts's, not the dimmer bar the rest of
  // the game's secondary text uses).
  hint.style.cssText = 'font-size:16px;color:#5076b8';

  const reload = document.createElement('button');
  reload.type = 'button';
  reload.textContent = 'リロード';
  // Same primary treatment as ui/nameInput.ts's confirm button (copied by
  // value, not imported — see the panel's own comment above).
  reload.style.cssText =
    'font-size:18px;padding:10px 0;border-radius:4px;cursor:pointer;' +
    `font-family:${FONT};background:#f7c948;color:#5a4310;border:none`;
  reload.addEventListener('click', () => window.location.reload());

  panel.append(label, hint, reload);
  overlay.append(panel);
  document.body.append(overlay);
}
