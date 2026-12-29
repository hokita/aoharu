import Phaser from 'phaser';
import { CHIP_PAD } from '../../src/ui/lifeTextures';
import { type Box, inset, layoutProblems, type NamedBox } from './layoutProblems';

const EVENT_PANEL_TEXTURE = 'life-panel-event';

function boxOf(object: { getBounds(): Phaser.Geom.Rectangle }): Box {
  const bounds = object.getBounds();
  return { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom };
}

function within(inner: Box, outer: Box): boolean {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

function containers(list: Phaser.GameObjects.GameObject[]): Phaser.GameObjects.Container[] {
  return list.flatMap((child) =>
    child instanceof Phaser.GameObjects.Container ? [child, ...containers(child.list)] : [],
  );
}

function isPanel(child: Phaser.GameObjects.GameObject): child is Phaser.GameObjects.Image {
  return child instanceof Phaser.GameObjects.Image && child.texture.key === EVENT_PANEL_TEXTURE;
}

function shownButtons(inner: Phaser.GameObjects.Container): NamedBox[] {
  return inner.list
    .filter((child): child is Phaser.GameObjects.Image => child instanceof Phaser.GameObjects.Image)
    .filter((image) => image.visible && image.input?.enabled === true)
    .map((image) => ({ name: `button ${image.texture.key}`, box: inset(boxOf(image), CHIP_PAD) }));
}

function shownTexts(inner: Phaser.GameObjects.Container): NamedBox[] {
  return inner.list
    .filter((child): child is Phaser.GameObjects.Text => child instanceof Phaser.GameObjects.Text)
    .filter((text) => text.visible && text.text !== '')
    .map((text) => ({ name: text.text, box: boxOf(text) }));
}

export function eventPanelProblems(scene: Phaser.Scene): string[] | null {
  const inner = containers(scene.children.list).find((container) => container.list.some(isPanel));
  const panel = inner?.list.find(isPanel);
  if (inner === undefined || panel === undefined) return null;
  if (!(inner.parentContainer ?? inner).visible) return null;
  const buttons = shownButtons(inner);
  const texts = shownTexts(inner).filter(
    (text) => !buttons.some((button) => within(text.box, button.box)),
  );
  return layoutProblems(boxOf(panel), [...texts, ...buttons]);
}
