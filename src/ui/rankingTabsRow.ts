import type Phaser from 'phaser';
import type { RankingHeader } from '../core/rankingTabs';
import { bindTap, setHitLive } from './sheet/hit';
import type { Sheet } from './sheet/sheet';
import { PRIMARY, SURFACES } from './sheet/surface';
import { sheetText } from './sheet/text';
import { TYPE } from './typeScale';

const TAB_GAP = 28;
const TAP_HEIGHT = 44;
const BAR_HEIGHT = 3;
const BAR_GAP = 4;

export function addRankingTabs(
  scene: Phaser.Scene,
  sheet: Sheet,
  y: number,
  header: RankingHeader,
  onSelect: (gameKey: string) => void,
): Phaser.GameObjects.Text[] {
  const { ink, mute } = SURFACES[sheet.surface];
  const texts: Phaser.GameObjects.Text[] = [];
  let x = sheet.frame.left;
  for (const tab of header.tabs) {
    const label = sheetText(scene, x, y, tab.title, TYPE.title, tab.selected ? ink : mute);
    const hit = scene.add
      .rectangle(
        x - TAB_GAP / 2,
        y + label.height / 2 - TAP_HEIGHT / 2,
        label.width + TAB_GAP,
        TAP_HEIGHT,
        0x000000,
        0,
      )
      .setOrigin(0, 0);
    bindTap(hit, () => onSelect(tab.gameKey));
    setHitLive(hit, !tab.selected);
    sheet.container.add([hit, label]);
    if (tab.selected) {
      sheet.container.add(
        scene.add
          .rectangle(x, y + label.height + BAR_GAP, label.width, BAR_HEIGHT, PRIMARY.fill)
          .setOrigin(0, 0),
      );
    }
    texts.push(label);
    x += label.width + TAB_GAP;
  }
  if (header.caption !== null && texts.length > 0) {
    const caption = sheetText(
      scene,
      sheet.frame.right,
      y + texts[0].height,
      header.caption,
      TYPE.label,
      mute,
    ).setOrigin(1, 1);
    sheet.container.add(caption);
    texts.push(caption);
  }
  return texts;
}
