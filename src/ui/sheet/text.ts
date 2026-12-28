import type Phaser from 'phaser';
import { ensureGlyphs, repaintText } from '../fontReady';
import { MENU_FONT } from '../menuStyle';
import { px, type TypeStep } from '../typeScale';

export function sheetText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: TypeStep,
  color: string,
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, { fontFamily: MENU_FONT, fontSize: px(size), color });
}

export function repaintWhenLoaded(
  texts: Phaser.GameObjects.Text[],
  isCurrent: () => boolean,
): void {
  void ensureGlyphs(texts.map((text) => text.text).join('')).then(() => {
    if (!isCurrent()) return;
    for (const text of texts) if (text.active) repaintText(text, text.text);
  });
}
