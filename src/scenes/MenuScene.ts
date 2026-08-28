import Phaser from 'phaser';

import { loadBest } from '../core/highScore';
import { GAMES } from '../games';
import { WIDTH } from '../gameConfig';

const CARD_WIDTH = WIDTH - 60;
const CARD_HEIGHT = 120;
const CARD_TOP = 260;
const CARD_SPACING = 24;

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  // No state is kept on the instance: create() runs on every scene.start,
  // so best scores re-read fresh each time the menu is entered.
  create(): void {
    this.add
      .text(WIDTH / 2, 140, 'aoharu', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '56px',
        color: '#e8f4ff',
      })
      .setOrigin(0.5);

    GAMES.forEach((entry, i) => {
      const cx = WIDTH / 2;
      const cy = CARD_TOP + i * (CARD_HEIGHT + CARD_SPACING) + CARD_HEIGHT / 2;

      this.add
        .rectangle(cx, cy, CARD_WIDTH, CARD_HEIGHT, entry.accent, 0.18)
        .setStrokeStyle(2, entry.accent)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.scene.start(entry.sceneKey));

      this.add
        .text(cx - CARD_WIDTH / 2 + 24, cy - 30, entry.title, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '32px',
          color: '#e8f4ff',
        })
        .setOrigin(0, 0.5);

      this.add
        .text(cx - CARD_WIDTH / 2 + 24, cy + 8, entry.tagline, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '16px',
          color: '#9fb4d8',
        })
        .setOrigin(0, 0.5);

      this.add
        .text(cx - CARD_WIDTH / 2 + 24, cy + 36, `ベスト: ${loadBest(entry.sceneKey)}`, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '16px',
          color: '#ffd166',
        })
        .setOrigin(0, 0.5);
    });
  }
}
