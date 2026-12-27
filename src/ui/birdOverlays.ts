import { type Entry, highlightIndexOf } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { availableRewardTexture, rewardTextureFor } from '../core/reward';
import { HEIGHT, WIDTH } from '../gameConfig';
import { px, TYPE } from './typeScale';

export const BIRD_TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: '#e8f4ff' };

const REWARD_KEY = 'reward';
const REWARD_URL = 'reward.webp';
const SUPER_REWARD_KEY = 'reward80';
const SUPER_REWARD_URL = 'reward80.webp';
export const REWARD_MESSAGE = 'Thank you for playing\u2661';
export const REWARD_MESSAGE_Y = HEIGHT / 2 + 130;
export const REWARD_DISMISS_LABEL = 'とじる';
export const REWARD_PROMPT_LABEL = 'スペシャル画像を表示';
const REWARD_SCRIM_FADE = 110;
const NIGHT = 0x06121f;
const SKY = 0x4da6ff;

interface Toggle {
  setVisible(visible: boolean): unknown;
}

interface Tappable {
  setInteractive(config: { useHandCursor: boolean }): unknown;
  disableInteractive(): unknown;
  once(event: 'pointerdown', fn: () => void): unknown;
}

interface Art {
  width: number;
  height: number;
  setTexture(key: string): unknown;
  setScale(scale: number): unknown;
}

export interface RewardParts {
  ui: Toggle;
  button: Tappable;
  promptUi: Toggle;
  promptButton: Tappable;
  art?: Art;
  hasTexture(key: string): boolean;
}

export class RewardOverlay {
  constructor(private readonly parts: RewardParts) {}

  offer(key: string, onDone: () => void): void {
    this.prompt(() => this.show(key, onDone));
  }

  prompt(onAccept: () => void): void {
    const { promptUi, promptButton } = this.parts;
    promptUi.setVisible(true);
    promptButton.setInteractive({ useHandCursor: true });
    promptButton.once('pointerdown', () => {
      promptUi.setVisible(false);
      promptButton.disableInteractive();
      onAccept();
    });
  }

  show(key: string, onDismiss: () => void): void {
    const { ui, button } = this.parts;
    this.setArt(key);
    ui.setVisible(true);
    button.setInteractive({ useHandCursor: true });
    button.once('pointerdown', () => {
      ui.setVisible(false);
      button.disableInteractive();
      onDismiss();
    });
  }

  private setArt(key: string): void {
    const { art, hasTexture } = this.parts;
    if (!art) return;
    const shown = availableRewardTexture(key, hasTexture);
    if (shown) art.setTexture(shown);
    art.setScale(Math.max(WIDTH / art.width, HEIGHT / art.height));
  }
}

export function revealGameOver(
  score: number,
  reward: Pick<RewardOverlay, 'offer'>,
  showPanel: () => void,
): void {
  const earned = rewardTextureFor(score);
  if (earned) reward.offer(earned, showPanel);
  else showPanel();
}

export function preloadRewards(load: Phaser.Loader.LoaderPlugin): void {
  load.image(REWARD_KEY, REWARD_URL);
  load.image(SUPER_REWARD_KEY, SUPER_REWARD_URL);
}

function rewardArt(scene: Phaser.Scene): Phaser.GameObjects.Image | undefined {
  const initialKey = availableRewardTexture(REWARD_KEY, (k) => scene.textures.exists(k));
  if (!initialKey) return undefined;
  const art = scene.add.image(WIDTH / 2, HEIGHT / 2, initialKey);
  art.setScale(Math.max(WIDTH / art.width, HEIGHT / art.height));
  return art;
}

function rewardScrim(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const scrim = scene.add.graphics();
  scrim.fillGradientStyle(NIGHT, NIGHT, NIGHT, NIGHT, 0, 0, 0.7, 0.7);
  scrim.fillRect(0, REWARD_MESSAGE_Y - REWARD_SCRIM_FADE, WIDTH, REWARD_SCRIM_FADE);
  scrim.fillGradientStyle(NIGHT, NIGHT, NIGHT, NIGHT, 0.7, 0.7, 0, 0);
  scrim.fillRect(0, REWARD_MESSAGE_Y, WIDTH, REWARD_SCRIM_FADE);
  return scrim;
}

function rewardMessage(scene: Phaser.Scene): Phaser.GameObjects.Text {
  return scene.add
    .text(WIDTH / 2, REWARD_MESSAGE_Y, REWARD_MESSAGE, {
      ...BIRD_TEXT_STYLE,
      fontSize: px(TYPE.display),
      color: '#ffffff',
      align: 'center',
      wordWrap: { width: WIDTH - 60 },
    })
    .setOrigin(0.5)
    .setShadow(0, 3, '#06121f', 10);
}

function rewardViewer(scene: Phaser.Scene) {
  const backdrop = scene.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, NIGHT);
  const art = rewardArt(scene);
  const scrim = rewardScrim(scene);
  const message = rewardMessage(scene);
  const button = scene.add.rectangle(WIDTH / 2, HEIGHT - 80, 220, 56, SKY);
  const dismissLabel = scene.add
    .text(WIDTH / 2, HEIGHT - 80, REWARD_DISMISS_LABEL, {
      ...BIRD_TEXT_STYLE,
      fontSize: px(TYPE.label),
      color: '#06121f',
    })
    .setOrigin(0.5);
  const layers = [backdrop, ...(art ? [art] : []), scrim, message, button, dismissLabel];
  const ui = scene.add.container(0, 0, layers).setDepth(30).setVisible(false);
  return { ui, button, art };
}

function rewardPrompt(scene: Phaser.Scene) {
  const cy = HEIGHT / 2;
  const dim = scene.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, NIGHT, 0.55);
  const panel = scene.add.rectangle(WIDTH / 2, cy, WIDTH - 80, 140, 0x0b1226, 0.92);
  panel.setStrokeStyle(2, SKY);
  const promptButton = scene.add.rectangle(WIDTH / 2, cy, 300, 56, SKY);
  const label = scene.add
    .text(WIDTH / 2, cy, REWARD_PROMPT_LABEL, {
      ...BIRD_TEXT_STYLE,
      fontSize: px(TYPE.label),
      color: '#06121f',
    })
    .setOrigin(0.5);
  const promptUi = scene.add
    .container(0, 0, [dim, panel, promptButton, label])
    .setDepth(30)
    .setVisible(false);
  return { promptUi, promptButton };
}

export function buildRewardOverlay(scene: Phaser.Scene): RewardOverlay {
  const viewer = rewardViewer(scene);
  const prompt = rewardPrompt(scene);
  return new RewardOverlay({ ...viewer, ...prompt, hasTexture: (k) => scene.textures.exists(k) });
}

const ROW_COUNT = 5;
const PANEL = 0x0b1226;
const DIM = 0x9fb4d8;
const DIM_TEXT = '#9fb4d8';
const MINE_TEXT = '#ffd76a';

interface Line {
  setText(text: string): unknown;
}

interface Row extends Line {
  setColor(color: string): unknown;
}

interface Switch {
  setInteractive(config: { useHandCursor: boolean }): unknown;
  disableInteractive(): unknown;
}

export interface PanelParts {
  ui: Toggle;
  retry: Switch;
  menu: Switch;
  score: Line;
  rows: Row[];
  status: Line;
}

export interface PanelActions {
  retry(): void;
  menu(): void;
}

export class GameOverPanel {
  constructor(private readonly parts: PanelParts) {}

  setActive(active: boolean): void {
    const { ui, retry, menu } = this.parts;
    ui.setVisible(active);
    for (const button of [retry, menu]) {
      if (active) button.setInteractive({ useHandCursor: true });
      else button.disableInteractive();
    }
  }

  showScore(score: number, best: number): void {
    this.parts.score.setText(`スコア: ${score}　ベスト: ${best}`);
  }

  render(entries: Entry[], highlight?: { name: string; score: number }): void {
    const mine = highlightIndexOf(entries, highlight);
    this.parts.rows.forEach((row, i) => {
      const entry = entries[i];
      if (!entry) {
        row.setText(`${i + 1}  ---`);
        row.setColor(DIM_TEXT);
        return;
      }
      row.setText(`${i + 1}  ${entry.name}  ${entry.score}`);
      row.setColor(i === mine ? MINE_TEXT : BIRD_TEXT_STYLE.color);
    });
    this.parts.status.setText('');
  }

  status(text: string): void {
    this.parts.status.setText(text);
  }

  clear(): void {
    this.render([]);
  }
}

function panelText(
  scene: Phaser.Scene,
  y: number,
  text: string,
  style: Phaser.Types.GameObjects.Text.TextStyle,
): Phaser.GameObjects.Text {
  return scene.add.text(WIDTH / 2, y, text, { ...BIRD_TEXT_STYLE, ...style }).setOrigin(0.5);
}

function rankingRows(scene: Phaser.Scene, cy: number): Phaser.GameObjects.Text[] {
  return Array.from({ length: ROW_COUNT }, (_, i) =>
    scene.add
      .text(WIDTH / 2 - 140, cy - 80 + i * 36, `${i + 1}  ---`, {
        ...BIRD_TEXT_STYLE,
        fontSize: px(TYPE.label),
        color: DIM_TEXT,
      })
      .setOrigin(0, 0.5),
  );
}

function panelButtons(scene: Phaser.Scene, cy: number, actions: PanelActions) {
  const cx = WIDTH / 2;
  const retry = scene.add
    .rectangle(cx, cy + 170, 220, 56, SKY)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', () => actions.retry());
  const retryLabel = panelText(scene, cy + 170, 'もう一度', {
    fontSize: px(TYPE.label),
    color: '#06121f',
  });
  const menu = scene.add
    .rectangle(cx, cy + 240, 220, 56, PANEL)
    .setStrokeStyle(2, DIM)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', () => actions.menu());
  const menuLabel = panelText(scene, cy + 240, 'メニューへ', { fontSize: px(TYPE.label) });
  return { retry, menu, layers: [retry, retryLabel, menu, menuLabel] };
}

export function buildGameOverPanel(scene: Phaser.Scene, actions: PanelActions): GameOverPanel {
  const cy = HEIGHT / 2 - 30;
  const panel = scene.add.rectangle(WIDTH / 2, cy, WIDTH - 80, 560, PANEL, 0.92);
  panel.setStrokeStyle(2, SKY);
  const title = panelText(scene, cy - 230, 'ゲームオーバー', { fontSize: px(TYPE.display) });
  const score = panelText(scene, cy - 175, '', { fontSize: px(TYPE.label), align: 'center' });
  const label = panelText(scene, cy - 120, 'ランキング', {
    fontSize: px(TYPE.label),
    color: DIM_TEXT,
  });
  const rows = rankingRows(scene, cy);
  const status = panelText(scene, cy + 115, '', { fontSize: px(TYPE.body), color: DIM_TEXT });
  const buttons = panelButtons(scene, cy, actions);
  const ui = scene.add
    .container(0, 0, [panel, title, score, label, ...rows, status, ...buttons.layers])
    .setDepth(20)
    .setVisible(false);
  return new GameOverPanel({ ui, retry: buttons.retry, menu: buttons.menu, score, rows, status });
}
