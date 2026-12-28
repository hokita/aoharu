import type Phaser from 'phaser';
import { HEIGHT, WIDTH } from '../gameConfig';

export const TITLE_ART_KEY = 'menu-bg';
const TITLE_ART_URL = 'menu-bg.webp';
const SKY = 0x2484f0;

export function loadTitleArt(scene: Phaser.Scene): void {
  if (!scene.textures.exists(TITLE_ART_KEY)) scene.load.image(TITLE_ART_KEY, TITLE_ART_URL);
}

export function drawTitleArt(scene: Phaser.Scene): void {
  scene.add.rectangle(0, 0, WIDTH, HEIGHT, SKY).setOrigin(0, 0);
  if (scene.textures.exists(TITLE_ART_KEY)) {
    scene.add.image(0, 0, TITLE_ART_KEY).setOrigin(0, 0).setDisplaySize(WIDTH, HEIGHT);
  }
}
