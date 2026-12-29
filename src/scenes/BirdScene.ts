import Phaser from 'phaser';
import { playSfx, startBgm, stopBgm, stopSfx, unlockAudio } from '../audio/player';
import { FLAP, GAME_OVER, SCORE } from '../audio/sfx';
import { intersects, type Rect } from '../core/collision';
import { createFlight, type FlightState, flap, step as flightStep, tiltOf } from '../core/flight';
import { GAME_BOARDS } from '../core/gameBoards';
import { saveBest } from '../core/highScore';
import {
  createPipes,
  type PipesState,
  passedPipe,
  step as pipesStep,
  rectsOf,
} from '../core/pipes';
import { runTicket } from '../core/runTicket';
import { createScore, increment, type ScoreState } from '../core/score';
import {
  BIRD_HEIGHT,
  BIRD_START_Y,
  BIRD_WIDTH,
  BIRD_X,
  GROUND_HEIGHT,
  PLAY_BOTTOM,
} from '../core/tuning';
import { startRunOnline } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import {
  BIRD_PIPE,
  BIRD_PIPE_LIP,
  BIRD_SKY_BOTTOM,
  BIRD_SKY_TOP,
  birdHudStyle,
} from '../ui/birdHud';
import {
  buildGameOverPanel,
  buildRewardOverlay,
  type GameOverPanel,
  preloadRewards,
  type RewardOverlay,
  revealGameOver,
} from '../ui/birdOverlays';
import { BIRD_TEXTURE, ensureBirdTexture } from '../ui/birdTexture';
import { RankingFlow } from '../ui/gameRanking';
import { TYPE } from '../ui/typeScale';

type Phase = 'ready' | 'playing' | 'gameOver';

export class BirdScene extends Phaser.Scene {
  private phase: Phase = 'ready';
  private flight: FlightState = createFlight(BIRD_START_Y);
  private pipesState: PipesState = createPipes();
  private scoreState: ScoreState = createScore();

  private bird!: Phaser.GameObjects.Sprite;
  private pipesGfx!: Phaser.GameObjects.Graphics;
  private scoreText!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private panel!: GameOverPanel;
  private reward!: RewardOverlay;
  private ranking!: RankingFlow;
  private readonly runs = runTicket(() => startRunOnline(GAME_BOARDS.bird.gameKey));
  private runId = 0;

  constructor() {
    super('Bird');
  }

  preload(): void {
    preloadRewards(this.load);
  }

  create(): void {
    this.drawBackground();
    ensureBirdTexture(this);

    this.pipesGfx = this.add.graphics();
    this.bird = this.add.sprite(BIRD_X, BIRD_START_Y, BIRD_TEXTURE);
    this.drawGround();

    this.scoreText = this.add
      .text(WIDTH / 2, 70, '0', birdHudStyle(TYPE.hero))
      .setOrigin(0.5)
      .setDepth(10);

    this.hint = this.add
      .text(WIDTH / 2, HEIGHT / 2 + 90, 'タップでスタート', birdHudStyle(TYPE.title))
      .setOrigin(0.5)
      .setDepth(10);

    this.panel = buildGameOverPanel(this, {
      retry: () => this.resetRun(),
      menu: () => this.scene.start('Menu'),
    });
    this.reward = buildRewardOverlay(this);

    this.input.on('pointerdown', (_pointer: Phaser.Input.Pointer, currentlyOver: unknown[]) =>
      this.tap(currentlyOver),
    );

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stopBgm();
      stopSfx();
    });

    this.resetRun();

    this.ranking = new RankingFlow(GAME_BOARDS.bird, this.panel, this.runs);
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
    this.panel.showScore(this.scoreState.value, best);
    const score = this.scoreState.value;
    const showPanel = () => {
      this.panel.setActive(true);
      const myRun = this.runId;
      void this.ranking.run(score, () => this.stillCurrent(myRun));
    };
    revealGameOver(score, this.reward, showPanel);
  }

  private tap(currentlyOver: unknown[]): void {
    unlockAudio();
    if (currentlyOver.length > 0) return;
    if (this.phase === 'ready') {
      this.phase = 'playing';
      this.flight = flap(this.flight);
      this.hint.setVisible(false);
      playSfx(FLAP);
      startBgm();
    } else if (this.phase === 'playing') {
      this.flight = flap(this.flight);
      playSfx(FLAP);
    }
  }

  private stillCurrent(myRun: number): boolean {
    return this.sys.isActive() && this.phase === 'gameOver' && this.runId === myRun;
  }

  private resetRun(): void {
    this.phase = 'ready';
    this.runId += 1;
    this.runs.next();
    this.flight = createFlight(BIRD_START_Y);
    this.pipesState = createPipes();
    this.scoreState = createScore();
    this.scoreText.setText('0');
    this.hint.setVisible(true);
    this.panel.setActive(false);
    this.bird.setPosition(BIRD_X, BIRD_START_Y).setRotation(0);
    this.drawPipes();
    this.panel.clear();
  }

  private drawPipes(): void {
    const g = this.pipesGfx;
    g.clear();
    for (const pipe of this.pipesState.pipes) {
      for (const r of rectsOf(pipe)) {
        g.fillStyle(BIRD_PIPE);
        g.fillRect(r.x, r.y, r.width, r.height);
        g.fillStyle(BIRD_PIPE_LIP);
        const lipY = r.y === 0 ? r.height - 14 : r.y;
        g.fillRect(r.x - 4, lipY, r.width + 8, 14);
      }
    }
  }

  private drawBackground(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(BIRD_SKY_TOP, BIRD_SKY_TOP, BIRD_SKY_BOTTOM, BIRD_SKY_BOTTOM, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);
  }

  private drawGround(): void {
    const g = this.add.graphics().setDepth(5);
    g.fillStyle(0xc8a45a);
    g.fillRect(0, PLAY_BOTTOM, WIDTH, GROUND_HEIGHT);
    g.fillStyle(0x7bb661);
    g.fillRect(0, PLAY_BOTTOM, WIDTH, 10);
  }
}
