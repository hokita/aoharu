import type Phaser from 'phaser';
import type { GameEntry } from '../games';
import { BIRD_TEXTURE, ensureBirdTexture } from './birdTexture';
import type { MenuLink } from './menuPlates';
import { drawChevron } from './sheet/shapes';
import { RADIUS, SURFACES } from './sheet/surface';
import { sheetText } from './sheet/text';
import { TYPE } from './typeScale';

export const DIE_ICON_KEY = 'life-icon-die-5';
const ICON_X = 40;
const TEXT_X = 80;
const GAME_ICON_SIZE = 34;
const LINK_ICON_SIZE = 22;
const BOARD_TILT = -Math.PI / 6;
const BOARD_LENGTH = 38;
const BOARD_WIDTH = 11;
const BINDING_INSET = 2;
const BINDING_THICKNESS = 3;
const BINDING_XS = [-8, 5];
const TAG_WIDTH = 60;
const TAG_HEIGHT = 24;
const TAG_GAP = 32;
const { ink, mute } = SURFACES.glass;

export const linkIconKey = (link: MenuLink) => `menu-link-${link.icon}`;

function snowboardIcon(
  scene: Phaser.Scene,
  accent: number,
  y: number,
): Phaser.GameObjects.Graphics {
  const board = scene.add.graphics({ x: ICON_X, y }).setRotation(BOARD_TILT);
  board.fillStyle(accent);
  board.fillRoundedRect(
    -BOARD_LENGTH / 2,
    -BOARD_WIDTH / 2,
    BOARD_LENGTH,
    BOARD_WIDTH,
    BOARD_WIDTH / 2,
  );
  board.fillStyle(0xffffff);
  const bindingLength = BOARD_WIDTH - 2 * BINDING_INSET;
  for (const x of BINDING_XS) {
    board.fillRect(x, -bindingLength / 2, BINDING_THICKNESS, bindingLength);
  }
  return board;
}

function gameIcon(scene: Phaser.Scene, entry: GameEntry, y: number): Phaser.GameObjects.GameObject {
  switch (entry.icon) {
    case 'bird':
      ensureBirdTexture(scene);
      return scene.add.sprite(ICON_X, y, BIRD_TEXTURE);
    case 'snowboard':
      return snowboardIcon(scene, entry.accent, y);
    case 'die':
      return scene.add
        .image(ICON_X, y, DIE_ICON_KEY)
        .setDisplaySize(GAME_ICON_SIZE, GAME_ICON_SIZE)
        .setTint(entry.accent);
  }
}

function devTag(
  scene: Phaser.Scene,
  right: number,
  y: number,
): { outline: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text } {
  const x = right - TAG_GAP - TAG_WIDTH;
  const outline = scene.add.graphics();
  outline.lineStyle(1, Number.parseInt(mute.slice(1), 16), 1);
  outline.strokeRoundedRect(x, y - TAG_HEIGHT / 2, TAG_WIDTH, TAG_HEIGHT, RADIUS);
  const label = sheetText(scene, x + TAG_WIDTH / 2, y, '開発中', TYPE.caption, mute).setOrigin(0.5);
  return { outline, label };
}

export function gamePlateContent(
  scene: Phaser.Scene,
  entry: GameEntry,
  size: { width: number; height: number },
): { objects: Phaser.GameObjects.GameObject[]; texts: Phaser.GameObjects.Text[] } {
  const middle = size.height / 2;
  const title = sheetText(scene, TEXT_X, middle - 12, entry.title, TYPE.label, ink).setOrigin(
    0,
    0.5,
  );
  const tagline = sheetText(scene, TEXT_X, middle + 14, entry.tagline, TYPE.caption, mute);
  tagline.setOrigin(0, 0.5);
  const chevron = scene.add.graphics();
  drawChevron(chevron, { x: size.width - 20, y: middle }, 'right', mute);
  const objects = [gameIcon(scene, entry, middle), title, tagline, chevron];
  const texts = [title, tagline];
  if (entry.unreleased === true) {
    const tag = devTag(scene, size.width, middle);
    objects.push(tag.outline, tag.label);
    texts.push(tag.label);
  }
  return { objects, texts };
}

export function linkPlateContent(
  scene: Phaser.Scene,
  link: MenuLink,
  size: { width: number; height: number },
): { objects: Phaser.GameObjects.GameObject[]; texts: Phaser.GameObjects.Text[] } {
  const icon = scene.add
    .image(size.width / 2, 22, linkIconKey(link))
    .setDisplaySize(LINK_ICON_SIZE, LINK_ICON_SIZE)
    .setTint(0xffffff);
  const label = sheetText(scene, size.width / 2, 46, link.label, TYPE.caption, ink).setOrigin(0.5);
  return { objects: [icon, label], texts: [label] };
}
