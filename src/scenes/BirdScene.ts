import Phaser from 'phaser';
import { playSfx, startBgm, stopBgm, stopSfx, unlockAudio } from '../audio/player';
import { FLAP, GAME_OVER, SCORE } from '../audio/sfx';
import { intersects, type Rect } from '../core/collision';
import { createFlight, type FlightState, flap, step as flightStep, tiltOf } from '../core/flight';
import { saveBest } from '../core/highScore';
import {
  BIRD_GAME_KEY,
  type Entry,
  glyphsOf,
  highlightIndexOf,
  type Submission,
  submissionFor,
} from '../core/leaderboard';
import {
  createPipes,
  type PipesState,
  passedPipe,
  step as pipesStep,
  rectsOf,
} from '../core/pipes';
import { loadPlayerName, savePlayerName } from '../core/playerName';
import { availableRewardTexture, rewardTextureFor } from '../core/reward';
import { createScore, increment, type ScoreState } from '../core/score';
import {
  BIRD_HEIGHT,
  BIRD_START_Y,
  BIRD_WIDTH,
  BIRD_X,
  GROUND_HEIGHT,
  PLAY_BOTTOM,
} from '../core/tuning';
import { fetchTop, type StartedRun, startRunOnline, submitScoreOnline } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { BIRD_TEXTURE, ensureBirdTexture } from '../ui/birdTexture';
import { ensureGlyphs } from '../ui/fontReady';
import { type NamePromptOptions, promptName } from '../ui/nameInput';

type Phase = 'ready' | 'playing' | 'gameOver';

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: '#e8f4ff' };

const REWARD_KEY = 'reward';
const REWARD_URL = 'reward.webp';
const SUPER_REWARD_KEY = 'reward80';
const SUPER_REWARD_URL = 'reward80.webp';
export const REWARD_MESSAGE = 'Thank you for playing\u2661';
export const REWARD_MESSAGE_Y = HEIGHT / 2 + 130;
export const REWARD_DISMISS_LABEL = 'とじる';
export const REWARD_PROMPT_LABEL = 'スペシャル画像を表示';
const REWARD_SCRIM_FADE = 110;

const NAME_LABEL = 'なまえを入力';

function promptFor(submission: Submission, stored: string): NamePromptOptions {
  return submission === 'name' ? { label: NAME_LABEL, value: stored } : { value: stored };
}

export class BirdScene extends Phaser.Scene {
  private phase: Phase = 'ready';
  private flight: FlightState = createFlight(BIRD_START_Y);
  private pipesState: PipesState = createPipes();
  private scoreState: ScoreState = createScore();

  private bird!: Phaser.GameObjects.Sprite;
  private pipesGfx!: Phaser.GameObjects.Graphics;
  private scoreText!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private gameOverUi!: Phaser.GameObjects.Container;
  private retryButton!: Phaser.GameObjects.Rectangle;
  private toMenuButton!: Phaser.GameObjects.Rectangle;
  private finalScoreText!: Phaser.GameObjects.Text;
  private rankingRows: Phaser.GameObjects.Text[] = [];
  private rankingStatus!: Phaser.GameObjects.Text;
  private rewardUi!: Phaser.GameObjects.Container;
  private rewardArt?: Phaser.GameObjects.Image;
  private rewardBackdrop!: Phaser.GameObjects.Rectangle;
  private rewardButton!: Phaser.GameObjects.Rectangle;
  private rewardPromptUi!: Phaser.GameObjects.Container;
  private rewardPromptButton!: Phaser.GameObjects.Rectangle;
  private topPromise!: Promise<Entry[]>;
  private startedRun!: Promise<StartedRun>;
  private runId = 0;

  constructor() {
    super('Bird');
  }

  preload(): void {
    this.load.image(REWARD_KEY, REWARD_URL);
    this.load.image(SUPER_REWARD_KEY, SUPER_REWARD_URL);
  }

  create(): void {
    this.drawBackground();
    ensureBirdTexture(this);

    this.pipesGfx = this.add.graphics();
    this.bird = this.add.sprite(BIRD_X, BIRD_START_Y, BIRD_TEXTURE);
    this.drawGround();

    this.scoreText = this.add
      .text(WIDTH / 2, 70, '0', { ...TEXT_STYLE, fontSize: '48px' })
      .setOrigin(0.5)
      .setDepth(10);

    this.hint = this.add
      .text(WIDTH / 2, HEIGHT / 2 + 90, 'タップでスタート', { ...TEXT_STYLE, fontSize: '28px' })
      .setOrigin(0.5)
      .setDepth(10);

    this.buildGameOverUi();
    this.buildRewardUi();
    this.buildRewardPromptUi();

    this.input.on('pointerdown', (_pointer: Phaser.Input.Pointer, currentlyOver: unknown[]) => {
      unlockAudio();
      if (currentlyOver.length > 0) return;
      if (this.phase === 'ready') {
        this.phase = 'playing';
        this.startedRun = startRunOnline();
        this.startedRun.catch(() => {});
        this.flight = flap(this.flight);
        this.hint.setVisible(false);
        playSfx(FLAP);
        startBgm();
      } else if (this.phase === 'playing') {
        this.flight = flap(this.flight);
        playSfx(FLAP);
      }
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stopBgm();
      stopSfx();
    });

    this.resetRun();

    this.armBoardFetch();
  }

  private armBoardFetch(): void {
    this.topPromise = fetchTop(BIRD_GAME_KEY);
    this.topPromise.catch(() => {});
  }

  update(time: number, delta: number): void {
    if (this.phase === 'ready') {
      this.bird.setY(BIRD_START_Y + Math.sin(time / 300) * 8).setRotation(0);
      return;
    }
    if (this.phase !== 'playing') return;

    this.flight = flightStep(this.flight, delta);
    this.pipesState = pipesStep(this.pipesState, delta, Math.random);

    const scored = passedPipe(this.pipesState, BIRD_X);
    this.pipesState = scored.state;
    if (scored.passed > 0) {
      this.scoreState = increment(this.scoreState, scored.passed);
      this.scoreText.setText(String(this.scoreState.value));
      playSfx(SCORE);
    }

    this.bird.setY(this.flight.y).setRotation(tiltOf(this.flight));
    this.drawPipes();

    if (this.hitSomething()) this.enterGameOver();
  }

  private birdRect(): Rect {
    return {
      x: BIRD_X - BIRD_WIDTH / 2,
      y: this.flight.y - BIRD_HEIGHT / 2,
      width: BIRD_WIDTH,
      height: BIRD_HEIGHT,
    };
  }

  private hitSomething(): boolean {
    const bird = this.birdRect();
    if (bird.y < 0 || bird.y + bird.height > PLAY_BOTTOM) return true;
    return this.pipesState.pipes.some((p) => rectsOf(p).some((r) => intersects(bird, r)));
  }

  private enterGameOver(): void {
    this.phase = 'gameOver';
    stopBgm();
    playSfx(GAME_OVER);
    const best = saveBest(this.scene.key, this.scoreState.value);
    this.finalScoreText.setText(`スコア: ${this.scoreState.value}　ベスト: ${best}`);
    const score = this.scoreState.value;
    const showPanel = () => {
      this.setGameOverUiActive(true);
      void this.runRankingFlow(score);
    };
    const earned = rewardTextureFor(score);
    if (earned) this.showRewardPrompt(() => this.showReward(earned, showPanel));
    else showPanel();
  }

  private stillCurrent(myRun: number): boolean {
    return this.sys.isActive() && this.phase === 'gameOver' && this.runId === myRun;
  }

  private async runRankingFlow(score: number): Promise<void> {
    const myRun = this.runId;
    const pending = this.topPromise;
    let entries: Entry[];
    let started: StartedRun;
    try {
      [entries, started] = await Promise.all([pending, this.startedRun]);
    } catch {
      if (this.stillCurrent(myRun)) {
        this.rankingStatus.setText('ランキングを取得できませんでした');
      }
      if (this.topPromise === pending) this.armBoardFetch();
      return;
    }
    if (!this.stillCurrent(myRun)) return;

    await ensureGlyphs(glyphsOf(entries));
    if (!this.stillCurrent(myRun)) return;

    this.renderRanking(entries);
    const stored = loadPlayerName();
    const submission = submissionFor(entries, started.uid, score, stored);
    if (submission === 'skip') return;

    const name = submission === 'silent' ? stored : await promptName(promptFor(submission, stored));
    if (name === null || !this.stillCurrent(myRun)) return;

    savePlayerName(name);
    try {
      const result = await submitScoreOnline(BIRD_GAME_KEY, score, name, started.runId);
      if (!this.stillCurrent(myRun)) return;
      this.topPromise = Promise.resolve(result.entries);
      await ensureGlyphs(glyphsOf(result.entries));
      if (!this.stillCurrent(myRun)) return;
      this.renderRanking(result.entries, result.qualified ? { name, score } : undefined);
    } catch {
      if (submission !== 'silent' && this.stillCurrent(myRun)) {
        this.rankingStatus.setText('とうろくに失敗しました');
      }
    }
  }

  private renderRanking(entries: Entry[], highlight?: { name: string; score: number }): void {
    const mine = highlightIndexOf(entries, highlight);
    this.rankingRows.forEach((row, i) => {
      const entry = entries[i];
      if (!entry) {
        row.setText(`${i + 1}  ---`).setColor('#9fb4d8');
        return;
      }
      row.setText(`${i + 1}  ${entry.name}  ${entry.score}`);
      row.setColor(i === mine ? '#ffd76a' : '#e8f4ff');
    });
    this.rankingStatus.setText('');
  }

  private resetRun(): void {
    this.phase = 'ready';
    this.runId += 1;
    this.flight = createFlight(BIRD_START_Y);
    this.pipesState = createPipes();
    this.scoreState = createScore();
    this.scoreText.setText('0');
    this.hint.setVisible(true);
    this.setGameOverUiActive(false);
    this.bird.setPosition(BIRD_X, BIRD_START_Y).setRotation(0);
    this.drawPipes();
    this.rankingRows.forEach((row, i) => {
      row.setText(`${i + 1}  ---`).setColor('#9fb4d8');
    });
    this.rankingStatus.setText('');
  }

  private drawPipes(): void {
    const g = this.pipesGfx;
    g.clear();
    for (const pipe of this.pipesState.pipes) {
      for (const r of rectsOf(pipe)) {
        g.fillStyle(0x2e9e4f);
        g.fillRect(r.x, r.y, r.width, r.height);
        g.fillStyle(0x1f7a3a);
        const lipY = r.y === 0 ? r.height - 14 : r.y;
        g.fillRect(r.x - 4, lipY, r.width + 8, 14);
      }
    }
  }

  private drawBackground(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0x8ed0ff, 0x8ed0ff, 0xd9f0ff, 0xd9f0ff, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);
  }

  private drawGround(): void {
    const g = this.add.graphics().setDepth(5);
    g.fillStyle(0xc8a45a);
    g.fillRect(0, PLAY_BOTTOM, WIDTH, GROUND_HEIGHT);
    g.fillStyle(0x7bb661);
    g.fillRect(0, PLAY_BOTTOM, WIDTH, 10);
  }

  private setGameOverUiActive(active: boolean): void {
    this.gameOverUi.setVisible(active);
    if (active) {
      this.retryButton.setInteractive({ useHandCursor: true });
      this.toMenuButton.setInteractive({ useHandCursor: true });
    } else {
      this.retryButton.disableInteractive();
      this.toMenuButton.disableInteractive();
    }
  }

  private buildRewardUi(): void {
    this.rewardBackdrop = this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x06121f);

    const layers: Phaser.GameObjects.GameObject[] = [this.rewardBackdrop];

    const initialKey = availableRewardTexture(REWARD_KEY, (k) => this.textures.exists(k));
    if (initialKey) {
      const art = this.add.image(WIDTH / 2, HEIGHT / 2, initialKey);
      art.setScale(Math.max(WIDTH / art.width, HEIGHT / art.height));
      this.rewardArt = art;
      layers.push(art);
    }

    const scrim = this.add.graphics();
    scrim.fillGradientStyle(0x06121f, 0x06121f, 0x06121f, 0x06121f, 0, 0, 0.7, 0.7);
    scrim.fillRect(0, REWARD_MESSAGE_Y - REWARD_SCRIM_FADE, WIDTH, REWARD_SCRIM_FADE);
    scrim.fillGradientStyle(0x06121f, 0x06121f, 0x06121f, 0x06121f, 0.7, 0.7, 0, 0);
    scrim.fillRect(0, REWARD_MESSAGE_Y, WIDTH, REWARD_SCRIM_FADE);
    layers.push(scrim);

    const message = this.add
      .text(WIDTH / 2, REWARD_MESSAGE_Y, REWARD_MESSAGE, {
        ...TEXT_STYLE,
        fontSize: '32px',
        color: '#ffffff',
        align: 'center',
        wordWrap: { width: WIDTH - 60 },
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#06121f', 10);
    layers.push(message);

    this.rewardButton = this.add.rectangle(WIDTH / 2, HEIGHT - 80, 220, 56, 0x4da6ff);
    const dismissLabel = this.add
      .text(WIDTH / 2, HEIGHT - 80, REWARD_DISMISS_LABEL, {
        ...TEXT_STYLE,
        fontSize: '24px',
        color: '#06121f',
      })
      .setOrigin(0.5);
    layers.push(this.rewardButton, dismissLabel);

    this.rewardUi = this.add.container(0, 0, layers).setDepth(30).setVisible(false);
  }

  private buildRewardPromptUi(): void {
    const cy = HEIGHT / 2;

    const dim = this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x06121f, 0.55);

    const panel = this.add.rectangle(WIDTH / 2, cy, WIDTH - 80, 140, 0x0b1226, 0.92);
    panel.setStrokeStyle(2, 0x4da6ff);

    this.rewardPromptButton = this.add.rectangle(WIDTH / 2, cy, 300, 56, 0x4da6ff);
    const label = this.add
      .text(WIDTH / 2, cy, REWARD_PROMPT_LABEL, {
        ...TEXT_STYLE,
        fontSize: '20px',
        color: '#06121f',
      })
      .setOrigin(0.5);

    this.rewardPromptUi = this.add
      .container(0, 0, [dim, panel, this.rewardPromptButton, label])
      .setDepth(30)
      .setVisible(false);
  }

  private showRewardPrompt(onAccept: () => void): void {
    this.rewardPromptUi.setVisible(true);
    this.rewardPromptButton.setInteractive({ useHandCursor: true });
    this.rewardPromptButton.once('pointerdown', () => {
      this.rewardPromptUi.setVisible(false);
      this.rewardPromptButton.disableInteractive();
      onAccept();
    });
  }

  private setRewardArt(key: string): void {
    if (!this.rewardArt) return;
    const shown = availableRewardTexture(key, (k) => this.textures.exists(k));
    if (shown) this.rewardArt.setTexture(shown);
    this.rewardArt.setScale(Math.max(WIDTH / this.rewardArt.width, HEIGHT / this.rewardArt.height));
  }

  private showReward(key: string, onDismiss: () => void): void {
    this.setRewardArt(key);
    this.rewardUi.setVisible(true);
    this.rewardButton.setInteractive({ useHandCursor: true });
    this.rewardButton.once('pointerdown', () => {
      this.rewardUi.setVisible(false);
      this.rewardButton.disableInteractive();
      onDismiss();
    });
  }

  private buildGameOverUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2 - 30;

    const panel = this.add.rectangle(cx, cy, WIDTH - 80, 560, 0x0b1226, 0.92);
    panel.setStrokeStyle(2, 0x4da6ff);

    const title = this.add
      .text(cx, cy - 230, 'ゲームオーバー', { ...TEXT_STYLE, fontSize: '34px' })
      .setOrigin(0.5);

    this.finalScoreText = this.add
      .text(cx, cy - 175, '', { ...TEXT_STYLE, fontSize: '24px', align: 'center' })
      .setOrigin(0.5);

    const rankingLabel = this.add
      .text(cx, cy - 120, 'ランキング', { ...TEXT_STYLE, fontSize: '22px', color: '#9fb4d8' })
      .setOrigin(0.5);

    this.rankingRows = [0, 1, 2, 3, 4].map((i) =>
      this.add
        .text(cx - 140, cy - 80 + i * 36, `${i + 1}  ---`, {
          ...TEXT_STYLE,
          fontSize: '20px',
          color: '#9fb4d8',
        })
        .setOrigin(0, 0.5),
    );

    this.rankingStatus = this.add
      .text(cx, cy + 115, '', { ...TEXT_STYLE, fontSize: '16px', color: '#9fb4d8' })
      .setOrigin(0.5);

    this.retryButton = this.add
      .rectangle(cx, cy + 170, 220, 56, 0x4da6ff)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.resetRun());
    const retryLabel = this.add
      .text(cx, cy + 170, 'もう一度', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
      .setOrigin(0.5);

    this.toMenuButton = this.add
      .rectangle(cx, cy + 240, 220, 56, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.scene.start('Menu'));
    const toMenuLabel = this.add
      .text(cx, cy + 240, 'メニューへ', { ...TEXT_STYLE, fontSize: '24px' })
      .setOrigin(0.5);

    this.gameOverUi = this.add
      .container(0, 0, [
        panel,
        title,
        this.finalScoreText,
        rankingLabel,
        ...this.rankingRows,
        this.rankingStatus,
        this.retryButton,
        retryLabel,
        this.toMenuButton,
        toMenuLabel,
      ])
      .setDepth(20)
      .setVisible(false);
  }
}
