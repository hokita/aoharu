import type Phaser from 'phaser';
import { DAY_INK, DAY_INK_CSS } from '../lifeChrome';
import { px, TYPE } from '../typeScale';
import { type Badge, MAX_BADGES } from './badges';
import { TEXT_STYLE } from './panelStyle';

export const BADGE_SIZE = 18;
export const BADGE_GAP = 4;
export const NAME_GAP = 6;

const UNSET_TEXTURE = '__WHITE';

interface BadgeIcon {
  setTexture(key: string): BadgeIcon;
  setDisplaySize(width: number, height: number): BadgeIcon;
  setX(x: number): BadgeIcon;
  setVisible(visible: boolean): BadgeIcon;
}

interface BadgeCount {
  readonly width: number;
  setText(value: string): BadgeCount;
  setX(x: number): BadgeCount;
  setVisible(visible: boolean): BadgeCount;
}

export function countLabel(count: number): string {
  return `×${count}`;
}

interface StripFrame {
  setX(x: number): unknown;
  setVisible(visible: boolean): unknown;
}

export class BadgeStrip {
  constructor(
    private readonly icons: BadgeIcon[],
    private readonly counts: BadgeCount[],
    private readonly frame: StripFrame,
  ) {}

  setX(x: number): this {
    this.frame.setX(x);
    return this;
  }

  setVisible(visible: boolean): this {
    this.frame.setVisible(visible);
    return this;
  }

  show(badges: Badge[]): number {
    let x = 0;
    this.icons.forEach((icon, slot) => {
      const badge = badges[slot];
      const count = this.counts[slot];
      if (badge === undefined) {
        icon.setVisible(false);
        count.setVisible(false);
        return;
      }
      if (slot > 0) x += BADGE_GAP;
      icon
        .setTexture(badge.texture)
        .setDisplaySize(BADGE_SIZE, BADGE_SIZE)
        .setX(x)
        .setVisible(true);
      x += BADGE_SIZE;
      if (badge.count > 1) {
        count.setText(countLabel(badge.count)).setX(x).setVisible(true);
        x += count.width;
      } else count.setVisible(false);
    });
    return x;
  }
}

export function besideText(
  textWidth: number,
  stripWidth: number,
): { textX: number; stripX: number } {
  if (stripWidth === 0) return { textX: 0, stripX: 0 };
  const left = -(textWidth + NAME_GAP + stripWidth) / 2;
  return { textX: left + textWidth / 2, stripX: left + textWidth + NAME_GAP };
}

export function buildBadgeStrip(scene: Phaser.Scene, x: number, y: number) {
  const icons = Array.from({ length: MAX_BADGES }, () =>
    scene.add.image(0, 0, UNSET_TEXTURE).setOrigin(0, 0.5).setTint(DAY_INK).setVisible(false),
  );
  const counts = Array.from({ length: MAX_BADGES }, () =>
    scene.add
      .text(0, 0, '', { ...TEXT_STYLE, fontSize: px(TYPE.caption), color: DAY_INK_CSS })
      .setOrigin(0, 0.5)
      .setVisible(false),
  );
  const container = scene.add.container(x, y, [...icons, ...counts]);
  return { container, strip: new BadgeStrip(icons, counts, container) };
}
