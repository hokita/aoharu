import { px, TYPE } from './typeScale';

const FONT = '"Zen Maru Gothic", sans-serif';

let mounted = false;

export function showCrashNotice(): void {
  if (mounted) return;
  mounted = true;

  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:2000;display:flex;align-items:center;' +
    'justify-content:center;background:rgba(6,18,31,0.88)';

  const panel = document.createElement('div');
  panel.style.cssText =
    'background:#ffffff;border:2px solid #ffb347;border-radius:8px;' +
    'padding:24px;display:flex;flex-direction:column;gap:16px;' +
    `width:min(320px,85vw);font-family:${FONT};color:#22406b;text-align:center`;

  const label = document.createElement('div');
  label.textContent = 'ゲームがとまりました';
  label.style.cssText = `font-size:${px(TYPE.label)}`;

  const hint = document.createElement('div');
  hint.textContent = 'よみこみなおしてください';
  hint.style.cssText = `font-size:${px(TYPE.body)};color:#5076b8`;

  const reload = document.createElement('button');
  reload.type = 'button';
  reload.textContent = 'リロード';
  reload.style.cssText =
    `font-size:${px(TYPE.label)};padding:10px 0;border-radius:4px;cursor:pointer;` +
    `font-family:${FONT};background:#f7c948;color:#5a4310;border:none`;
  reload.addEventListener('click', () => window.location.reload());

  panel.append(label, hint, reload);
  overlay.append(panel);
  document.body.append(overlay);
}
