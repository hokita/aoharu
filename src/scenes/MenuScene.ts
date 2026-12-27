import { glyphsOf } from '@aoharu/life-core';
import Phaser from 'phaser';
import { isDebug } from '../core/debug';
import { HEIGHT, WIDTH } from '../gameConfig';
import { GAMES, type GameEntry, visibleGames } from '../games';
import { BIRD_TEXTURE, ensureBirdTexture } from '../ui/birdTexture';
import { ensureGlyphs, repaintText } from '../ui/fontReady';
import {
  CARD_WIDTH,
  cardHeight,
  cardTops,
  HEADER_HEIGHT,
  SURVEY_BUTTON_HEIGHT,
  SURVEY_BUTTON_WIDTH,
  surveyButtonY,
} from '../ui/menuLayout';
import { BoardCache, buildRanking, type RankingBoard } from '../ui/menuRanking';
import {
  MENU_BRIGHT,
  MENU_DIM,
  MENU_FONT,
  MENU_LINE,
  MENU_LINE_ALPHA,
  MENU_PANEL,
  SURVEY_LABEL,
} from '../ui/menuStyle';
import { px, TYPE } from '../ui/typeScale';

const BACKGROUND_KEY = 'menu-bg';
const BACKGROUND_URL = 'menu-bg.webp';
const DIE_KEY = 'life-icon-die-5';
const DIE_URL = 'life-icons/die-5.svg';

const PANEL_ALPHA = 0.88;

const OPEN_DURATION = 180;

interface Card {
  entry: GameEntry;
  container: Phaser.GameObjects.Container;
  panel: Phaser.GameObjects.Rectangle;
  ranking?: RankingBoard;
  size: { h: number };
}

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  private buildGen = 0;

  private cards: Card[] = [];
  private openIndex = -1;
  private readonly boards = new BoardCache();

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
    const y = surveyButtonY(HEIGHT);

    const panel = this.add
      .rectangle(WIDTH / 2, y, SURVEY_BUTTON_WIDTH, SURVEY_BUTTON_HEIGHT, MENU_PANEL, PANEL_ALPHA)
      .setStrokeStyle(2, MENU_LINE, MENU_LINE_ALPHA)
      .setInteractive({ useHandCursor: true });
    const label = this.add
      .text(WIDTH / 2, y, SURVEY_LABEL, {
        fontFamily: MENU_FONT,
        fontSize: px(TYPE.body),
        color: MENU_BRIGHT,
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
    void ensureGlyphs(SURVEY_LABEL).then(() => {
      if (this.buildGen === generation && label.active) repaintText(label, SURVEY_LABEL);
    });
  }

  private buildCard(entry: GameEntry, index: number): Card {
    const rankable = entry.unreleased !== true;
    const height = cardHeight(false, rankable);

    const panel = this.add
      .rectangle(0, 0, CARD_WIDTH, height, MENU_PANEL, PANEL_ALPHA)
      .setOrigin(0.5, 0)
      .setStrokeStyle(2, MENU_LINE, MENU_LINE_ALPHA);

    const icon = this.buildIcon(entry);

    const [title, tagline] = this.buildHeading(entry);

    const playHit = this.add
      .rectangle(0, HEADER_HEIGHT / 2, CARD_WIDTH, HEADER_HEIGHT, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    const children: Phaser.GameObjects.GameObject[] = [panel, icon, title, tagline];
    const ranking = rankable
      ? buildRanking(this, () => this.toggleRanking(index), children)
      : undefined;
    if (!rankable) this.buildBadge(children);
    children.push(playHit);

    const container = this.add.container(WIDTH / 2, 0, children);

    this.armPlay(playHit, container, entry.sceneKey);
    return { entry, container, panel, ranking, size: { h: height } };
  }

  private buildHeading(entry: GameEntry): Phaser.GameObjects.Text[] {
    const left = -CARD_WIDTH / 2 + 96;
    const title = this.add
      .text(left, 34, entry.title, {
        fontFamily: MENU_FONT,
        fontSize: px(TYPE.title),
        color: MENU_BRIGHT,
      })
      .setOrigin(0, 0.5);
    const tagline = this.add
      .text(left, 68, entry.tagline, {
        fontFamily: MENU_FONT,
        fontSize: px(TYPE.body),
        color: MENU_DIM,
      })
      .setOrigin(0, 0.5);
    return [title, tagline];
  }

  private armPlay(
    playHit: Phaser.GameObjects.Rectangle,
    container: Phaser.GameObjects.Container,
    sceneKey: string,
  ): void {
    playHit.on('pointerdown', () => {
      this.tweens.add({ targets: container, scale: 0.97, duration: 90, ease: 'Sine.easeOut' });
    });
    playHit.on('pointerout', () => {
      this.tweens.add({ targets: container, scale: 1, duration: 90 });
    });
    playHit.on('pointerup', () => {
      this.tweens.add({ targets: container, scale: 1, duration: 60 });
      this.scene.start(sceneKey);
    });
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

  private buildBadge(children: Phaser.GameObjects.GameObject[]): void {
    const x = CARD_WIDTH / 2 - 44;

    children.push(
      this.add.rectangle(x, 26, 60, 22).setStrokeStyle(1, MENU_LINE, MENU_LINE_ALPHA),
      this.add
        .text(x, 26, '開発中', {
          fontFamily: MENU_FONT,
          fontSize: px(TYPE.caption),
          color: MENU_DIM,
        })
        .setOrigin(0.5),
    );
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

  private async showBoard(card: Card): Promise<void> {
    const ranking = card.ranking;
    if (!ranking) return;

    const gen = this.buildGen;
    ranking.reset();
    try {
      const entries = await this.boards.load(card.entry.gameKey);
      if (!this.stillCurrent(gen)) return;
      await ensureGlyphs(glyphsOf(entries));
      if (!this.stillCurrent(gen)) return;
      ranking.render(entries);
    } catch {
      if (!this.stillCurrent(gen)) return;
      ranking.fail();
    }
  }

  private stillCurrent(gen: number): boolean {
    return this.sys.isActive() && gen === this.buildGen;
  }
}
