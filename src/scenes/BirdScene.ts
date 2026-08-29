import Phaser from 'phaser';

import { intersects, type Rect } from '../core/collision';
import { playSfx, startBgm, stopBgm } from '../audio/player';
import { FLAP, GAME_OVER, SCORE } from '../audio/sfx';
import { createFlight, flap, step as flightStep, tiltOf, type FlightState } from '../core/flight';
import { saveBest } from '../core/highScore';
import {
  BIRD_GAME_KEY,
  glyphsOf,
  highlightIndexOf,
  qualifies,
  type Entry,
} from '../core/leaderboard';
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
import { fetchTop, submitScoreOnline } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { BIRD_TEXTURE, ensureBirdTexture } from '../ui/birdTexture';
import { ensureGlyphs } from '../ui/fontReady';
import { promptName } from '../ui/nameInput';

type Phase = 'ready' | 'playing' | 'gameOver';

const TEXT_STYLE = { fontFamily: '"DotGothic16", sans-serif', color: '#e8f4ff' };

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
  private topPromise!: Promise<Entry[]>;
  // Each game-over is one episode. Async continuations captured mid-flight
  // must not touch the panel (or open a prompt) after a retry started a new
  // one — phase alone cannot tell two consecutive game-overs apart.
  private runId = 0;

  constructor() {
    super('Bird');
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

    this.input.on('pointerdown', (_pointer: Phaser.Input.Pointer, currentlyOver: unknown[]) => {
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
      // gameOver: only the two buttons act — no tap-anywhere restart.
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, stopBgm);

    this.resetRun();

    this.armBoardFetch();
  }

  /**
   * Starts the fetch whose result the next game over will show.
   *
   * Re-armed after a failure: the promise is cached for the scene's lifetime,
   * so without this one flaky request would leave every later game over
   * reading the same rejection until the player went out to the menu.
   */
  private armBoardFetch(): void {
    this.topPromise = fetchTop(BIRD_GAME_KEY);
    // Swallow here; runRankingFlow awaits and handles the real failure. Without
    // this, a fetch that fails before game over is an unhandled rejection.
    this.topPromise.catch(() => {});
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
    const best = saveBest(this.scene.key, this.scoreState.value); // persist immediately, not on button press
    this.finalScoreText.setText(`スコア: ${this.scoreState.value}　ベスト: ${best}`);
    this.setGameOverUiActive(true);
    void this.runRankingFlow(this.scoreState.value);
  }

  // True while `myRun` is still the current episode: the scene is active,
  // still in game over, and no retry has started a newer episode since.
  private stillCurrent(myRun: number): boolean {
    return this.sys.isActive() && this.phase === 'gameOver' && this.runId === myRun;
  }

  private async runRankingFlow(score: number): Promise<void> {
    const myRun = this.runId;
    const pending = this.topPromise;
    let entries: Entry[];
    try {
      entries = await pending;
    } catch {
      if (this.stillCurrent(myRun)) {
        this.rankingStatus.setText('ランキングを取得できませんでした');
      }
      // Re-arm so もう一度 gets a fresh attempt rather than this rejection —
      // but only if nothing newer has taken its place. A late failure from an
      // earlier visit must not discard the fetch the current one is using.
      if (this.topPromise === pending) this.armBoardFetch();
      return;
    }
    // The player may have already tapped もう一度 or left the scene while the
    // fetch was in flight — never touch the panel (or prompt) if so.
    if (!this.stillCurrent(myRun)) return;

    await ensureGlyphs(glyphsOf(entries));
    if (!this.stillCurrent(myRun)) return;

    this.renderRanking(entries);
    if (!qualifies(entries, score)) return;

    const name = await promptName();
    if (name === null || !this.stillCurrent(myRun)) return;

    try {
      const result = await submitScoreOnline(BIRD_GAME_KEY, score, name);
      // Guard before caching: a newer episode may already have replaced
      // topPromise with its own fetch, which is fresher than this response.
      if (!this.stillCurrent(myRun)) return;
      this.topPromise = Promise.resolve(result.entries);
      await ensureGlyphs(glyphsOf(result.entries));
      if (!this.stillCurrent(myRun)) return;
      this.renderRanking(result.entries, result.qualified ? { name, score } : undefined);
    } catch {
      if (this.stillCurrent(myRun)) {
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
    this.rankingRows.forEach((row, i) => row.setText(`${i + 1}  ---`).setColor('#9fb4d8'));
    this.rankingStatus.setText('');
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
