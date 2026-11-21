import type Phaser from 'phaser';

export const FACE = '16px "Zen Maru Gothic"';
export const BOLD_FACE = `bold ${FACE}`;
const TIMEOUT_MS = 1500;

export function ensureGlyphs(text: string): Promise<void> {
  if (text === '') return Promise.resolve();
  return Promise.race([
    document.fonts.load(FACE, text).then(() => undefined),
    new Promise<void>((resolve) => {
      setTimeout(resolve, TIMEOUT_MS);
    }),
  ]).catch(() => undefined);
}

export function repaintText(target: Phaser.GameObjects.Text, value: string): void {
  if (target.text === value) target.setText('');
  target.setText(value);
}
