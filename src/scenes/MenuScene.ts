import Phaser from 'phaser';

import { loadBest } from '../core/highScore';
import { GAMES } from '../games';
import { HEIGHT, WIDTH } from '../gameConfig';
import { BIRD_TEXTURE, ensureBirdTexture } from '../ui/birdTexture';

const CARD_WIDTH = WIDTH - 60;
const CARD_HEIGHT = 120;
const CARD_TOP = 260;
const CARD_SPACING = 24;
const GROUND_HEIGHT = 90;

const FONT = '"DotGothic16", sans-serif';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  // No state is kept on the instance: create() runs on every scene.start,
  // so best scores re-read fresh each time the menu is entered.
  create(): void {
    this.drawSky();
    this.driftClouds();
    this.drawGround();
    this.drawTitle();
    GAMES.forEach((entry, i) => this.buildCard(entry, i));
  }

  private drawSky(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0x8ed0ff, 0x8ed0ff, 0xd9f0ff, 0xd9f0ff, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);
  }

  private drawGround(): void {
    const g = this.add.graphics();
    g.fillStyle(0xc8a45a);
    g.fillRect(0, HEIGHT - GROUND_HEIGHT, WIDTH, GROUND_HEIGHT);
    g.fillStyle(0x7bb661);
    g.fillRect(0, HEIGHT - GROUND_HEIGHT, WIDTH, 10);
  }

  private driftClouds(): void {
    if (!this.textures.exists('menu-cloud')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff);
      g.fillEllipse(60, 40, 110, 44);
      g.fillEllipse(105, 32, 80, 40);
      g.fillEllipse(30, 32, 60, 34);
      g.generateTexture('menu-cloud', 150, 64);
      g.destroy();
    }
    const clouds: Array<[number, number, number, number]> = [
      // y, scale, alpha, drift duration ms
      [90, 1.0, 0.9, 46000],
      [420, 0.7, 0.7, 60000],
      [700, 1.2, 0.55, 52000],
    ];
    for (const [y, scale, alpha, duration] of clouds) {
      const cloud = this.add
        .image(Phaser.Math.Between(0, WIDTH), y, 'menu-cloud')
        .setScale(scale)
        .setAlpha(alpha);
      // First leg starts from wherever the cloud spawned; every repeat is a
      // full left-to-right crossing at the cloud's own pace.
      const firstLeg = ((WIDTH + 120 - cloud.x) / (WIDTH + 240)) * duration;
      this.tweens.add({
        targets: cloud,
        x: WIDTH + 120,
        duration: firstLeg,
        onComplete: () => {
          cloud.x = -120;
          this.tweens.add({
            targets: cloud,
            x: WIDTH + 120,
            duration,
            repeat: -1,
            onRepeat: () => {
              cloud.x = -120;
            },
          });
        },
      });
    }
  }

  private drawTitle(): void {
    ensureBirdTexture(this);
    const title = this.add
      .text(WIDTH / 2, 140, 'あおはる', {
        fontFamily: FONT,
        fontSize: '58px',
        color: '#14243f',
      })
      .setOrigin(0.5)
      .setShadow(0, 3, 'rgba(20, 36, 63, 0.25)', 6);

    const bird = this.add
      .sprite(title.x + title.width / 2 + 68, 132, BIRD_TEXTURE)
      .setScale(1.1);
    this.tweens.add({
      targets: bird,
      y: bird.y - 8,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private buildCard(entry: (typeof GAMES)[number], index: number): void {
    const cx = WIDTH / 2;
    const cy = CARD_TOP + index * (CARD_HEIGHT + CARD_SPACING) + CARD_HEIGHT / 2;

    const panel = this.add
      .rectangle(0, 0, CARD_WIDTH, CARD_HEIGHT, 0xffffff, 0.92)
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
      .text(left, -30, entry.title, { fontFamily: FONT, fontSize: '32px', color: '#14243f' })
      .setOrigin(0, 0.5);
    const tagline = this.add
      .text(left, 8, entry.tagline, { fontFamily: FONT, fontSize: '16px', color: '#5a6f8f' })
      .setOrigin(0, 0.5);
    const best = this.add
      .text(left, 36, `ベスト: ${loadBest(entry.sceneKey)}`, {
        fontFamily: FONT,
        fontSize: '16px',
        color: '#b07f00',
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
