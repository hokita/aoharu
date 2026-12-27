import type Phaser from 'phaser';
import { availableRewardTexture, rewardTextureFor } from '../core/reward';
import { HEIGHT, WIDTH } from '../gameConfig';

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
      fontSize: '32px',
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
      fontSize: '24px',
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
      fontSize: '20px',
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
