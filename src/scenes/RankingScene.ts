import type { Entry } from '@aoharu/life-core';
import Phaser from 'phaser';
import { isDebug } from '../core/debug';
import { loadLastPlayed } from '../core/lastGame';
import { openingGame, type RankedGame, rankedGames, rankingHeader } from '../core/rankingTabs';
import { type BoardState, loadBoard, rankingView } from '../core/rankingView';
import { fetchTop } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { GAMES } from '../games';
import { addRankingTabs } from '../ui/rankingTabsRow';
import { reducedMotionReader } from '../ui/reducedMotion';
import { addBackdropBlur } from '../ui/sheet/blur';
import { addBackLink, addButton, addHeading, addRow, BUTTON_HEIGHT } from '../ui/sheet/controls';
import { fadeIn } from '../ui/sheet/entrance';
import { buildSheet, type Sheet } from '../ui/sheet/sheet';
import { SURFACES } from '../ui/sheet/surface';
import { repaintWhenLoaded, sheetText } from '../ui/sheet/text';
import { drawTitleArt, loadTitleArt, TITLE_ART_KEY } from '../ui/titleArt';
import { TYPE } from '../ui/typeScale';

const SHEET_TOP = 420;
const HEADING_Y = SHEET_TOP + 64;
const ROWS_TOP = SHEET_TOP + 116;
const ROW_HEIGHT = 56;
const FOOT_GAP = 24;
const PLAY_Y = HEIGHT - FOOT_GAP - BUTTON_HEIGHT;
const RETRY_Y = ROWS_TOP + 96;

export interface RankingSceneData {
  debug?: boolean;
  lastPlayed?: string;
}

export class RankingScene extends Phaser.Scene {
  private generation = 0;
  private request = 0;
  private board!: Sheet;
  private chrome!: Sheet;
  private ranked: RankedGame[] = [];
  private selected!: RankedGame;
  private opening: RankingSceneData = {};
  private answers = new Map<string, Entry[]>();

  constructor() {
    super('Ranking');
  }

  init(data: RankingSceneData): void {
    this.opening = data;
  }

  preload(): void {
    loadTitleArt(this);
  }

  create(): void {
    this.generation += 1;
    drawTitleArt(this);
    addBackdropBlur(this, {
      artKey: TITLE_ART_KEY,
      shapes: [{ x: 0, y: SHEET_TOP, width: WIDTH, height: HEIGHT - SHEET_TOP }],
      webgl: this.renderer.type === Phaser.WEBGL,
    }).forEach((blur) => {
      this.fade(blur);
    });
    const sheet = buildSheet(this, SHEET_TOP, 'glass');
    const back = addBackLink(this, sheet, SHEET_TOP + 12, 'メニュー', () =>
      this.scene.start('Menu'),
    );
    this.chrome = { ...sheet, container: this.add.container(0, 0) };
    this.board = { ...sheet, container: this.add.container(0, 0) };
    sheet.container.add([this.chrome.container, this.board.container]);
    this.fade(sheet.container);
    this.repaint([back.label]);
    const debug = this.opening.debug ?? isDebug(window.location.search);
    this.ranked = rankedGames(GAMES, debug);
    this.open(openingGame(this.ranked, this.opening.lastPlayed ?? loadLastPlayed()));
  }

  private open(game: RankedGame): void {
    this.selected = game;
    this.chrome.container.removeAll(true);
    const header = rankingHeader(this.ranked, game);
    const texts = addRankingTabs(this, this.chrome, HEADING_Y, header, (gameKey) =>
      this.open(openingGame(this.ranked, gameKey)),
    );
    if (header.heading !== null) {
      texts.push(addHeading(this, this.chrome, HEADING_Y, header.heading));
    }
    texts.push(
      addButton(this, this.chrome, {
        y: PLAY_Y,
        label: header.play,
        kind: 'primary',
        onTap: () => this.scene.start(game.sceneKey),
      }).label,
    );
    this.repaint(texts);
    void this.fetchBoard();
  }

  private fade(target: { setAlpha(alpha: number): unknown }): void {
    fadeIn(this, [target], { delay: 0 }, reducedMotionReader(window));
  }

  private fetchBoard(): Promise<void> {
    const generation = this.generation;
    this.request += 1;
    const request = this.request;
    const { gameKey } = this.selected;
    return loadBoard(
      () => fetchTop(gameKey),
      (state) => {
        if (Array.isArray(state)) this.answers.set(gameKey, state);
        this.show(state);
      },
      () => this.isCurrent(generation) && request === this.request,
      this.answers.get(gameKey),
    );
  }

  private isCurrent(generation: number): boolean {
    return this.sys.isActive() && generation === this.generation;
  }

  private show(state: BoardState): void {
    this.board.container.removeAll(true);
    const view = rankingView(state, this.selected.board.format);
    const texts = view.rows.flatMap((row, i) =>
      addRow(this, this.board, {
        y: ROWS_TOP + i * ROW_HEIGHT,
        height: ROW_HEIGHT,
        label: `${row.rank}  ${row.name}`,
        value: row.score,
        divider: i < view.rows.length - 1,
      }),
    );
    if (view.status !== null) {
      const status = sheetText(
        this,
        WIDTH / 2,
        ROWS_TOP + 40,
        view.status,
        TYPE.body,
        SURFACES.glass.ink,
      );
      this.board.container.add(status.setOrigin(0.5));
      texts.push(status);
    }
    if (view.retry) {
      texts.push(
        addButton(this, this.board, {
          y: RETRY_Y,
          label: 'もういちど よみこむ',
          kind: 'secondary',
          onTap: () => void this.fetchBoard(),
        }).label,
      );
    }
    this.repaint(texts);
  }

  private repaint(texts: Phaser.GameObjects.Text[]): void {
    const generation = this.generation;
    repaintWhenLoaded(texts, () => this.isCurrent(generation));
  }
}
