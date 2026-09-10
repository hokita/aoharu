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
  qualifies,
} from '../core/leaderboard';
import {
  createPipes,
  type PipesState,
  passedPipe,
  step as pipesStep,
  rectsOf,
} from '../core/pipes';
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
import { fetchTop, submitScoreOnline } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { BIRD_TEXTURE, ensureBirdTexture } from '../ui/birdTexture';
import { ensureGlyphs } from '../ui/fontReady';
import { promptName } from '../ui/nameInput';

type Phase = 'ready' | 'playing' | 'gameOver';

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: '#e8f4ff' };

const REWARD_KEY = 'reward';
const REWARD_URL = 'reward.webp';
const SUPER_REWARD_KEY = 'reward80';
const SUPER_REWARD_URL = 'reward80.webp';
export const REWARD_MESSAGE = 'Thank you for playing\u2661';
/** Just below centre: off the middle of the artwork, clear of the button. */
export const REWARD_MESSAGE_Y = HEIGHT / 2 + 130;
export const REWARD_DISMISS_LABEL = 'とじる';
export const REWARD_PROMPT_LABEL = 'スペシャル画像を表示';
/** How far the message's scrim reaches above and below it. */
const REWARD_SCRIM_FADE = 110;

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
  // Each game-over is one episode. Async continuations captured mid-flight
  // must not touch the panel (or open a prompt) after a retry started a new
  // one — phase alone cannot tell two consecutive game-overs apart.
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
      // Before the guard, not after: any tap is the gesture that opens the
      // output, and nothing in audio/player builds a context without one.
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
      // gameOver: only the two buttons act — no tap-anywhere restart.
    });

    // Both outputs: 落ちる's cue outlives the tap on メニューへ that can
    // follow it, and would play on over the menu.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stopBgm();
      stopSfx();
    });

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
    const score = this.scoreState.value;
    const showPanel = () => {
      this.setGameOverUiActive(true);
      void this.runRankingFlow(score);
    };
    // The ranking flow can open a DOM name prompt; starting it under either
    // of these would pop that dialog over what the player just earned.
    const earned = rewardTextureFor(score);
    if (earned) this.showRewardPrompt(() => this.showReward(earned, showPanel));
    else showPanel();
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

  /**
   * The reward picture, shown once a run clears REWARD_SCORE pipes.
   *
   * Built up front like the game-over panel rather than on demand: the run
   * that earns it ends inside update(), and composing a full-screen image
   * there would hitch the frame the crash lands on.
   */
  private buildRewardUi(): void {
    // Backing colour only — never interactive. This game is played by
    // tapping the screen, so a full-screen dismiss target would close the
    // picture on the same tap-spam that ended the run.
    this.rewardBackdrop = this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x06121f);

    const layers: Phaser.GameObjects.GameObject[] = [this.rewardBackdrop];

    // Guarded like the menu artwork: a failed load leaves the message on the
    // backdrop rather than Phaser's missing-texture checkerboard.
    const initialKey = availableRewardTexture(REWARD_KEY, (k) => this.textures.exists(k));
    if (initialKey) {
      const art = this.add.image(WIDTH / 2, HEIGHT / 2, initialKey);
      // The asset keeps its own aspect ratio, so cover-fit instead of
      // stretching to the canvas; the canvas clips what hangs over the sides.
      art.setScale(Math.max(WIDTH / art.width, HEIGHT / art.height));
      this.rewardArt = art;
      layers.push(art);
    }

    // The message sits on the centre line, over the brightest part of the
    // artwork, so it carries its own band of shade: opaque where the text is
    // and fading to nothing at both edges, which keeps the picture readable.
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

    // Deliberately the same size and shape as the game-over buttons: the
    // only way off this screen should look like the buttons that follow it.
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

  /**
   * The dialog that offers the reward picture.
   *
   * The picture never appears on its own: the run that earns it ends in a
   * crash the player did not choose, and cutting straight to full-screen
   * artwork from that would feel like the game moved without them.
   */
  private buildRewardPromptUi(): void {
    const cy = HEIGHT / 2;

    // Dims the wreck behind the dialog. Not interactive, for the same reason
    // the picture's backdrop is not: stray taps must not answer for the player.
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

  /** Offers the reward picture; `onAccept` runs when the player asks for it. */
  private showRewardPrompt(onAccept: () => void): void {
    this.rewardPromptUi.setVisible(true);
    this.rewardPromptButton.setInteractive({ useHandCursor: true });
    this.rewardPromptButton.once('pointerdown', () => {
      // Closed before handing over, or the dialog would show through the
      // artwork it just opened — both containers sit at the same depth.
      this.rewardPromptUi.setVisible(false);
      this.rewardPromptButton.disableInteractive();
      onAccept();
    });
  }

  /**
   * Points the overlay's artwork at the picture a run earned. The base
   * picture stands in when the rarer asset failed to load, for the same
   * reason the artwork itself is optional: never the missing-texture
   * checkerboard.
   */
  private setRewardArt(key: string): void {
    if (!this.rewardArt) return;
    const shown = availableRewardTexture(key, (k) => this.textures.exists(k));
    if (shown) this.rewardArt.setTexture(shown);
    // The two pictures need not share dimensions; refit after every swap.
    this.rewardArt.setScale(Math.max(WIDTH / this.rewardArt.width, HEIGHT / this.rewardArt.height));
  }

  /**
   * Shows the reward picture; `onDismiss` runs when its button is pressed.
   *
   * The button is the only way out, so the picture stays up until the player
   * is actually done looking at it.
   */
  private showReward(key: string, onDismiss: () => void): void {
    this.setRewardArt(key);
    this.rewardUi.setVisible(true);
    this.rewardButton.setInteractive({ useHandCursor: true });
    this.rewardButton.once('pointerdown', () => {
      this.rewardUi.setVisible(false);
      // Visibility alone would leave a dead tap zone over the game-over
      // panel's もう一度 button: hidden children still land in the hit-test.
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
