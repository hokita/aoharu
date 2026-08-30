import Phaser from 'phaser';

import { saveBest } from '../core/highScore';
import { BOARD, GOAL_INDEX } from '../core/life/board';
import { createLife, type LifeState, reduce, rollRoulette } from '../core/life/state';
import { HEIGHT, WIDTH } from '../gameConfig';
import { TILE_SIZE, tileCenter } from '../ui/lifeLayout';

const TEXT_STYLE = { fontFamily: '"DotGothic16", sans-serif', color: '#e8f4ff' };
const ACCENT = 0xffb347;
const ACCENT_CSS = '#ffb347';
const GAIN = '#7ddf8f';
const LOSS = '#ff8a8a';
const DIM = '#9fb4d8';

/** How long the roulette flickers before settling on the roll. */
const SPIN_DURATION = 700;
const SPIN_TICKS = 12;
/** One square's worth of token movement. */
const HOP_DURATION = 120;

/** Inset from the bottom of the canvas — safe-area clearance lives in-scene. */
const SPIN_BUTTON_Y = HEIGHT - 82;
const EVENT_TEXT_Y = HEIGHT - 134;

/**
 * Where the token sits on a tile.
 *
 * A radius-15 circle at the tile centre overlaps both the label (centred at
 * y-12) and the delta (centred at y+24) on every tile it occupies — not just
 * スタート, where it happened to be first noticed. Parking it in a corner
 * instead clears both, and funnels every placement through one spot so the
 * three call sites (create, resetRun, walk) cannot drift apart.
 */
function tokenCenter(index: number): { x: number; y: number } {
  const { x, y } = tileCenter(index);
  return { x: x - TILE_SIZE / 2 + 16, y: y + TILE_SIZE / 2 - 16 };
}

export class LifeScene extends Phaser.Scene {
  private state!: LifeState;

  private token!: Phaser.GameObjects.Arc;
  private moneyText!: Phaser.GameObjects.Text;
  private rouletteText!: Phaser.GameObjects.Text;
  private eventText!: Phaser.GameObjects.Text;
  private spinButton!: Phaser.GameObjects.Rectangle;
  private spinLabel!: Phaser.GameObjects.Text;
  private resultUi!: Phaser.GameObjects.Container;
  private resultText!: Phaser.GameObjects.Text;
  private retryButton!: Phaser.GameObjects.Rectangle;
  private toMenuButton!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('Life');
  }

  create(): void {
    this.drawBackground();
    this.drawBoard();

    this.moneyText = this.add
      .text(WIDTH / 2, 68, '', { ...TEXT_STYLE, fontSize: '28px' })
      .setOrigin(0.5);
    this.rouletteText = this.add
      .text(WIDTH / 2, 116, '-', { ...TEXT_STYLE, fontSize: '30px', color: ACCENT_CSS })
      .setOrigin(0.5);
    this.eventText = this.add
      .text(WIDTH / 2, EVENT_TEXT_Y, '', { ...TEXT_STYLE, fontSize: '20px', align: 'center' })
      .setOrigin(0.5);

    const start = tokenCenter(0);
    this.token = this.add
      .circle(start.x, start.y, 15, ACCENT)
      .setStrokeStyle(2, 0x06121f)
      .setDepth(10);

    this.spinButton = this.add
      .rectangle(WIDTH / 2, SPIN_BUTTON_Y, 220, 56, ACCENT)
      .on('pointerdown', () => this.takeTurn());
    this.spinLabel = this.add
      .text(WIDTH / 2, SPIN_BUTTON_Y, 'ルーレット', {
        ...TEXT_STYLE,
        fontSize: '24px',
        color: '#06121f',
      })
      .setOrigin(0.5);

    this.buildResultUi();
    // Every per-run field is set here rather than in an initializer: Phaser
    // reuses the scene instance across scene.start, so state from the last
    // visit would otherwise survive into this one.
    this.resetRun();
  }

  private drawBackground(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0x0a1430, 0x0a1430, 0x1b2b52, 0x1b2b52, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);
  }

  private drawBoard(): void {
    BOARD.forEach((square, index) => {
      const { x, y } = tileCenter(index);
      const endpoint = index === 0 || index === GOAL_INDEX;

      this.add
        .rectangle(x, y, TILE_SIZE, TILE_SIZE, endpoint ? 0x1d2b4d : 0x121c33, 0.92)
        .setStrokeStyle(2, index === GOAL_INDEX ? ACCENT : 0x2c3c63);

      this.add
        .text(x, y - 12, square.label, {
          ...TEXT_STYLE,
          fontSize: '12px',
          align: 'center',
          wordWrap: { width: TILE_SIZE - 12 },
        })
        .setOrigin(0.5);

      if (square.money !== 0) {
        const sign = square.money > 0 ? '+' : '';
        this.add
          .text(x, y + 24, `${sign}${square.money}`, {
            ...TEXT_STYLE,
            fontSize: '13px',
            color: square.money > 0 ? GAIN : LOSS,
          })
          .setOrigin(0.5);
      }
    });
  }

  private resetRun(): void {
    this.state = createLife(['あなた']);
    const start = tokenCenter(0);
    this.token.setPosition(start.x, start.y);
    this.rouletteText.setText('-');
    this.eventText.setText('');
    this.renderMoney();
    this.setResultActive(false);
    this.setSpinActive(true);
  }

  private renderMoney(): void {
    this.moneyText.setText(`所持金 ${this.state.players[0].money}万円`);
  }

  /**
   * One turn: spin, walk, resolve.
   *
   * The button is dead for the whole sequence and comes back only at the end,
   * so a second tap mid-walk cannot mint a second action against a state the
   * animation has not caught up with yet.
   */
  private takeTurn(): void {
    this.setSpinActive(false);
    this.eventText.setText('');

    const roll = rollRoulette(Math.random);
    this.spinRoulette(roll, () => {
      this.state = reduce(this.state, { type: 'spin', roll });
      // `last` already carries the from/to this turn moved between — no need
      // to snapshot position before the reduce and re-read it after.
      const log = this.state.last;
      if (log) this.walk(log.from, log.to, () => this.resolve());
    });
  }

  /** Flickers through numbers, then settles on `roll` and calls `done`. */
  private spinRoulette(roll: number, done: () => void): void {
    let tick = 0;
    this.time.addEvent({
      delay: SPIN_DURATION / SPIN_TICKS,
      repeat: SPIN_TICKS - 1,
      callback: () => {
        tick += 1;
        const last = tick === SPIN_TICKS;
        // The flicker is decoration, not the roll: the real one was minted
        // before this started, so the player cannot land on a different
        // number than the state already moved to.
        this.rouletteText.setText(String(last ? roll : rollRoulette(Math.random)));
        if (last) done();
      },
    });
  }

  /** Hops the token one square at a time from `from` to `to`. */
  private walk(from: number, to: number, done: () => void): void {
    if (to === from) {
      done();
      return;
    }
    let at = from;
    const hop = (): void => {
      at += 1;
      const { x, y } = tokenCenter(at);
      this.tweens.add({
        targets: this.token,
        x,
        y,
        duration: HOP_DURATION,
        ease: 'Sine.easeInOut',
        onComplete: () => (at < to ? hop() : done()),
      });
    };
    hop();
  }

  private resolve(): void {
    const log = this.state.last;
    if (log) {
      const sign = log.money > 0 ? '+' : '';
      this.eventText
        .setText(log.money === 0 ? log.label : `${log.label}  ${sign}${log.money}万円`)
        .setColor(log.money > 0 ? GAIN : log.money < 0 ? LOSS : '#e8f4ff');
    }
    this.renderMoney();

    if (this.state.finished) this.showResult();
    else this.setSpinActive(true);
  }

  private showResult(): void {
    const money = this.state.players[0].money;
    // Persisted the moment the run ends, not when a button is pressed.
    const best = saveBest(this.scene.key, money);
    this.resultText.setText(`所持金 ${money}万円\nベスト ${best}万円`);
    this.setResultActive(true);
  }

  private setSpinActive(active: boolean): void {
    this.spinButton.setFillStyle(active ? ACCENT : 0x3a4560);
    this.spinLabel.setColor(active ? '#06121f' : DIM);
    if (active) this.spinButton.setInteractive({ useHandCursor: true });
    else this.spinButton.disableInteractive();
  }

  private buildResultUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    const dim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, 0x06121f, 0.55);
    const panel = this.add
      .rectangle(cx, cy, WIDTH - 80, 320, 0x0b1226, 0.94)
      .setStrokeStyle(2, ACCENT);
    const title = this.add
      .text(cx, cy - 110, 'ゴール！', { ...TEXT_STYLE, fontSize: '34px' })
      .setOrigin(0.5);
    this.resultText = this.add
      .text(cx, cy - 40, '', {
        ...TEXT_STYLE,
        fontSize: '22px',
        align: 'center',
        lineSpacing: 10,
      })
      .setOrigin(0.5);

    this.retryButton = this.add
      .rectangle(cx, cy + 50, 220, 56, ACCENT)
      .on('pointerdown', () => this.resetRun());
    const retryLabel = this.add
      .text(cx, cy + 50, 'もう一度', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
      .setOrigin(0.5);

    this.toMenuButton = this.add
      .rectangle(cx, cy + 120, 220, 56, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .on('pointerdown', () => this.scene.start('Menu'));
    const toMenuLabel = this.add
      .text(cx, cy + 120, 'メニューへ', { ...TEXT_STYLE, fontSize: '24px' })
      .setOrigin(0.5);

    this.resultUi = this.add
      .container(0, 0, [
        dim,
        panel,
        title,
        this.resultText,
        this.retryButton,
        retryLabel,
        this.toMenuButton,
        toMenuLabel,
      ])
      .setDepth(20)
      .setVisible(false);
  }

  // Visibility alone is not enough: a hidden container's interactive children
  // still land in the pointer hit-test, which would leave dead zones over the
  // board and swallow taps on ルーレット. Same reason as
  // BirdScene.setGameOverUiActive.
  private setResultActive(active: boolean): void {
    this.resultUi.setVisible(active);
    if (active) {
      this.retryButton.setInteractive({ useHandCursor: true });
      this.toMenuButton.setInteractive({ useHandCursor: true });
    } else {
      this.retryButton.disableInteractive();
      this.toMenuButton.disableInteractive();
    }
  }
}
