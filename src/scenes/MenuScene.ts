import Phaser from 'phaser';

import { loadBest } from '../core/highScore';
import { GAMES } from '../games';
import { HEIGHT, WIDTH } from '../gameConfig';
import { BIRD_TEXTURE, ensureBirdTexture } from '../ui/birdTexture';

const CARD_WIDTH = WIDTH - 60;
const CARD_HEIGHT = 120;
const CARD_TOP = 260;
const CARD_SPACING = 24;

const FONT = '"DotGothic16", sans-serif';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  // No state is kept on the instance: create() runs on every scene.start,
  // so best scores re-read fresh each time the menu is entered.
  create(): void {
    this.drawNight();
    this.drawTitle();
    GAMES.forEach((entry, i) => this.buildCard(entry, i));
  }

  private drawNight(): void {
    const g = this.add.graphics();
    // Dawn: indigo overhead melting into a warm band at the horizon.
    const split = Math.round(HEIGHT * 0.55);
    g.fillGradientStyle(0x141a3d, 0x141a3d, 0x584a7d, 0x584a7d, 1);
    g.fillRect(0, 0, WIDTH, split);
    g.fillGradientStyle(0x584a7d, 0x584a7d, 0xe8956b, 0xe8956b, 1);
    g.fillRect(0, split, WIDTH, HEIGHT - split);

    // Pixel stars: small squares on a fixed seed so the sky is stable
    // between visits; a few of them twinkle.
    const rng = new Phaser.Math.RandomDataGenerator(['aoharu-night']);
    for (let i = 0; i < 40; i++) {
      const size = rng.pick([2, 2, 3]);
      const star = this.add.rectangle(
        rng.between(8, WIDTH - 8),
        rng.between(8, Math.round(HEIGHT * 0.5)),
        size,
        size,
        0xdfe9ff,
        rng.realInRange(0.25, 0.7),
      );
      if (i % 5 === 0) {
        this.tweens.add({
          targets: star,
          alpha: 0.15,
          duration: rng.between(900, 2200),
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }
    }
  }

  private drawTitle(): void {
    this.add
      .text(WIDTH / 2, 140, 'あおはる', {
        fontFamily: FONT,
        fontSize: '58px',
        color: '#e8f4ff',
      })
      .setOrigin(0.5)
      .setShadow(0, 0, 'rgba(120, 170, 255, 0.55)', 12, true, true);
  }

  private buildCard(entry: (typeof GAMES)[number], index: number): void {
    const cx = WIDTH / 2;
    const cy = CARD_TOP + index * (CARD_HEIGHT + CARD_SPACING) + CARD_HEIGHT / 2;

    ensureBirdTexture(this);
    const panel = this.add
      .rectangle(0, 0, CARD_WIDTH, CARD_HEIGHT, 0x101c38, 0.88)
      .setStrokeStyle(2, entry.accent);
    const stripe = this.add.rectangle(
      -CARD_WIDTH / 2 + 4,
      0,
      8,
      CARD_HEIGHT,
      entry.accent,
    );
    // Centered in the band between the accent stripe (ends at +8) and the
    // text column (starts at +96).
    const icon = this.add.sprite(-CARD_WIDTH / 2 + 52, 0, BIRD_TEXTURE);

    const left = -CARD_WIDTH / 2 + 96;
    const titleText = this.add
      .text(left, -30, entry.title, { fontFamily: FONT, fontSize: '32px', color: '#e8f4ff' })
      .setOrigin(0, 0.5);
    const tagline = this.add
      .text(left, 8, entry.tagline, { fontFamily: FONT, fontSize: '16px', color: '#9fb4d8' })
      .setOrigin(0, 0.5);
    const best = this.add
      .text(left, 36, `ベスト: ${loadBest(entry.sceneKey)}`, {
        fontFamily: FONT,
        fontSize: '16px',
        color: '#ffd166',
      })
      .setOrigin(0, 0.5);

    const card = this.add.container(cx, cy + 20, [panel, stripe, icon, titleText, tagline, best]);
    card.setAlpha(0);

    // Staggered entrance.
    this.tweens.add({
      targets: card,
      alpha: 1,
      y: cy,
      duration: 220,
      delay: index * 80,
      ease: 'Sine.easeOut',
    });

    // Press feedback: sink on touch, launch on release.
    panel.setInteractive({ useHandCursor: true });
    panel.on('pointerdown', () => {
      this.tweens.add({ targets: card, scale: 0.97, duration: 90, ease: 'Sine.easeOut' });
    });
    panel.on('pointerout', () => {
      this.tweens.add({ targets: card, scale: 1, duration: 90 });
    });
    panel.on('pointerup', () => {
      this.tweens.add({ targets: card, scale: 1, duration: 60 });
      this.scene.start(entry.sceneKey);
    });
  }
}
