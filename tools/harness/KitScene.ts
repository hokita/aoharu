import Phaser from 'phaser';
import { HEIGHT, WIDTH } from '../../src/gameConfig';
import { addBackdropBlur } from '../../src/ui/sheet/blur';
import {
  addBackLink,
  addButton,
  addHeading,
  addRow,
  BUTTON_HEIGHT,
} from '../../src/ui/sheet/controls';
import { buildPlate } from '../../src/ui/sheet/plate';
import type { Rect } from '../../src/ui/sheet/shapes';
import { buildSheet } from '../../src/ui/sheet/sheet';
import { SURFACES, type SurfaceName } from '../../src/ui/sheet/surface';
import { repaintWhenLoaded, sheetText } from '../../src/ui/sheet/text';
import { TYPE } from '../../src/ui/typeScale';

const ART_KEY = 'menu-bg';
const PLATES: Rect[] = [
  { x: 20, y: 40, width: WIDTH - 40, height: 80 },
  { x: 20, y: 132, width: WIDTH - 40, height: 80 },
];
const SHEET_TOP = 300;
const ROW_HEIGHT = 56;

export class KitScene extends Phaser.Scene {
  constructor() {
    super('Kit');
  }

  preload(): void {
    this.load.image(ART_KEY, 'menu-bg.webp');
  }

  create(): void {
    this.add.image(0, 0, ART_KEY).setOrigin(0, 0).setDisplaySize(WIDTH, HEIGHT);
    const surface: SurfaceName =
      new URLSearchParams(location.search).get('s') === 'kit-paper' ? 'paper' : 'glass';
    addBackdropBlur(this, {
      artKey: ART_KEY,
      shapes: [...PLATES, { x: 0, y: SHEET_TOP, width: WIDTH, height: HEIGHT - SHEET_TOP }],
      webgl: this.renderer.type === Phaser.WEBGL && surface === 'glass',
    });
    const labels = PLATES.map((rect, index) => this.plate(rect, `プレート ${index + 1}`));
    this.sheet(surface);
    repaintWhenLoaded(labels, () => this.sys.isActive());
  }

  private plate(rect: Rect, label: string): Phaser.GameObjects.Text {
    const plate = buildPlate(this, rect, 'glass', () => undefined);
    const text = sheetText(this, 20, rect.height / 2, label, TYPE.label, SURFACES.glass.ink);
    plate.container.add(text.setOrigin(0, 0.5));
    return text;
  }

  private sheet(surface: SurfaceName): void {
    const sheet = buildSheet(this, SHEET_TOP, surface);
    addBackLink(this, sheet, SHEET_TOP + 12, 'メニュー', () => undefined);
    addHeading(this, sheet, SHEET_TOP + 64, 'シートの みほん');
    const rowsTop = SHEET_TOP + 120;
    ['ひとつめ', 'ふたつめ', 'みっつめ'].forEach((label, index) => {
      addRow(this, sheet, {
        y: rowsTop + index * ROW_HEIGHT,
        height: ROW_HEIGHT,
        label,
        value: `${index + 1}`,
        divider: index < 2,
        onTap: index === 0 ? () => undefined : undefined,
      });
    });
    const footTop = HEIGHT - 24 - BUTTON_HEIGHT * 3 - 16;
    addButton(this, sheet, {
      y: footTop,
      label: 'メインの ボタン',
      kind: 'primary',
      onTap: () => undefined,
    });
    addButton(this, sheet, {
      y: footTop + BUTTON_HEIGHT + 8,
      label: 'サブの ボタン',
      kind: 'secondary',
      onTap: () => undefined,
    });
    addButton(this, sheet, {
      y: footTop + (BUTTON_HEIGHT + 8) * 2,
      label: 'テキストの ボタン',
      kind: 'text',
      onTap: () => undefined,
    });
  }
}
