import Phaser from 'phaser';

import { isDebug } from '../core/debug';
import { type Entry, glyphsOf } from '../core/leaderboard';
import { fetchTop } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { GAMES, type GameEntry, visibleGames } from '../games';
import { BIRD_TEXTURE, ensureBirdTexture } from '../ui/birdTexture';
import { ensureGlyphs, repaintText } from '../ui/fontReady';
import {
  CARD_WIDTH,
  COLLAPSED_CARD_HEIGHT,
  cardHeight,
  cardTops,
  HEADER_HEIGHT,
  RANKING_BODY_HEIGHT,
  RANKING_ROWS,
  rankingRowY,
  SURVEY_BUTTON_HEIGHT,
  SURVEY_BUTTON_WIDTH,
  surveyButtonY,
  TOGGLE_HEIGHT,
} from '../ui/menuLayout';

const BACKGROUND_KEY = 'menu-bg';
const BACKGROUND_URL = 'menu-bg.webp';
const DIE_KEY = 'life-icon-die-5';
const DIE_URL = 'life-icons/die-5.svg';

const FONT = '"Zen Maru Gothic", sans-serif';
const STRIPE_WIDTH = 8;
const PANEL_FILL = 0x101c38;
const PANEL_ALPHA = 0.88;
const DIM = '#9fb4d8';
const BRIGHT = '#e8f4ff';

const OPEN_DURATION = 180;

interface Ranking {
  arrow: Phaser.GameObjects.Text;
  names: Phaser.GameObjects.Text[];
  scores: Phaser.GameObjects.Text[];
  status: Phaser.GameObjects.Text;
  body: Phaser.GameObjects.Text[];
}

interface Card {
  entry: GameEntry;
  container: Phaser.GameObjects.Container;
  panel: Phaser.GameObjects.Rectangle;
  stripe: Phaser.GameObjects.Rectangle;
  ranking?: Ranking;
  size: { h: number };
}

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  private buildGen = 0;

  private cards: Card[] = [];
  private openIndex = -1;
  private boards = new Map<string, Promise<Entry[]>>();

  preload(): void {
    this.load.image(BACKGROUND_KEY, BACKGROUND_URL);
    if (!this.textures.exists(DIE_KEY)) {
      this.load.svg(DIE_KEY, DIE_URL, { width: 96, height: 96 });
    }
  }

  create(): void {
    this.buildGen += 1;
    this.openIndex = -1;
    this.boards.clear();

    this.drawSky();
    const entries = visibleGames(GAMES, isDebug(window.location.search));
    this.cards = entries.map((entry, i) => this.buildCard(entry, i));
    this.layout(false);
    this.cards.forEach((card, i) => {
      this.playEntrance(card, i);
    });
    this.buildSurveyButton();
  }

  private drawSky(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0x2484f0, 0x2484f0, 0xa3c5f3, 0xa3c5f3, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);

    if (this.textures.exists(BACKGROUND_KEY)) {
      this.add.image(WIDTH / 2, HEIGHT / 2, BACKGROUND_KEY).setDisplaySize(WIDTH, HEIGHT);
    }

    const scrim = this.add.graphics();
    const scrimTop = Math.round(HEIGHT * 0.55);
    scrim.fillGradientStyle(0x0a1430, 0x0a1430, 0x0a1430, 0x0a1430, 0, 0, 0.45, 0.45);
    scrim.fillRect(0, scrimTop, WIDTH, HEIGHT - scrimTop);
  }

  private buildSurveyButton(): void {
    const LABEL = 'イベントをおくる';
    const y = surveyButtonY(HEIGHT);

    const panel = this.add
      .rectangle(WIDTH / 2, y, SURVEY_BUTTON_WIDTH, SURVEY_BUTTON_HEIGHT, PANEL_FILL, PANEL_ALPHA)
      .setStrokeStyle(2, 0xffb347)
      .setInteractive({ useHandCursor: true });
    const label = this.add
      .text(WIDTH / 2, y, LABEL, {
        fontFamily: FONT,
        fontSize: '15px',
        color: BRIGHT,
      })
      .setOrigin(0.5);

    panel.on('pointerup', () => {
      window.location.href = '/survey.html';
    });

    [panel, label].forEach((object) => {
      object.setAlpha(0);
    });
    this.tweens.add({
      targets: [panel, label],
      alpha: 1,
      duration: 220,
      delay: this.cards.length * 80,
      ease: 'Sine.easeOut',
    });

    const generation = this.buildGen;
    void ensureGlyphs(LABEL).then(() => {
      if (this.buildGen === generation && label.active) repaintText(label, LABEL);
    });
  }

  private buildCard(entry: GameEntry, index: number): Card {
    const rankable = entry.unreleased !== true;
    const height = cardHeight(false, rankable);

    const panel = this.add
      .rectangle(0, 0, CARD_WIDTH, height, PANEL_FILL, PANEL_ALPHA)
      .setOrigin(0.5, 0)
      .setStrokeStyle(2, entry.accent);
    const stripe = this.add
      .rectangle(-CARD_WIDTH / 2 + 4, 0, STRIPE_WIDTH, height, entry.accent)
      .setOrigin(0.5, 0);

    const icon = this.buildIcon(entry);

    const left = -CARD_WIDTH / 2 + 96;
    const title = this.add
      .text(left, 34, entry.title, { fontFamily: FONT, fontSize: '30px', color: BRIGHT })
      .setOrigin(0, 0.5);
    const tagline = this.add
      .text(left, 68, entry.tagline, { fontFamily: FONT, fontSize: '16px', color: DIM })
      .setOrigin(0, 0.5);

    const playHit = this.add
      .rectangle(0, HEADER_HEIGHT / 2, CARD_WIDTH, HEADER_HEIGHT, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    const children: Phaser.GameObjects.GameObject[] = [panel, stripe, icon, title, tagline];
    const ranking = rankable ? this.buildRanking(entry, index, children) : undefined;
    if (!rankable) this.buildBadge(entry, children);
    children.push(playHit);

    const container = this.add.container(WIDTH / 2, 0, children);

    const card: Card = { entry, container, panel, stripe, ranking, size: { h: height } };

    playHit.on('pointerdown', () => {
      this.tweens.add({ targets: container, scale: 0.97, duration: 90, ease: 'Sine.easeOut' });
    });
    playHit.on('pointerout', () => {
      this.tweens.add({ targets: container, scale: 1, duration: 90 });
    });
    playHit.on('pointerup', () => {
      this.tweens.add({ targets: container, scale: 1, duration: 60 });
      this.scene.start(entry.sceneKey);
    });

    return card;
  }

  private buildIcon(entry: GameEntry): Phaser.GameObjects.GameObject {
    const x = -CARD_WIDTH / 2 + 52;
    if (entry.icon === 'bird') {
      ensureBirdTexture(this);
      return this.add.sprite(x, HEADER_HEIGHT / 2, BIRD_TEXTURE);
    }
    if (entry.icon === 'die') {
      return this.add
        .image(x, HEADER_HEIGHT / 2, DIE_KEY)
        .setDisplaySize(34, 34)
        .setTint(entry.accent);
    }
    return this.add.circle(x, HEADER_HEIGHT / 2, 15, entry.accent).setStrokeStyle(2, 0x06121f);
  }

  private buildBadge(entry: GameEntry, children: Phaser.GameObjects.GameObject[]): void {
    const accentCss = `#${entry.accent.toString(16).padStart(6, '0')}`;
    const x = CARD_WIDTH / 2 - 44;

    children.push(
      this.add.rectangle(x, 26, 60, 22, entry.accent, 0.18).setStrokeStyle(1, entry.accent),
      this.add
        .text(x, 26, '開発中', { fontFamily: FONT, fontSize: '12px', color: accentCss })
        .setOrigin(0.5),
    );
  }

  private buildRanking(
    entry: GameEntry,
    index: number,
    children: Phaser.GameObjects.GameObject[],
  ): Ranking {
    const divider = this.add.rectangle(0, HEADER_HEIGHT, CARD_WIDTH - 24, 1, entry.accent, 0.35);
    const toggleY = HEADER_HEIGHT + TOGGLE_HEIGHT / 2;
    const toggleLabel = this.add
      .text(-CARD_WIDTH / 2 + 24, toggleY, 'ランキング', {
        fontFamily: FONT,
        fontSize: '16px',
        color: DIM,
      })
      .setOrigin(0, 0.5);
    const arrow = this.add
      .text(CARD_WIDTH / 2 - 24, toggleY, '▾', { fontFamily: FONT, fontSize: '16px', color: DIM })
      .setOrigin(1, 0.5);

    const names: Phaser.GameObjects.Text[] = [];
    const scores: Phaser.GameObjects.Text[] = [];
    for (let i = 0; i < RANKING_ROWS; i++) {
      const y = rankingRowY(i);
      names.push(
        this.add
          .text(-CARD_WIDTH / 2 + 28, y, `${i + 1}  ...`, {
            fontFamily: FONT,
            fontSize: '17px',
            color: DIM,
          })
          .setOrigin(0, 0.5),
      );
      scores.push(
        this.add
          .text(CARD_WIDTH / 2 - 28, y, '', {
            fontFamily: FONT,
            fontSize: '17px',
            color: DIM,
          })
          .setOrigin(1, 0.5),
      );
    }
    const status = this.add
      .text(0, COLLAPSED_CARD_HEIGHT + RANKING_BODY_HEIGHT / 2, '', {
        fontFamily: FONT,
        fontSize: '15px',
        color: DIM,
      })
      .setOrigin(0.5);

    const toggleHit = this.add
      .rectangle(0, toggleY, CARD_WIDTH, TOGGLE_HEIGHT, 0x000000, 0)
      .setInteractive({ useHandCursor: true });
    toggleHit.on('pointerup', () => this.toggleRanking(index));

    const body = [...names, ...scores, status];
    body.forEach((object) => {
      object.setVisible(false);
    });

    children.push(divider, toggleLabel, arrow, ...body, toggleHit);

    return { arrow, names, scores, status, body };
  }

  private playEntrance(card: Card, index: number): void {
    const y = card.container.y;
    card.container.setAlpha(0).setY(y + 20);
    this.tweens.add({
      targets: card.container,
      alpha: 1,
      y,
      duration: 220,
      delay: index * 80,
      ease: 'Sine.easeOut',
    });
  }

  private toggleRanking(index: number): void {
    this.openIndex = this.openIndex === index ? -1 : index;

    this.cards.forEach((card, i) => {
      const open = i === this.openIndex;
      const ranking = card.ranking;
      if (ranking) {
        ranking.arrow.setText(open ? '▴' : '▾');
        this.tweens.killTweensOf(ranking.body);
        ranking.body.forEach((object) => {
          object.setVisible(open);
        });
        if (open) {
          ranking.body.forEach((object) => {
            object.setAlpha(0);
          });
          this.tweens.add({
            targets: ranking.body,
            alpha: 1,
            duration: OPEN_DURATION,
            ease: 'Sine.easeOut',
          });
        }
      }
      this.growPanel(card, cardHeight(open, ranking !== undefined));
    });

    this.layout(true);
    if (this.openIndex >= 0) void this.showBoard(this.cards[this.openIndex]);
  }

  private growPanel(card: Card, height: number): void {
    this.tweens.killTweensOf(card.size);
    this.tweens.add({
      targets: card.size,
      h: height,
      duration: OPEN_DURATION,
      ease: 'Sine.easeOut',
      onUpdate: () => {
        card.panel.setSize(CARD_WIDTH, card.size.h);
        card.stripe.setSize(STRIPE_WIDTH, card.size.h);
      },
    });
  }

  private layout(animate: boolean): void {
    const tops = cardTops(
      this.cards.map((card, i) => cardHeight(i === this.openIndex, card.ranking !== undefined)),
      HEIGHT,
    );
    this.cards.forEach((card, i) => {
      this.tweens.killTweensOf(card.container);
      if (animate) {
        this.tweens.add({
          targets: card.container,
          y: tops[i],
          alpha: 1,
          scale: 1,
          duration: OPEN_DURATION,
          ease: 'Sine.easeOut',
        });
      } else {
        card.container.setY(tops[i]);
      }
    });
  }

  private loadBoard(gameKey: string): Promise<Entry[]> {
    const cached = this.boards.get(gameKey);
    if (cached) return cached;

    const pending = fetchTop(gameKey).catch((error: unknown) => {
      if (this.boards.get(gameKey) === pending) this.boards.delete(gameKey);
      throw error;
    });
    this.boards.set(gameKey, pending);
    return pending;
  }

  private async showBoard(card: Card): Promise<void> {
    const ranking = card.ranking;
    if (!ranking) return;

    const gen = this.buildGen;
    this.resetBoard(ranking);
    try {
      const entries = await this.loadBoard(card.entry.gameKey);
      if (!this.stillCurrent(gen)) return;
      await ensureGlyphs(glyphsOf(entries));
      if (!this.stillCurrent(gen)) return;
      this.renderBoard(ranking, entries);
    } catch {
      if (!this.stillCurrent(gen)) return;
      ranking.names.forEach((row) => {
        row.setVisible(false);
      });
      ranking.scores.forEach((row) => {
        row.setVisible(false);
      });
      ranking.status.setText('ランキングを取得できませんでした');
    }
  }

  private stillCurrent(gen: number): boolean {
    return this.sys.isActive() && gen === this.buildGen;
  }

  private resetBoard(ranking: Ranking): void {
    ranking.status.setText('');
    ranking.names.forEach((row, i) => {
      row
        .setVisible(true)
        .setText(`${i + 1}  ...`)
        .setColor(DIM);
    });
    ranking.scores.forEach((row) => {
      row.setVisible(true).setText('');
    });
  }

  private renderBoard(ranking: Ranking, entries: Entry[]): void {
    ranking.names.forEach((row, i) => {
      const entry: Entry | undefined = entries[i];
      if (!entry) {
        row.setText(`${i + 1}  ---`).setColor(DIM);
        ranking.scores[i].setText('');
        return;
      }
      row.setText(`${i + 1}  ${entry.name}`).setColor(BRIGHT);
      ranking.scores[i].setText(String(entry.score)).setColor(BRIGHT);
    });
  }
}
