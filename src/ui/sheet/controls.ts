import type Phaser from 'phaser';
import { TYPE } from '../typeScale';
import { bindTap, setHitLive } from './hit';
import { type ButtonKind, buttonLook } from './layout';
import { CHEVRON_SIZE, drawChevron, drawDivider } from './shapes';
import type { Sheet } from './sheet';
import { RADIUS, SURFACES } from './surface';
import { sheetText } from './text';

export const BUTTON_HEIGHT = 52;
const BACK_LINK_HEIGHT = 44;
const CHEVRON_GAP = 6;
const OUTLINE_WIDTH = 1;

interface Live {
  setLive(live: boolean): void;
}

function tapArea(
  scene: Phaser.Scene,
  sheet: Sheet,
  y: number,
  height: number,
  onTap: () => void,
): Live {
  const { left, right } = sheet.frame;
  const hit = scene.add.rectangle(left, y, right - left, height, 0x000000, 0).setOrigin(0, 0);
  bindTap(hit, onTap);
  setHitLive(hit, true);
  sheet.container.add(hit);
  return { setLive: (live) => setHitLive(hit, live) };
}

export function addBackLink(
  scene: Phaser.Scene,
  sheet: Sheet,
  y: number,
  label: string,
  onTap: () => void,
): SheetButton {
  const { mute } = SURFACES[sheet.surface];
  const middle = y + BACK_LINK_HEIGHT / 2;
  const chevron = scene.add.graphics();
  drawChevron(chevron, { x: sheet.frame.left + CHEVRON_SIZE / 4, y: middle }, 'left', mute);
  const text = sheetText(
    scene,
    sheet.frame.left + CHEVRON_SIZE / 2 + CHEVRON_GAP,
    middle,
    label,
    TYPE.body,
    mute,
  );
  text.setOrigin(0, 0.5);
  sheet.container.add([chevron, text]);
  return { label: text, ...tapArea(scene, sheet, y, BACK_LINK_HEIGHT, onTap) };
}

export function addHeading(
  scene: Phaser.Scene,
  sheet: Sheet,
  y: number,
  label: string,
): Phaser.GameObjects.Text {
  const text = sheetText(
    scene,
    sheet.frame.left,
    y,
    label,
    TYPE.title,
    SURFACES[sheet.surface].ink,
  );
  sheet.container.add(text);
  return text;
}

export interface RowSpec {
  y: number;
  height: number;
  label: string;
  detail?: string;
  value?: string;
  divider: boolean;
  onTap?: () => void;
}

export function addRow(scene: Phaser.Scene, sheet: Sheet, row: RowSpec): Phaser.GameObjects.Text[] {
  const { ink, mute } = SURFACES[sheet.surface];
  const { left, right } = sheet.frame;
  const middle = row.y + row.height / 2;
  const valueRight = row.onTap ? right - CHEVRON_SIZE - 8 : right;
  const label = sheetText(
    scene,
    left,
    row.detail ? middle - 10 : middle,
    row.label,
    TYPE.body,
    ink,
  );
  label.setOrigin(0, 0.5);
  const texts = [label];
  if (row.detail) {
    texts.push(
      sheetText(scene, left, middle + 12, row.detail, TYPE.caption, mute).setOrigin(0, 0.5),
    );
  }
  if (row.value) {
    texts.push(sheetText(scene, valueRight, middle, row.value, TYPE.body, mute).setOrigin(1, 0.5));
  }
  const pen = scene.add.graphics();
  if (row.divider) drawDivider(pen, { left, right, y: row.y + row.height }, sheet.surface);
  if (row.onTap) drawChevron(pen, { x: right - CHEVRON_SIZE / 4, y: middle }, 'right', mute);
  sheet.container.add([pen, ...texts]);
  if (row.onTap) tapArea(scene, sheet, row.y, row.height, row.onTap);
  return texts;
}

export interface SheetButton extends Live {
  label: Phaser.GameObjects.Text;
}

export function addButton(
  scene: Phaser.Scene,
  sheet: Sheet,
  spec: { y: number; label: string; kind: ButtonKind; onTap: () => void },
): SheetButton {
  const { left, right } = sheet.frame;
  const shape = scene.add.graphics();
  const middle = spec.y + BUTTON_HEIGHT / 2;
  const label = sheetText(scene, (left + right) / 2, middle, spec.label, TYPE.body, '#000000');
  label.setOrigin(0.5);
  sheet.container.add([shape, label]);
  const area = tapArea(scene, sheet, spec.y, BUTTON_HEIGHT, spec.onTap);
  const paint = (live: boolean) => {
    const look = buttonLook(spec.kind, sheet.surface, live);
    shape.clear();
    if (look.fill !== null) {
      shape.fillStyle(look.fill, look.fillAlpha);
      shape.fillRoundedRect(left, spec.y, right - left, BUTTON_HEIGHT, RADIUS);
    }
    if (look.outline) {
      const { line, lineAlpha } = SURFACES[sheet.surface];
      shape.lineStyle(OUTLINE_WIDTH, line, lineAlpha);
      shape.strokeRoundedRect(left, spec.y, right - left, BUTTON_HEIGHT, RADIUS);
    }
    label.setColor(look.ink);
  };
  paint(true);
  return {
    label,
    setLive: (live) => {
      paint(live);
      area.setLive(live);
    },
  };
}
