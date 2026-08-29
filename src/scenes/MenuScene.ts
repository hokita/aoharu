import Phaser from 'phaser';

import { loadBest } from '../core/highScore';
import { glyphsOf, type Entry } from '../core/leaderboard';
import { GAMES } from '../games';
import { HEIGHT, WIDTH } from '../gameConfig';
import { BIRD_TEXTURE, ensureBirdTexture } from '../ui/birdTexture';
import { ensureGlyphs } from '../ui/fontReady';
import { fetchTop } from '../firebase';

const CARD_WIDTH = WIDTH - 60;
const CARD_HEIGHT = 120;
const CARD_SPACING = 24;
/** Gap between the last card and the bottom of the canvas. */
const CARD_BOTTOM_MARGIN = 112;

const RANKING_ROW_HEIGHT = 34;
const RANKING_HEIGHT = 236;
/** Breathing room between the ranking panel and the card stack below it. */
const RANKING_GAP = 24;

const BACKGROUND_KEY = 'menu-bg';
const BACKGROUND_URL = 'menu-bg.webp';

const FONT = '"DotGothic16", sans-serif';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  // create() re-runs on every scene.start('Menu'); a fetch started by an
  // earlier create() must not touch that call's (destroyed) row objects.
  private buildGen = 0;

  preload(): void {
    this.load.image(BACKGROUND_KEY, BACKGROUND_URL);
  }

  // No state is kept on the instance: create() runs on every scene.start,
  // so best scores re-read fresh each time the menu is entered.
  create(): void {
    this.buildGen += 1;
    this.drawSky();
    GAMES.forEach((entry, i) => this.buildCard(entry, i));
    this.buildRankingPanel();
  }

  private drawSky(): void {
    // Painted first and left in place: it fills the frame if the artwork is
    // still in flight or failed to load, so the menu is never a blank canvas.
    const g = this.add.graphics();
    g.fillGradientStyle(0x2484f0, 0x2484f0, 0xa3c5f3, 0xa3c5f3, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);

    if (this.textures.exists(BACKGROUND_KEY)) {
      // The asset is cropped to the canvas ratio, so this scales it without
      // distorting: no cover-fit maths needed here.
      this.add.image(WIDTH / 2, HEIGHT / 2, BACKGROUND_KEY).setDisplaySize(WIDTH, HEIGHT);
    }

    // The artwork's lower half is bright denim; this darkens it just enough
    // that the cards sitting there keep their edges.
    const scrim = this.add.graphics();
    const scrimTop = Math.round(HEIGHT * 0.55);
    scrim.fillGradientStyle(0x0a1430, 0x0a1430, 0x0a1430, 0x0a1430, 0, 0, 0.45, 0.45);
    scrim.fillRect(0, scrimTop, WIDTH, HEIGHT - scrimTop);
  }

  private buildCard(entry: (typeof GAMES)[number], index: number): void {
    const cx = WIDTH / 2;
    const cy = cardTop() + index * (CARD_HEIGHT + CARD_SPACING) + CARD_HEIGHT / 2;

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

  private buildRankingPanel(): void {
    const cx = WIDTH / 2;
    // Sits directly above the card stack, which hangs from the bottom of the
    // canvas — so the panel rides up with it as the registry grows instead of
    // being overrun by a fixed y.
    const bottom = cardTop() - RANKING_GAP;
    const top = bottom - RANKING_HEIGHT;

    // Same fill and alpha as the game cards: the panel reads as one more
    // element of the menu's stack rather than a slab dropped on the artwork.
    this.add
      .rectangle(cx, (top + bottom) / 2, CARD_WIDTH, RANKING_HEIGHT, 0x101c38, 0.88)
      .setStrokeStyle(2, 0x4da6ff);
    this.add
      .text(cx, top + 26, 'ランキング', { fontFamily: FONT, fontSize: '22px', color: '#e8f4ff' })
      .setOrigin(0.5);

    const rows = [0, 1, 2, 3, 4].map((i) =>
      this.add
        .text(cx - 140, top + 62 + i * RANKING_ROW_HEIGHT, `${i + 1}  ...`, {
          fontFamily: FONT,
          fontSize: '19px',
          color: '#9fb4d8',
        })
        .setOrigin(0, 0.5),
    );

    const gen = this.buildGen;
    fetchTop(GAMES[0].gameKey)
      .then(async (entries) => {
        if (!this.sys.isActive() || gen !== this.buildGen) return; // scene may have been left mid-fetch
        // Canvas text never reflows, so the names' font subsets must be in
        // before they are drawn — see ensureGlyphs.
        await ensureGlyphs(glyphsOf(entries));
        if (!this.sys.isActive() || gen !== this.buildGen) return;
        rows.forEach((row, i) => {
          const entry: Entry | undefined = entries[i];
          if (!entry) {
            row.setText(`${i + 1}  ---`);
            return;
          }
          row.setText(`${i + 1}  ${entry.name}  ${entry.score}`).setColor('#e8f4ff');
        });
      })
      .catch(() => {
        if (!this.sys.isActive() || gen !== this.buildGen) return;
        rows.forEach((row) => row.setText(''));
        rows[0].setText('ランキングを取得できませんでした').setFontSize(15);
      });
  }
}

/**
 * Top of the card stack. The stack hangs from the bottom of the canvas rather
 * than from a fixed y so it stays clear of the artwork's wordmark and face as
 * the registry grows — one game sits over the denim, more grow upward.
 */
function cardTop(): number {
  const stack = GAMES.length * CARD_HEIGHT + (GAMES.length - 1) * CARD_SPACING;
  return HEIGHT - CARD_BOTTOM_MARGIN - stack;
}
