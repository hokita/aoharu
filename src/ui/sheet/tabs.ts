import type Phaser from 'phaser';
import { TYPE } from '../typeScale';
import { bindTap, setHitLive } from './hit';
import { tabRects } from './layout';
import type { Sheet } from './sheet';
import { RADIUS, SURFACES } from './surface';
import { sheetText } from './text';

export interface SheetTabs {
  texts: Phaser.GameObjects.Text[];
  show(labels: readonly string[], selected: number): void;
}

export function addTabs(
  scene: Phaser.Scene,
  sheet: Sheet,
  spec: { y: number; height: number; count: number; onPick: (index: number) => void },
): SheetTabs {
  const { left, right } = sheet.frame;
  const { fill, ink, mute, line, lineAlpha } = SURFACES[sheet.surface];
  const track = scene.add.graphics();
  track.fillStyle(line, lineAlpha);
  track.fillRoundedRect(left, spec.y, right - left, spec.height, RADIUS);
  const pill = scene.add.graphics();
  sheet.container.add([track, pill]);
  const rects = tabRects({ left, right, y: spec.y, height: spec.height }, spec.count);
  const texts = rects.map((rect, index) => {
    const text = sheetText(
      scene,
      rect.x + rect.width / 2,
      rect.y + rect.height / 2,
      '',
      TYPE.caption,
      mute,
    );
    const hit = scene.add
      .rectangle(rect.x, rect.y, rect.width, rect.height, 0x000000, 0)
      .setOrigin(0, 0);
    bindTap(hit, () => spec.onPick(index));
    setHitLive(hit, true);
    sheet.container.add([text.setOrigin(0.5), hit]);
    return text;
  });
  return {
    texts,
    show: (labels, selected) => {
      const rect = rects[selected];
      pill.clear();
      pill.fillStyle(fill, 1);
      pill.fillRoundedRect(rect.x, rect.y, rect.width, rect.height, RADIUS);
      texts.forEach((text, index) => {
        text.setText(labels[index] ?? '').setColor(index === selected ? ink : mute);
      });
    },
  };
}
