import Phaser from 'phaser';

import { saveBest } from '../core/highScore';
import { BOARD, GOAL_INDEX, type LifeEvent, type Tier } from '../core/life/board';
import { createLife, type LifeState, reduce, rollRoulette } from '../core/life/state';
import { isGain, STAT_KEYS, STAT_LABELS, type StatKey, score } from '../core/life/stats';
import { HEIGHT, WIDTH } from '../gameConfig';
import { TILE_SIZE, tileCenter } from '../ui/lifeLayout';

const TEXT_STYLE = { fontFamily: '"DotGothic16", sans-serif', color: '#e8f4ff' };
const ACCENT = 0xffb347;
const ACCENT_CSS = '#ffb347';
const GAIN = '#7ddf8f';
const LOSS = '#ff8a8a';
const DIM = '#9fb4d8';

/**
 * How each tier reads on the board.
 *
 * The icon is the *only* thing a tile says: which event fires is drawn when
 * the token lands. Colour repeats what the icon already tells you rather than
 * carrying meaning of its own, so the board still reads without it.
 */
const TIER_STYLE: Record<Tier, { icon: string; stroke: number }> = {
  great: { icon: '🌟', stroke: 0x7ddf8f },
  good: { icon: '😊', stroke: 0x3f7f5c },
  bad: { icon: '😥', stroke: 0x7f4550 },
  terrible: { icon: '💀', stroke: 0xff8a8a },
};

/** How long the roulette flickers before settling on the roll. */
const SPIN_DURATION = 700;
const SPIN_TICKS = 12;
/** One square's worth of token movement. */
const HOP_DURATION = 120;

/**
 * The HUD grid above the board: six stats, three to a row.
 *
 * The first row sits where the old single 所持金 readout's top edge did —
 * safe-area clearance lives in-scene, and two rows of small text start higher
 * than one row of large text would.
 */
const STAT_COLUMNS = 3;
const STAT_COLUMN_GAP = 136;
const STAT_ROW_Y = [56, 92];
const ROULETTE_Y = 130;

/** Inset from the bottom of the canvas — safe-area clearance lives in-scene. */
const SPIN_BUTTON_Y = HEIGHT - 82;

/**
 * How many effect lines the event popup can draw.
 *
 * The lines are built once and reused, so this is a real ceiling rather than a
 * guess; `lifeBoard.test.ts` holds the pools to it.
 */
const MAX_EFFECT_LINES = 3;

/**
 * Where the token sits on a tile.
 *
 * A radius-15 circle at the tile centre overlaps the tier icon on every tile
 * it occupies. Parking it in a corner instead clears it, and funnels every
 * placement through one spot so the three call sites (create, resetRun, walk)
 * cannot drift apart.
 */
function tokenCenter(index: number): { x: number; y: number } {
  const { x, y } = tileCenter(index);
  return { x: x - TILE_SIZE / 2 + 16, y: y + TILE_SIZE / 2 - 16 };
}

/** A delta as the popup writes it: signed, so +0 never appears unsigned. */
function signed(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

export class LifeScene extends Phaser.Scene {
  private state!: LifeState;

  private token!: Phaser.GameObjects.Arc;
  private statTexts!: Record<StatKey, Phaser.GameObjects.Text>;
  private rouletteText!: Phaser.GameObjects.Text;
  private spinButton!: Phaser.GameObjects.Rectangle;
  private spinLabel!: Phaser.GameObjects.Text;

  private eventUi!: Phaser.GameObjects.Container;
  private eventIcon!: Phaser.GameObjects.Text;
  private eventLabel!: Phaser.GameObjects.Text;
  private effectTexts!: Phaser.GameObjects.Text[];
  private nextButton!: Phaser.GameObjects.Rectangle;

  private resultUi!: Phaser.GameObjects.Container;
  private resultColumns!: Phaser.GameObjects.Text[];
  private totalText!: Phaser.GameObjects.Text;
  private bestText!: Phaser.GameObjects.Text;
  private retryButton!: Phaser.GameObjects.Rectangle;
  private toMenuButton!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('Life');
  }

  create(): void {
    this.drawBackground();
    this.drawBoard();
    this.buildStatHud();

    this.rouletteText = this.add
      .text(WIDTH / 2, ROULETTE_Y, '-', { ...TEXT_STYLE, fontSize: '30px', color: ACCENT_CSS })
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

    this.buildEventUi();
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
      const style = square.tier ? TIER_STYLE[square.tier] : null;
      const endpoint = index === 0 || index === GOAL_INDEX;

      this.add
        .rectangle(x, y, TILE_SIZE, TILE_SIZE, endpoint ? 0x1d2b4d : 0x121c33, 0.92)
        .setStrokeStyle(2, style?.stroke ?? (index === GOAL_INDEX ? ACCENT : 0x2c3c63));

      if (style) {
        // No fontFamily: the emoji comes from the OS font, and naming
        // DotGothic16 here would only add a fallback hop to reach it.
        this.add.text(x, y, style.icon, { fontSize: '34px' }).setOrigin(0.5);
      } else {
        this.add
          .text(x, y, square.label, {
            ...TEXT_STYLE,
            fontSize: '13px',
            align: 'center',
            wordWrap: { width: TILE_SIZE - 12 },
          })
          .setOrigin(0.5);
      }
    });
  }

  /** The six stat readouts, three to a row, in STAT_KEYS order. */
  private buildStatHud(): void {
    const texts = {} as Record<StatKey, Phaser.GameObjects.Text>;

    STAT_KEYS.forEach((key, index) => {
      const column = index % STAT_COLUMNS;
      const x = WIDTH / 2 + (column - (STAT_COLUMNS - 1) / 2) * STAT_COLUMN_GAP;
      texts[key] = this.add
        .text(x, STAT_ROW_Y[Math.floor(index / STAT_COLUMNS)], '', {
          ...TEXT_STYLE,
          fontSize: '15px',
        })
        .setOrigin(0.5);
    });

    this.statTexts = texts;
  }

  private resetRun(): void {
    this.state = createLife(['あなた']);
    const start = tokenCenter(0);
    this.token.setPosition(start.x, start.y);
    this.rouletteText.setText('-');
    this.renderStats();
    this.setEventActive(false);
    this.setResultActive(false);
    this.setSpinActive(true);
  }

  private renderStats(): void {
    const { stats } = this.state.players[0];
    for (const key of STAT_KEYS) {
      this.statTexts[key].setText(`${STAT_LABELS[key]} ${stats[key]}`);
    }
  }

  /**
   * One turn: spin, walk, reveal.
   *
   * The button is dead for the whole sequence and comes back only once the
   * popup is dismissed, so a second tap mid-walk cannot mint a second action
   * against a state the animation has not caught up with yet.
   */
  private takeTurn(): void {
    this.setSpinActive(false);

    const roll = rollRoulette(Math.random);
    const draw = Math.random();
    this.spinRoulette(roll, () => {
      this.state = reduce(this.state, { type: 'spin', roll, draw });
      // `last` already carries the from/to this turn moved between — no need
      // to snapshot position before the reduce and re-read it after.
      const log = this.state.last;
      if (log) this.walk(log.from, log.to, () => this.reveal());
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

  /**
   * What the tile would not say.
   *
   * The HUD deliberately does not move yet: the popup is the reveal, and the
   * numbers catch up when it closes.
   */
  private reveal(): void {
    const log = this.state.last;
    if (!log?.event) {
      this.finishTurn();
      return;
    }

    const square = BOARD[log.to];
    this.eventIcon.setText(square.tier ? TIER_STYLE[square.tier].icon : '');
    this.eventLabel.setText(log.event.label);
    this.renderEffects(log.event);
    this.setEventActive(true);
  }

  private renderEffects(event: LifeEvent): void {
    const changed = STAT_KEYS.filter((key) => event.effects[key] !== undefined);

    this.effectTexts.forEach((text, line) => {
      const key = changed[line];
      if (key === undefined) {
        text.setText('').setVisible(false);
        return;
      }
      const delta = event.effects[key] ?? 0;
      text
        .setText(`${STAT_LABELS[key]} ${signed(delta)}`)
        .setColor(isGain(key, delta) ? GAIN : LOSS)
        .setVisible(true);
    });
  }

  private dismissEvent(): void {
    this.setEventActive(false);
    this.finishTurn();
  }

  private finishTurn(): void {
    this.renderStats();
    if (this.state.finished) this.showResult();
    else this.setSpinActive(true);
  }

  private showResult(): void {
    const { stats } = this.state.players[0];
    const total = score(stats);
    // Persisted the moment the run ends, not when a button is pressed.
    const best = saveBest(this.scene.key, total);

    this.resultColumns.forEach((text, column) => {
      const keys = STAT_KEYS.slice(column * 3, column * 3 + 3);
      text.setText(keys.map((key) => `${STAT_LABELS[key]} ${stats[key]}`).join('\n'));
    });
    this.totalText.setText(`総合 ${total}`);
    this.bestText.setText(`ベスト ${best}`);
    this.setResultActive(true);
  }

  private setSpinActive(active: boolean): void {
    this.spinButton.setFillStyle(active ? ACCENT : 0x3a4560);
    this.spinLabel.setColor(active ? '#06121f' : DIM);
    if (active) this.spinButton.setInteractive({ useHandCursor: true });
    else this.spinButton.disableInteractive();
  }

  private buildEventUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    const dim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, 0x06121f, 0.55);
    const panel = this.add
      .rectangle(cx, cy, WIDTH - 80, 340, 0x0b1226, 0.94)
      .setStrokeStyle(2, ACCENT);
    this.eventIcon = this.add.text(cx, cy - 118, '', { fontSize: '46px' }).setOrigin(0.5);
    this.eventLabel = this.add
      .text(cx, cy - 62, '', { ...TEXT_STYLE, fontSize: '22px', align: 'center' })
      .setOrigin(0.5);
    this.effectTexts = Array.from({ length: MAX_EFFECT_LINES }, (_, line) =>
      this.add
        .text(cx, cy - 12 + line * 32, '', { ...TEXT_STYLE, fontSize: '19px' })
        .setOrigin(0.5),
    );

    this.nextButton = this.add
      .rectangle(cx, cy + 118, 220, 52, ACCENT)
      .on('pointerdown', () => this.dismissEvent());
    const nextLabel = this.add
      .text(cx, cy + 118, 'つぎへ', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
      .setOrigin(0.5);

    this.eventUi = this.add
      .container(0, 0, [
        dim,
        panel,
        this.eventIcon,
        this.eventLabel,
        ...this.effectTexts,
        this.nextButton,
        nextLabel,
      ])
      .setDepth(20)
      .setVisible(false);
  }

  private buildResultUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    const dim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, 0x06121f, 0.55);
    const panel = this.add
      .rectangle(cx, cy, WIDTH - 80, 420, 0x0b1226, 0.94)
      .setStrokeStyle(2, ACCENT);
    const title = this.add
      .text(cx, cy - 180, 'ゴール！', { ...TEXT_STYLE, fontSize: '34px' })
      .setOrigin(0.5);

    // Two columns of three rather than one column of six: six lines plus the
    // total would run the panel past the retry button.
    this.resultColumns = [cx - 140, cx + 10].map((x) =>
      this.add
        .text(x, cy - 140, '', { ...TEXT_STYLE, fontSize: '18px', lineSpacing: 8 })
        .setOrigin(0, 0),
    );

    this.totalText = this.add
      .text(cx, cy - 20, '', { ...TEXT_STYLE, fontSize: '26px', color: ACCENT_CSS })
      .setOrigin(0.5);
    this.bestText = this.add
      .text(cx, cy + 18, '', { ...TEXT_STYLE, fontSize: '20px', color: DIM })
      .setOrigin(0.5);

    this.retryButton = this.add
      .rectangle(cx, cy + 90, 220, 56, ACCENT)
      .on('pointerdown', () => this.resetRun());
    const retryLabel = this.add
      .text(cx, cy + 90, 'もう一度', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
      .setOrigin(0.5);

    this.toMenuButton = this.add
      .rectangle(cx, cy + 160, 220, 56, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .on('pointerdown', () => this.scene.start('Menu'));
    const toMenuLabel = this.add
      .text(cx, cy + 160, 'メニューへ', { ...TEXT_STYLE, fontSize: '24px' })
      .setOrigin(0.5);

    this.resultUi = this.add
      .container(0, 0, [
        dim,
        panel,
        title,
        ...this.resultColumns,
        this.totalText,
        this.bestText,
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
  private setEventActive(active: boolean): void {
    this.eventUi.setVisible(active);
    if (active) this.nextButton.setInteractive({ useHandCursor: true });
    else this.nextButton.disableInteractive();
  }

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
