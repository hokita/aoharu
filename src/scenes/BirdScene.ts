import Phaser from 'phaser';

import { intersects, type Rect } from '../core/collision';
import { createFlight, flap, step as flightStep, tiltOf, type FlightState } from '../core/flight';
import { saveBest } from '../core/highScore';
import {
  createPipes,
  passedPipe,
  rectsOf,
  step as pipesStep,
  type PipesState,
} from '../core/pipes';
import { createScore, increment, type ScoreState } from '../core/score';
import {
  BIRD_HEIGHT,
  BIRD_START_Y,
  BIRD_WIDTH,
  BIRD_X,
  GROUND_HEIGHT,
  PLAY_BOTTOM,
} from '../core/tuning';
import { HEIGHT, WIDTH } from '../gameConfig';

type Phase = 'ready' | 'playing' | 'gameOver';

const TEXT_STYLE = { fontFamily: 'system-ui, sans-serif', color: '#e8f4ff' };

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

  constructor() {
    super('Bird');
  }

  create(): void {
    this.drawBackground();
    this.makeBirdTexture();

    this.pipesGfx = this.add.graphics();
    this.bird = this.add.sprite(BIRD_X, BIRD_START_Y, 'bird');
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

    this.input.on('pointerdown', (_pointer: Phaser.Input.Pointer, currentlyOver: unknown[]) => {
      if (currentlyOver.length > 0) return;
      if (this.phase === 'ready') {
        this.phase = 'playing';
        this.flight = flap(this.flight);
        this.hint.setVisible(false);
      } else if (this.phase === 'playing') {
        this.flight = flap(this.flight);
      }
      // gameOver: only the two buttons act — no tap-anywhere restart.
    });

    this.resetRun();
  }

  update(time: number, delta: number): void {
    if (this.phase === 'ready') {
      // Bob on the visual only; FlightState stays untouched until the first tap.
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
    const best = saveBest(this.scene.key, this.scoreState.value); // persist immediately, not on button press
    this.finalScoreText.setText(`スコア: ${this.scoreState.value}\nベスト: ${best}`);
    this.setGameOverUiActive(true);
  }

  private resetRun(): void {
    this.phase = 'ready';
    this.flight = createFlight(BIRD_START_Y);
    this.pipesState = createPipes();
    this.scoreState = createScore();
    this.scoreText.setText('0');
    this.hint.setVisible(true);
    this.setGameOverUiActive(false);
    this.bird.setPosition(BIRD_X, BIRD_START_Y).setRotation(0);
    this.drawPipes();
  }

  private drawPipes(): void {
    const g = this.pipesGfx;
    g.clear();
    for (const pipe of this.pipesState.pipes) {
      for (const r of rectsOf(pipe)) {
        g.fillStyle(0x2e9e4f);
        g.fillRect(r.x, r.y, r.width, r.height);
        // Darker lip at the gap edge; the shaft rect itself is the collision truth.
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

  private makeBirdTexture(): void {
    if (this.textures.exists('bird')) return;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    // Body
    g.fillStyle(0x4da6ff);
    g.fillEllipse(BIRD_WIDTH / 2, BIRD_HEIGHT / 2, BIRD_WIDTH, BIRD_HEIGHT);
    // Belly
    g.fillStyle(0xbfe3ff);
    g.fillEllipse(BIRD_WIDTH / 2 - 4, BIRD_HEIGHT / 2 + 7, BIRD_WIDTH * 0.6, BIRD_HEIGHT * 0.45);
    // Wing
    g.fillStyle(0x2f7fd6);
    g.fillEllipse(BIRD_WIDTH / 2 - 8, BIRD_HEIGHT / 2, 18, 12);
    // Eye
    g.fillStyle(0xffffff);
    g.fillCircle(BIRD_WIDTH - 13, 12, 7);
    g.fillStyle(0x1b2440);
    g.fillCircle(BIRD_WIDTH - 11, 12, 3);
    // Beak
    g.fillStyle(0xffb347);
    g.fillTriangle(BIRD_WIDTH - 4, 14, BIRD_WIDTH + 6, 18, BIRD_WIDTH - 4, 22);
    g.generateTexture('bird', BIRD_WIDTH + 8, BIRD_HEIGHT);
    g.destroy();
  }

  // Hiding the container is not enough on its own: in practice its
  // interactive children still land in the pointer's hit-test while hidden,
  // which both blocked the scene-level handler (via the currentlyOver guard)
  // and left dead tap zones over the ready screen. input.enabled is the
  // first check in Phaser's inputCandidate, so disabling input outright has
  // no such subtlety.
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

  private buildGameOverUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2 - 60;

    const panel = this.add.rectangle(cx, cy, WIDTH - 80, 350, 0x0b1226, 0.92);
    panel.setStrokeStyle(2, 0x4da6ff);

    const title = this.add
      .text(cx, cy - 110, 'ゲームオーバー', { ...TEXT_STYLE, fontSize: '34px' })
      .setOrigin(0.5);

    this.finalScoreText = this.add
      .text(cx, cy - 30, '', { ...TEXT_STYLE, fontSize: '26px', align: 'center' })
      .setOrigin(0.5);

    this.retryButton = this.add
      .rectangle(cx, cy + 70, 220, 56, 0x4da6ff)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.resetRun());
    const retryLabel = this.add
      .text(cx, cy + 70, 'もう一度', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
      .setOrigin(0.5);

    this.toMenuButton = this.add
      .rectangle(cx, cy + 140, 220, 56, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.scene.start('Menu'));
    const toMenuLabel = this.add
      .text(cx, cy + 140, 'メニューへ', { ...TEXT_STYLE, fontSize: '24px' })
      .setOrigin(0.5);

    this.gameOverUi = this.add
      .container(0, 0, [
        panel,
        title,
        this.finalScoreText,
        this.retryButton,
        retryLabel,
        this.toMenuButton,
        toMenuLabel,
      ])
      .setDepth(20)
      .setVisible(false);
  }
}
