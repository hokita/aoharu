import Phaser from 'phaser';

import {
  CARD,
  DIE_LAND,
  EXAM_FAIL,
  EXAM_PASS,
  GOAL_FANFARE,
  HOP,
  LAND,
  PAYDAY,
  RESULT_FANFARE,
  SHIELD,
  THROW,
  TICK,
  TIER_STINGER,
} from '../audio/lifeSfx';
import { lifeBgmLoop, lifeThemeForStage } from '../audio/music';
import { audioReady, playSfx, startBgm, stopBgm, stopSfx, unlockAudio } from '../audio/player';
import type { ToneSpec } from '../audio/sfx';
import { getClientId } from '../core/clientId';
import { saveBest } from '../core/highScore';
import { awardBadge } from '../core/life/awards';
import {
  GOAL_INDEX,
  type LifeEvent,
  REST_STRESS_MIN,
  STAGE_LENGTH,
  STAGE_NAMES,
  STAGES,
  STALLED_SUFFIX,
  STRESS_LIMIT,
  type Tier,
} from '../core/life/board';
import { type CardKind, cardById, handOf } from '../core/life/cards';
import {
  EXAM_SUFFIX,
  EXAM_THROW_LABEL,
  EXAM_TITLE,
  examBarLine,
  examBarText,
  examRollText,
  FAILED_TEXT,
  PASSED_TEXT,
  UNIVERSITY_STAGE,
} from '../core/life/exam';
import {
  BECAME_SUFFIX,
  CHOOSE_TITLE,
  CHOOSING_SUFFIX,
  canChoose,
  JOBS,
  jobById,
  requirementText,
} from '../core/life/jobs';
import { childrenOf, familyBadge, partnerOf } from '../core/life/romance';
import {
  applyAdvance,
  applyBuy,
  applyChoose,
  applyExam,
  applyPlay,
  applyRest,
  applySpin,
  canAdvance,
  canRestNow,
  canUseCards,
  createRoom,
  isMyTurn,
  isRenderable,
  mustChooseJob,
  mustExamNow,
  playerIndexOf,
  type Room,
  rankPlayers,
  resetRoom,
  SEAT_COUNT,
  seatOfPlayer,
} from '../core/life/room';
import {
  type LifeState,
  mustChoose,
  ROULETTE_MAX,
  revealStep,
  rollRoulette,
  type TurnLog,
} from '../core/life/state';
import {
  isGain,
  STAT_KEYS,
  STAT_LABELS,
  type StatKey,
  type Stats,
  statLines,
} from '../core/life/stats';
import { commitRoom, subscribeRoom } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { ensureGlyphs, repaintText } from '../ui/fontReady';
import { handPanel, targetOptions } from '../ui/lifeCards';
import {
  addPressEffect,
  BUTTON_LABEL_CSS,
  type Button,
  buttonTexture,
  DAY_INK,
  DAY_INK_CSS,
  DIM_ALPHA,
  DIM_FLOAT_CSS,
  DIM_INK_CSS,
  drawBackdrop,
  FLOAT_STROKE_CSS,
  fitFontSize,
  floatStrokeWidth,
  makeButton,
  popIn,
  restOverlay,
} from '../ui/lifeChrome';
import { canThrow, type SpinMode, spinControl, TUMBLE_FLOOR_MS, throwPose } from '../ui/lifeDice';
import {
  boardButtons,
  dealtTier,
  eventCue,
  eventPanel,
  luckDowngraded,
  othersLine,
  STRESS_NOTE,
  signed,
  type TapPhase,
  turnKind,
} from '../ui/lifeEvent';
import {
  FEET_UNITS,
  HEAD_CENTER_UNITS,
  PAWN_HEIGHT,
  PAWN_ORIGIN_X,
  PAWN_ORIGIN_Y,
  PAWN_SCALE,
  tileAngle,
  tileCenter,
  tokenCenter,
} from '../ui/lifeLayout';
import { countUpTotal, type ResultRow, resultRowText } from '../ui/lifeResult';
import { tableStalled } from '../ui/lifeStall';
import {
  badgeTexture,
  CONFETTI_TEXTURE,
  cssColor,
  ensureLifeTextures,
  ensureRoundedRect,
  PAWN_TEXTURES,
  SPARK_TEXTURE,
  SPINNER_TEXTURE,
  STAR_TEXTURE,
  tileTexture,
  YOU_RING_ENDPOINT_SCALE,
  YOU_RING_TEXTURES,
} from '../ui/lifeTextures';
import {
  CARD_THEME,
  dieIcon,
  HEART_THEME,
  LIFE_ICON_FILES,
  MEDAL_ICON,
  PAYDAY_THEME,
  RANK_MEDAL_TINTS,
  STAT_ICONS,
  TIER_THEME,
} from '../ui/lifeTheme';
import { PLAYER_COLORS, PLAYER_TEXT_CSS } from '../ui/playerColors';

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: DAY_INK_CSS };
const ACCENT = 0xffb347;
export const ACCENT_CSS = '#ffb347';
export const ACCENT_TEXT_CSS = '#a36000';
export const GAIN = '#317a53';
export const LOSS = '#b24a3f';
const DIM = DIM_INK_CSS;
const PANEL_FILL = 0xffffff;
export const PANEL_ALPHA = 0.96;
export const DIM_COLOR = 0x06121f;
export const CARD_STRESS_WARN_HEX = 0xcc4242;
export const CARD_STRESS_WARN = cssColor(CARD_STRESS_WARN_HEX);

const ICON_TEXTURE_SIZE = 96;
export const DIE_SIZE = 72;
const DIE_SCALE = DIE_SIZE / ICON_TEXTURE_SIZE;
export const DIE_X = 210;
export const DIE_Y = 430;
const DIE_SHADOW_ALPHA = 0.35;
export const DIE_SHADOW_DROP = DIE_SIZE / 2 + 8 + 9;
const THROW_HEIGHT = 130;
const THROW_DURATION = 620;
const TUMBLE_TICK = 90;
const PRE_THROW_TUMBLE = TUMBLE_FLOOR_MS;
const THROW_HOLD = 380;
const STALL_TICK = 1000;
const HOP_DURATION = 120;

const YOU_RING_DIM = 0.45;
const YOU_RING_PULSE = 780;

const RIBBON_WIDTH = 54;
const RIBBON_ALPHA = 0.38;

const COMMIT_STALLED_MS = 6000;

const SPINNER_TURN = 900;

const WORDMARK_X = 20;
const WORDMARK_Y = 30;

const STAGE_BANNER_Y = 66;
const STAGE_BANNER_WIDTH = 200;
const STAGE_BANNER_HEIGHT = 32;
const STAGE_UNDERLINE_HEIGHT = 4;
const STAGE_UNDERLINE_FILL = 0xef6f8e;

const TURN_BANNER_Y = 122;
const TURN_BANNER_WIDTH = 260;
const TURN_BANNER_HEIGHT = 56;
const PORTRAIT_RADIUS = 19;
const PORTRAIT_X = WIDTH / 2 - TURN_BANNER_WIDTH / 2 + 16 + PORTRAIT_RADIUS;
const PORTRAIT_Y = TURN_BANNER_Y;
const PORTRAIT_SCALE = 1.4;
const PORTRAIT_RING_WIDTH = 3;
const TURN_TEXT_X =
  (PORTRAIT_X + PORTRAIT_RADIUS + 12 + (WIDTH / 2 + TURN_BANNER_WIDTH / 2 - 16)) / 2;

const STAGE_SPLASH_HOLD = 900;
const STAGE_RETURN_DURATION = 300;

const SHIELD_SPLASH = 'おまもりはつどう';
const CARD_DRAWN_PREFIX = 'カードをひいた\n';
const HAND_FULL_SPLASH = 'てもちがいっぱい';
const CARD_USED_SUFFIX = 'をつかった';
const CARD_TARGET_ARROW = '→ ';
const PAID_SPLASH_SUFFIX = 'に\nきゅうりょう';
const REST_SPLASH_SUFFIX = 'はひとやすみ';
const CEREMONY_GAP = 700;
const CEREMONY_DRUMROLL = 1200;
const CEREMONY_COUNT_UP = 520;
const CEREMONY_FADE = 220;
const CONFETTI_HOLD = 1600;
const RESULT_ROW_SIZE = 20;
const RESULT_ROW_MIN_SIZE = 10;
const RESULT_MEDAL_X = -150;
const RESULT_MEDAL_SIZE = 24;
const RESULT_MEDAL_GAP = 8;
const RESULT_ROW_WIDTH = 2 * (-(RESULT_MEDAL_X + RESULT_MEDAL_SIZE / 2) - RESULT_MEDAL_GAP);

const CARD_X = 210;
export const CARD_Y = 715;
const CARD_WIDTH = 380;
export const CARD_HEIGHT = 120;
const STAT_COLUMNS = 3;
const STAT_COLUMN_GAP = 126;
const STAT_ROW_Y = [684, 739];
const CARD_HINT_Y = 764;
const STRESS_BAR_WIDTH = 38;
const STRESS_BAR_HEIGHT = 6;
const STAT_DISC_TINTS: Record<StatKey, number> = {
  money: 0xf0b429,
  smart: 0x5b9bd8,
  beauty: 0xf07aa0,
  art: 0xc08457,
  sport: 0x5aab7a,
  stress: 0x8a93b8,
};
const DISC_TINT_ALPHA = 0.16;

export const SPIN_BUTTON_Y = 824;
const SPIN_BUTTON_X = 120;
const SPIN_BUTTON_WIDTH = 200;
const CARDS_BUTTON_X = 270;
const REST_BUTTON_X = 360;
const SMALL_BUTTON_WIDTH = 80;
export const TURN_BUTTON_HEIGHT = 62;

const PAUSE_BUTTON_X = 386;
const PAUSE_BUTTON_Y = 58;
const PAUSE_BUTTON_SIZE = 44;
const PAUSE_BAR_WIDTH = 5;
const PAUSE_BAR_HEIGHT = 16;
const PAUSE_BAR_GAP = 7;
const PAUSE_BAR_FILL = DAY_INK;

const STATUS_ROW_HEIGHT = 76;

const HAND_ROW_HEIGHT = 60;
const HAND_ROW_TOP = -100;
const HAND_SHOP_Y = 100;

const GRID_COLUMNS = 2;
const GRID_LABEL_X = [-150, 10];
const GRID_DELTA_X = [-10, 150];
const GRID_ROW_Y = [-16, 14, 44];

export class LifeScene extends Phaser.Scene {
  private room: Room = createRoom();
  private clientId = '';
  private unsubscribe: (() => void) | null = null;
  private state: LifeState | null = null;
  private pending: LifeState[] = [];
  private animating = false;
  private rendered = false;
  private halted = false;
  private leaving = false;
  private generation = 0;
  private commitAttempt = 0;

  private bgmWanted = true;
  private bgmTheme = -1;

  private tokens!: Phaser.GameObjects.Image[];
  private youRing!: Phaser.GameObjects.Image;
  private backdropLayer!: Phaser.GameObjects.Container;
  private boardLayer!: Phaser.GameObjects.Container;
  private drawnStage = -1;
  private stageText!: Phaser.GameObjects.Text;
  private statTexts!: Record<StatKey, Phaser.GameObjects.Text>;
  private stressBarFill!: Phaser.GameObjects.Rectangle;
  private turnText!: Phaser.GameObjects.Text;
  private turnPortrait!: Phaser.GameObjects.Image;
  private turnPortraitRing!: Phaser.GameObjects.Arc;
  private die!: Phaser.GameObjects.Image;
  private dieShadow!: Phaser.GameObjects.Ellipse;
  private seenVersion = -1;
  private roomChangedAt = 0;
  private stalled = false;
  private stallTicker: Phaser.Time.TimerEvent | null = null;

  private tumbling = false;
  private tumbleArmedAt = 0;
  private tumbleTicker: Phaser.Time.TimerEvent | null = null;
  private spinButton!: Phaser.GameObjects.Image;
  private spinLabel!: Phaser.GameObjects.Text;
  private boardResetButton!: Phaser.GameObjects.Image;

  private pauseUi!: Phaser.GameObjects.Container;
  private pauseInner!: Phaser.GameObjects.Container;
  private pauseDim!: Phaser.GameObjects.Rectangle;
  private pauseMenuButton!: Phaser.GameObjects.Image;
  private closePauseButton!: Phaser.GameObjects.Image;

  private eventUi!: Phaser.GameObjects.Container;
  private eventInner!: Phaser.GameObjects.Container;
  private eventDim!: Phaser.GameObjects.Rectangle;
  private eventBand!: Phaser.GameObjects.Image;
  private eventOwner!: Phaser.GameObjects.Text;
  private eventIcon!: Phaser.GameObjects.Image;
  private eventLabel!: Phaser.GameObjects.Text;
  private stressNote!: Phaser.GameObjects.Text;
  private statCells!: { value: Phaser.GameObjects.Text; delta: Phaser.GameObjects.Text }[];
  private eventOthers!: Phaser.GameObjects.Text;
  private nextButton!: Phaser.GameObjects.Image;
  private eventSpinner!: Phaser.GameObjects.Image;
  private nextLabel!: Phaser.GameObjects.Text;
  private starBurst!: Phaser.GameObjects.Particles.ParticleEmitter;
  private puffBurst!: Phaser.GameObjects.Particles.ParticleEmitter;

  private statusUi!: Phaser.GameObjects.Container;
  private statusInner!: Phaser.GameObjects.Container;
  private statusDim!: Phaser.GameObjects.Rectangle;
  private statusRows!: {
    pawn: Phaser.GameObjects.Image;
    name: Phaser.GameObjects.Text;
    job: Phaser.GameObjects.Text;
    lines: Phaser.GameObjects.Text[];
  }[];
  private statusButton!: Phaser.GameObjects.Image;
  private closeStatusButton!: Phaser.GameObjects.Image;

  private cardsButton!: Phaser.GameObjects.Image;
  private cardsLabel!: Phaser.GameObjects.Text;
  private cardsCount!: Phaser.GameObjects.Text;

  private restButton!: Phaser.GameObjects.Image;
  private restLabel!: Phaser.GameObjects.Text;

  private handUi!: Phaser.GameObjects.Container;
  private handInner!: Phaser.GameObjects.Container;
  private handDim!: Phaser.GameObjects.Rectangle;
  private handTitle!: Phaser.GameObjects.Text;
  private handRows!: Phaser.GameObjects.Container;
  private handButtons: Phaser.GameObjects.Image[] = [];
  private closeHandButton!: Phaser.GameObjects.Image;
  private closeHandLabel!: Phaser.GameObjects.Text;
  private handMode: 'hand' | 'target' | 'face' = 'hand';
  private pendingCard: string | null = null;

  private jobUi!: Phaser.GameObjects.Container;
  private jobInner!: Phaser.GameObjects.Container;
  private jobDim!: Phaser.GameObjects.Rectangle;
  private jobRows!: {
    button: Phaser.GameObjects.Image;
    label: Phaser.GameObjects.Text;
    requirement: Phaser.GameObjects.Text;
  }[];

  private examUi!: Phaser.GameObjects.Container;
  private examInner!: Phaser.GameObjects.Container;
  private examDim!: Phaser.GameObjects.Rectangle;
  private examBar!: Phaser.GameObjects.Text;
  private examButton!: Phaser.GameObjects.Image;

  private resultUi!: Phaser.GameObjects.Container;
  private resultInner!: Phaser.GameObjects.Container;
  private resultDim!: Phaser.GameObjects.Rectangle;
  private resultRows!: Phaser.GameObjects.Text[];
  private resultMedals!: Phaser.GameObjects.Image[];
  private bestText!: Phaser.GameObjects.Text;
  private resetButton!: Phaser.GameObjects.Image;
  private toMenuButton!: Phaser.GameObjects.Image;
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter;
  private ceremonyTimers: Phaser.Time.TimerEvent[] = [];
  private ceremonyTweens: Phaser.Tweens.Tween[] = [];
  private ceremonyRows: { row: number; entry: ResultRow }[] = [];
  private confettiStop: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super('Life');
  }

  preload(): void {
    for (const [key, file] of Object.entries(LIFE_ICON_FILES)) {
      if (!this.textures.exists(key)) {
        this.load.svg(key, file, { width: ICON_TEXTURE_SIZE, height: ICON_TEXTURE_SIZE });
      }
    }
  }

  create(): void {
    this.clientId = getClientId();
    this.room = createRoom();
    this.state = null;
    this.pending = [];
    this.animating = false;
    this.rendered = false;
    this.halted = false;
    this.leaving = false;
    this.tumbling = false;
    this.seenVersion = -1;
    this.roomChangedAt = this.time.now;
    this.stalled = false;
    this.stallTicker = null;
    this.bgmWanted = true;
    this.bgmTheme = -1;
    this.tumbleTicker = null;
    this.handMode = 'hand';
    this.pendingCard = null;
    this.handButtons = [];
    this.drawnStage = -1;
    this.generation += 1;

    ensureLifeTextures(this);
    this.backdropLayer = this.add.container(0, 0);
    this.drawBoardChrome();
    this.boardLayer = this.add.container(0, 0);
    this.paintStage(0);
    this.buildHeader();
    this.buildStatCard();

    this.dieShadow = this.add
      .ellipse(DIE_X, DIE_Y + DIE_SIZE / 2 + 8, 64, 18, 0x000000, DIE_SHADOW_ALPHA)
      .setDepth(15)
      .setVisible(false);
    this.die = this.add
      .image(DIE_X, DIE_Y, 'life-icon-die-cube-blank')
      .setScale(DIE_SCALE)
      .setDepth(15)
      .setVisible(false);

    this.youRing = this.add
      .image(tileCenter(0).x, tileCenter(0).y, YOU_RING_TEXTURES[0])
      .setDepth(9)
      .setVisible(false);
    this.tweens.add({
      targets: this.youRing,
      alpha: YOU_RING_DIM,
      duration: YOU_RING_PULSE,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const start = tokenCenter(0, 0);
    this.tokens = Array.from({ length: SEAT_COUNT }, () =>
      this.add
        .image(start.x, start.y, PAWN_TEXTURES[0])
        .setOrigin(PAWN_ORIGIN_X, PAWN_ORIGIN_Y)
        .setDepth(10)
        .setVisible(false),
    );

    const spin = makeButton(
      this,
      SPIN_BUTTON_X,
      SPIN_BUTTON_Y,
      SPIN_BUTTON_WIDTH,
      TURN_BUTTON_HEIGHT,
      'サイコロを振る',
      'primary',
      18,
    );
    this.spinButton = spin.image.on('pointerdown', () => this.onSpinPressed());
    this.spinLabel = spin.label;

    const cards = makeButton(
      this,
      CARDS_BUTTON_X,
      SPIN_BUTTON_Y,
      SMALL_BUTTON_WIDTH,
      TURN_BUTTON_HEIGHT,
      'カード',
      'ghost',
      16,
    );
    this.cardsButton = cards.image.setVisible(false).on('pointerdown', () => this.onCardsPressed());
    this.cardsLabel = cards.label.setY(SPIN_BUTTON_Y - 12).setVisible(false);
    this.cardsCount = this.add
      .text(CARDS_BUTTON_X, SPIN_BUTTON_Y + 14, '', {
        ...TEXT_STYLE,
        fontSize: '12px',
        color: DIM,
      })
      .setOrigin(0.5)
      .setVisible(false);
    addPressEffect(this, cards);

    const breather = makeButton(
      this,
      REST_BUTTON_X,
      SPIN_BUTTON_Y,
      SMALL_BUTTON_WIDTH,
      TURN_BUTTON_HEIGHT,
      'やすむ',
      'rest',
      16,
    );
    this.restButton = breather.image
      .setVisible(false)
      .on('pointerdown', () => this.onRestPressed());
    this.restLabel = breather.label.setVisible(false);
    addPressEffect(this, breather);

    this.buildEventUi();
    this.buildResultUi();
    this.buildStatusUi();
    this.buildJobUi();
    this.buildExamUi();
    this.buildHandUi();
    this.buildPauseUi();
    this.setSpinMode('disabled');

    this.unsubscribe = subscribeRoom(
      (room) => this.onRoom(room),
      () => this.onError(),
    );
    this.input.on('pointerdown', () => this.onPointerDown());

    this.stallTicker = this.time.addEvent({
      delay: STALL_TICK,
      loop: true,
      callback: () => this.refreshStall(),
    });

    this.events.once('shutdown', () => {
      this.unsubscribe?.();
      this.unsubscribe = null;
      this.stallTicker?.remove();
      this.stallTicker = null;
      stopBgm();
      stopSfx();
    });
  }

  private cue(tones: ToneSpec[]): void {
    if (this.halted) return;
    playSfx(tones);
  }

  private onPointerDown(): void {
    unlockAudio();
    this.syncBgm(this.state?.stage ?? 0);
  }

  private syncBgm(stage: number): void {
    if (this.halted || !this.bgmWanted || !audioReady()) return;
    const theme = lifeThemeForStage(stage);
    if (theme === this.bgmTheme) return;
    this.bgmTheme = theme;
    stopBgm();
    startBgm(lifeBgmLoop(stage));
  }

  private hushAudio(): void {
    stopSfx();
    this.bgmTheme = -1;
    stopBgm();
  }

  private silenceBgm(): void {
    this.bgmWanted = false;
    this.bgmTheme = -1;
    stopBgm();
  }

  private drawBoardChrome(): void {
    const ribbon = this.add.graphics();
    ribbon.lineStyle(RIBBON_WIDTH, 0xffffff, RIBBON_ALPHA);
    ribbon.beginPath();
    const first = tileCenter(0);
    ribbon.moveTo(first.x, first.y);
    for (let index = 1; index < STAGE_LENGTH; index++) {
      const { x, y } = tileCenter(index);
      ribbon.lineTo(x, y);
    }
    ribbon.strokePath();
    ribbon.fillStyle(0xffffff, RIBBON_ALPHA);
    ribbon.fillCircle(first.x, first.y, RIBBON_WIDTH / 2);
    const last = tileCenter(STAGE_LENGTH - 1);
    ribbon.fillCircle(last.x, last.y, RIBBON_WIDTH / 2);

    const goal = tileCenter(GOAL_INDEX);
    const glow = this.add.circle(goal.x, goal.y, 52, ACCENT, 0.1);
    this.tweens.add({
      targets: glow,
      alpha: { from: 0.05, to: 0.16 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private paintStage(stage: number): void {
    if (this.drawnStage === stage) return;
    this.drawnStage = stage;
    this.backdropLayer.removeAll(true);
    this.backdropLayer.add(drawBackdrop(this, stage));
    this.boardLayer.removeAll(true);

    STAGES[stage].board.forEach((square, index) => {
      const { x, y } = tileCenter(index);

      this.boardLayer.add(
        this.add
          .image(
            x,
            y,
            tileTexture(
              square.card
                ? 'card'
                : square.heart
                  ? 'heart'
                  : square.payday
                    ? 'payday'
                    : (square.tier ?? (index === 0 ? 'start' : 'goal')),
            ),
          )
          .setRotation(tileAngle(index)),
      );
      const dress = square.tier
        ? TIER_THEME[square.tier]
        : square.heart
          ? HEART_THEME
          : square.card
            ? CARD_THEME
            : square.payday
              ? PAYDAY_THEME
              : null;
      if (dress) {
        const key = square.tier ?? (square.heart ? 'heart' : square.card ? 'card' : 'payday');
        this.boardLayer.add(this.add.image(x, y, badgeTexture(key)));
        this.boardLayer.add(
          this.add.image(x, y, dress.icon).setDisplaySize(28, 28).setTint(dress.iconTint),
        );
      } else {
        this.boardLayer.add(
          this.add
            .text(x, y, square.label, {
              ...TEXT_STYLE,
              fontSize: '13px',
              align: 'center',
              wordWrap: { width: 64 },
            })
            .setOrigin(0.5),
        );
      }
    });
  }

  private buildHeader(): void {
    this.add
      .text(WORDMARK_X, WORDMARK_Y, '青春', { ...TEXT_STYLE, fontSize: '26px', fontStyle: 'bold' })
      .setOrigin(0, 0.5);

    this.add.rectangle(
      WIDTH / 2,
      STAGE_BANNER_Y + STAGE_BANNER_HEIGHT / 2,
      STAGE_BANNER_WIDTH,
      STAGE_UNDERLINE_HEIGHT,
      STAGE_UNDERLINE_FILL,
    );
    this.add.image(
      WIDTH / 2,
      STAGE_BANNER_Y,
      ensureRoundedRect(
        this,
        'life-header-stage-banner',
        STAGE_BANNER_WIDTH,
        STAGE_BANNER_HEIGHT,
        10,
        {
          fill: PANEL_FILL,
          raised: false,
        },
      ),
    );
    this.stageText = this.add
      .text(WIDTH / 2, STAGE_BANNER_Y, STAGE_NAMES[0], { ...TEXT_STYLE, fontSize: '15px' })
      .setOrigin(0.5);

    this.add.image(
      WIDTH / 2,
      TURN_BANNER_Y,
      ensureRoundedRect(
        this,
        'life-header-turn-banner',
        TURN_BANNER_WIDTH,
        TURN_BANNER_HEIGHT,
        14,
        {
          fill: PANEL_FILL,
          raised: false,
        },
      ),
    );
    this.turnPortrait = this.add
      .image(PORTRAIT_X, PORTRAIT_Y, PAWN_TEXTURES[0])
      .setOrigin(
        0.5,
        (PAWN_HEIGHT - FEET_UNITS * PAWN_SCALE - HEAD_CENTER_UNITS * PAWN_SCALE) / PAWN_HEIGHT,
      )
      .setScale(PORTRAIT_SCALE);
    const portraitMask = this.add.graphics().setVisible(false);
    portraitMask.fillStyle(0xffffff);
    portraitMask.fillCircle(PORTRAIT_X, PORTRAIT_Y, PORTRAIT_RADIUS);
    this.turnPortrait.setMask(portraitMask.createGeometryMask());
    this.turnPortraitRing = this.add.circle(
      PORTRAIT_X,
      PORTRAIT_Y,
      PORTRAIT_RADIUS + PORTRAIT_RING_WIDTH / 2,
    );
    this.turnPortraitRing.setStrokeStyle(PORTRAIT_RING_WIDTH, PLAYER_COLORS[0]);

    this.turnText = this.add
      .text(TURN_TEXT_X, TURN_BANNER_Y, '', { ...TEXT_STYLE, fontSize: '20px', align: 'center' })
      .setOrigin(0.5);
  }

  private updateTurnPortrait(player: number): void {
    const seat = seatOfPlayer(this.room, player) ?? player;
    this.turnPortrait.setTexture(PAWN_TEXTURES[seat]);
    this.turnPortraitRing.setStrokeStyle(PORTRAIT_RING_WIDTH, PLAYER_COLORS[seat]);
  }

  private buildStatCard(): void {
    const shadowKey = ensureRoundedRect(this, 'life-card-shadow', CARD_WIDTH, CARD_HEIGHT, 20, {
      fill: 0x0d1730,
      shadow: false,
    });
    this.add.image(CARD_X, CARD_Y + 4, shadowKey).setAlpha(0.16);
    const cardKey = ensureRoundedRect(this, 'life-card', CARD_WIDTH, CARD_HEIGHT, 20, {
      fill: 0xffffff,
      stroke: 0xe4e9f0,
      shadow: false,
    });
    const card = this.add.image(CARD_X, CARD_Y, cardKey);

    const discKey = ensureRoundedRect(this, 'life-stat-disc', 32, 32, 16, {
      fill: 0xffffff,
      shadow: false,
    });

    const texts = {} as Record<StatKey, Phaser.GameObjects.Text>;
    STAT_KEYS.forEach((key, index) => {
      const column = index % STAT_COLUMNS;
      const x = CARD_X + (column - (STAT_COLUMNS - 1) / 2) * STAT_COLUMN_GAP;
      const y = STAT_ROW_Y[Math.floor(index / STAT_COLUMNS)];

      this.add
        .image(x - 40, y, discKey)
        .setTint(STAT_DISC_TINTS[key])
        .setAlpha(DISC_TINT_ALPHA);
      this.add
        .image(x - 40, y, STAT_ICONS[key])
        .setDisplaySize(17, 17)
        .setTint(STAT_DISC_TINTS[key]);
      this.add
        .text(x - 16, y - 12, STAT_LABELS[key], {
          ...TEXT_STYLE,
          fontSize: '11px',
          color: DIM,
        })
        .setOrigin(0, 0.5);
      texts[key] = this.add
        .text(x - 16, y + 9, '', { ...TEXT_STYLE, fontSize: '15px', color: DAY_INK_CSS })
        .setOrigin(0, 0.5);

      if (key === 'stress') {
        this.add
          .rectangle(x + 24, y + 9, STRESS_BAR_WIDTH, STRESS_BAR_HEIGHT, 0xe4e9f0)
          .setOrigin(0, 0.5);
        this.stressBarFill = this.add
          .rectangle(x + 24, y + 9, 0, STRESS_BAR_HEIGHT, DAY_INK)
          .setOrigin(0, 0.5);
      }
    });

    this.statTexts = texts;

    this.statusButton = card
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.setStatusActive(true));

    this.add
      .text(CARD_X, CARD_HINT_Y, 'タップでみんなのステータス', {
        ...TEXT_STYLE,
        fontSize: '11px',
        color: DIM,
      })
      .setOrigin(0.5);
  }

  private onRoom(room: Room | null): void {
    if (this.leaving) return;

    if (room === null || room.phase === 'lobby') {
      this.leaving = true;
      this.scene.start('LifeLobby');
      return;
    }

    this.room = room;

    if (room.version !== this.seenVersion) {
      this.seenVersion = room.version;
      this.roomChangedAt = this.time.now;
      if (this.stalled) {
        this.stalled = false;
        if (this.state !== null) this.renderTurn();
      }
    }

    if (!isRenderable(room)) {
      this.showRoomError();
      return;
    }
    const recovered = this.halted;
    this.halted = false;
    const state = room.state as LifeState;

    if (recovered) this.syncBgm(state.stage);

    const generation = this.generation;
    void ensureGlyphs(state.players.map((p) => p.name).join('')).then(() => {
      if (generation !== this.generation || this.leaving || this.halted) return;
      this.renderTurn();
      if (this.statusUi.visible) this.renderStatus();
      if (this.resultUi.visible) this.showResult();
      const log = this.state?.last;
      if (this.eventUi.visible && this.state !== null && log != null) {
        repaintText(this.eventOwner, this.eventOwnerText(this.state, log.player));
      }
    });

    if (!this.rendered) {
      this.rendered = true;
      this.renderAll(state);
      return;
    }

    this.pending.push(state);
    this.drain();
  }

  private showRoomError(): void {
    this.halted = true;
    this.pending = [];
    this.setEventActive(false);
    this.setResultActive(false);
    this.setJobActive(false);
    this.setExamActive(false);
    this.setHandActive(false);
    this.turnText.setFontSize(20).setText('エラー');
    this.cancelTumble();
    this.setSpinMode('disabled');
    this.hushAudio();
  }

  private onError(): void {
    this.halted = true;
    this.pending = [];
    this.setEventActive(false);
    this.setJobActive(false);
    this.setExamActive(false);
    this.setHandActive(false);
    this.turnText.setFontSize(20).setText('せつぞくできません');
    this.cancelTumble();
    this.setSpinMode('disabled');
    this.hushAudio();
  }

  private drain(): void {
    if (this.animating || this.halted) return;

    const next = this.pending.shift();
    if (next === undefined) return;

    this.animating = true;
    this.playTurn(next, () => {
      this.animating = false;
      this.drain();
      this.refreshSpin();
      this.refreshJobChoice();
      this.refreshExam();
      this.refreshBoardButtons();
    });
  }

  private isSameTurn(log: TurnLog, stage: number): boolean {
    const drawn = this.state?.last;
    if (drawn === null || drawn === undefined) return false;

    return (
      (drawn.advancedFrom ?? this.state?.stage) === (log.advancedFrom ?? stage) &&
      turnKind(drawn) === turnKind(log) &&
      drawn.player === log.player &&
      drawn.from === log.from &&
      drawn.to === log.to &&
      drawn.roll === log.roll
    );
  }

  private playTurn(state: LifeState, done: () => void): void {
    const log = state.last;
    if (log === null) {
      this.renderAll(state);
      done();
      return;
    }

    if (this.isSameTurn(log, state.stage)) {
      this.state = state;
      if (revealStep(log) >= 2) {
        this.setEventActive(false);
        this.finishTurn();
      } else {
        this.renderEventStats(state.players[log.player].stats, log.event ?? null);
        this.renderEventPanel(log);
        this.setEventActive(true);
      }
      done();
      return;
    }

    if (log.card != null) {
      this.playCardUsed(log, state, done);
      return;
    }

    if (log.bought != null && log.roll === 0) {
      this.playCardBought(log, state, done);
      return;
    }

    if (log.rest != null) {
      this.playRested(log, state, done);
      return;
    }

    if (log.job != null) {
      this.playJobChosen(log, state, done);
      return;
    }

    if (log.exam != null) {
      this.playExamResult(log, state, done);
      return;
    }

    const walkStage = log.advancedFrom ?? state.stage;
    const stageStale = this.drawnStage !== walkStage;
    if (stageStale) {
      this.paintStage(walkStage);
      this.stageText.setText(STAGE_NAMES[walkStage]);
    }

    if (log.advancedFrom !== null) {
      state.players.forEach((_, index) => {
        const at = index === log.player ? log.from : GOAL_INDEX;
        const spot = tokenCenter(at, index);
        this.tokens[index].setPosition(spot.x, spot.y);
        if (index === this.myPlayerIndex()) this.showYouRing(at);
      });
    } else if (stageStale) {
      this.syncTokens(state);
      const start = tokenCenter(log.from, log.player);
      this.tokens[log.player].setPosition(start.x, start.y);
      if (log.player === this.myPlayerIndex()) this.showYouRing(log.from);
    }

    this.setSpinMode('disabled');
    this.throwDie(log.roll, () => {
      this.walk(log.player, log.from, log.to, () => this.reveal(log, state, done));
    });
  }

  private myPlayerIndex(): number | null {
    return playerIndexOf(this.room, this.clientId);
  }

  private syncTokens(state: LifeState): void {
    state.players.forEach((player, index) => {
      const { x, y } = tokenCenter(player.position, index);
      this.tokens[index]
        .setTexture(PAWN_TEXTURES[seatOfPlayer(this.room, index) ?? index])
        .setPosition(x, y)
        .setVisible(true);
    });
    for (let index = state.players.length; index < SEAT_COUNT; index++) {
      this.tokens[index].setVisible(false);
    }
    const mine = this.myPlayerIndex();
    this.showYouRing(
      mine !== null && mine < state.players.length ? state.players[mine].position : null,
    );
  }

  private showYouRing(square: number | null): void {
    const mine = this.myPlayerIndex();
    if (square === null || mine === null) {
      this.youRing.setVisible(false);
      return;
    }

    const { x, y } = tileCenter(square);
    this.youRing
      .setPosition(x, y)
      .setRotation(tileAngle(square))
      .setScale(square === 0 || square === GOAL_INDEX ? YOU_RING_ENDPOINT_SCALE : 1)
      .setTexture(YOU_RING_TEXTURES[seatOfPlayer(this.room, mine) ?? mine])
      .setVisible(true);
  }

  private renderAll(state: LifeState): void {
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    this.cancelTumble();
    this.renderStats();
    this.renderTurn();

    const log = state.last;
    if (log !== null && log.event !== null && revealStep(log) < 2) {
      this.renderEventContent(log, state);
      this.setEventActive(true);
    } else {
      this.setEventActive(false);
    }

    if (state.finished) {
      this.showResult(false);
    } else {
      this.setResultActive(false);
      this.refreshSpin();
    }
    this.refreshJobChoice();
    this.refreshExam();
  }

  private renderStats(): void {
    const state = this.state;
    if (state === null) return;

    const mine = this.myPlayerIndex();
    const index =
      mine !== null && mine < state.players.length ? mine : (state.last?.player ?? state.turn);
    const { stats } = state.players[index];
    for (const key of STAT_KEYS) {
      this.statTexts[key].setText(`${stats[key]}`);
    }
    this.statTexts.stress.setColor(stats.stress >= STRESS_LIMIT ? CARD_STRESS_WARN : DAY_INK_CSS);
    const stressRatio = Math.max(0, Math.min(1, stats.stress / STRESS_LIMIT));
    this.stressBarFill
      .setSize(STRESS_BAR_WIDTH * stressRatio, STRESS_BAR_HEIGHT)
      .setFillStyle(stats.stress >= STRESS_LIMIT ? CARD_STRESS_WARN_HEX : DAY_INK);

    if (this.statusUi.visible) this.renderStatus();
  }

  private renderStatus(): void {
    const state = this.state;
    if (state === null) return;

    const mine = this.myPlayerIndex();

    this.statusRows.forEach((row, index) => {
      const player = state.players[index];
      if (player === undefined) {
        row.pawn.setVisible(false);
        row.name.setText('').setVisible(false);
        row.job.setText('').setVisible(false);
        for (const line of row.lines) line.setText('').setVisible(false);
        return;
      }

      const seat = seatOfPlayer(this.room, index) ?? index;
      const turn = index === state.turn ? '▶ ' : '';
      const you = index === mine ? '（あなた）' : '';
      const family = familyBadge(partnerOf(player), childrenOf(player));
      repaintText(row.name, `${turn}${player.name}${family}${you}`);
      row.name.setColor(PLAYER_TEXT_CSS[seat]).setVisible(true);
      row.pawn.setTexture(PAWN_TEXTURES[seat]).setVisible(true);
      row.job.setText(jobById(player.job)?.label ?? '').setVisible(true);

      row.lines.forEach((line, half) => {
        const keys = STAT_KEYS.slice(half * STAT_COLUMNS, half * STAT_COLUMNS + STAT_COLUMNS);
        line
          .setText(keys.map((key) => `${STAT_LABELS[key]} ${player.stats[key]}`).join('  '))
          .setVisible(true);
      });
    });
  }

  private renderStage(state: LifeState): void {
    this.paintStage(state.stage);
    this.syncBgm(state.stage);
    const mine = this.myPlayerIndex();
    const job =
      mine !== null && mine < state.players.length ? jobById(state.players[mine].job) : null;
    this.stageText.setText(
      job ? `${STAGE_NAMES[state.stage]}・${job.label}` : STAGE_NAMES[state.stage],
    );
  }

  private waitingOn(state: LifeState): number {
    if (this.eventUi.visible && state.last !== null) return state.last.player;
    return state.turn;
  }

  private refreshStall(): void {
    const state = this.state;
    const next =
      state !== null &&
      tableStalled({
        quietFor: this.time.now - this.roomChangedAt,
        animating: this.animating,
        queued: this.pending.length,
        halted: this.halted,
        waitingOnOther: playerIndexOf(this.room, this.clientId) !== this.waitingOn(state),
      });

    if (next === this.stalled) return;
    this.stalled = next;
    if (this.halted) return;
    this.renderTurn();
  }

  private renderStalledBanner(state: LifeState): void {
    const waited = state.players[this.waitingOn(state)]?.name ?? '';
    this.turnText.setFontSize(14);
    repaintText(this.turnText, `${waited}${STALLED_SUFFIX}`);
  }

  private renderTurn(): void {
    const state = this.state;
    if (state === null) return;

    this.updateTurnPortrait(this.stalled ? this.waitingOn(state) : state.turn);

    if (this.myPlayerIndex() === null) {
      if (this.stalled) {
        this.renderStalledBanner(state);
        return;
      }
      this.turnText.setFontSize(20).setText('かんせん中');
      return;
    }
    if (this.stalled) {
      this.renderStalledBanner(state);
      return;
    }
    const examinee = state.players[state.turn];
    if (
      !state.finished &&
      state.stage === UNIVERSITY_STAGE &&
      examinee?.graduated == null &&
      playerIndexOf(this.room, this.clientId) !== state.turn
    ) {
      this.turnText.setFontSize(14);
      repaintText(this.turnText, `${examinee.name}${EXAM_SUFFIX}`);
      return;
    }
    const chooser = state.players[state.turn];
    if (
      mustChoose(state) &&
      chooser != null &&
      playerIndexOf(this.room, this.clientId) !== state.turn
    ) {
      this.turnText.setFontSize(14);
      repaintText(this.turnText, `${chooser.name}${CHOOSING_SUFFIX}`);
      return;
    }
    this.turnText.setFontSize(20);
    repaintText(
      this.turnText,
      playerIndexOf(this.room, this.clientId) === state.turn
        ? 'あなたのばん'
        : `${state.players[state.turn].name} のばん`,
    );
  }

  private commitOrRestore(next: Room, restore: () => void, what: string): void {
    const generation = this.generation;
    const version = this.room.version;
    const attempt = ++this.commitAttempt;

    const guarded = (): void => {
      if (attempt !== this.commitAttempt) return;
      if (generation !== this.generation) return;
      if (this.halted || this.leaving) return;
      restore();
    };
    const stalled = this.time.delayedCall(COMMIT_STALLED_MS, () => {
      if (this.room.version === version) guarded();
    });

    void commitRoom(next, version)
      .then((landed) => {
        if (!landed) guarded();
      })
      .catch((error) => {
        console.warn(`${what} rejected`, error);
        guarded();
      })
      .finally(() => stalled.remove());
  }

  private takeTurn(): void {
    if (!isMyTurn(this.room, this.clientId)) return;
    this.setSpinMode('disabled');
    this.cardsButton.disableInteractive();
    this.restButton.disableInteractive();

    const roll = rollRoulette(Math.random);
    const draw = Math.random();
    this.commitOrRestore(
      applySpin(this.room, { type: 'spin', roll, draw }),
      () => {
        this.refreshSpin();
        this.refreshCardsButton();
        this.refreshRestButton();
      },
      'spin',
    );
  }

  private onSpinPressed(): void {
    if (!this.tumbling) {
      this.startTumble();
      return;
    }
    if (!canThrow(this.tumbleArmedAt, this.time.now)) return;
    this.takeTurn();
  }

  private startTumble(): void {
    if (!isMyTurn(this.room, this.clientId)) return;
    this.tumbling = true;
    this.tumbleArmedAt = this.time.now;
    this.showDie();
    this.startTumbleTicker();
    this.setSpinMode('throw');
    this.refreshRestButton();
  }

  private cancelTumble(): void {
    if (!this.tumbling) return;
    this.tumbling = false;
    this.stopTumbleTicker();
    this.hideDie();
    this.refreshRestButton();
  }

  private showDie(): void {
    if (this.die.visible) return;
    this.dieShadow.setVisible(true).setAlpha(DIE_SHADOW_ALPHA).setScale(1);
    this.die
      .setVisible(true)
      .setAlpha(1)
      .setY(DIE_Y)
      .setScale(DIE_SCALE * 0.3);
    this.tweens.add({
      targets: this.die,
      scale: DIE_SCALE,
      duration: 180,
      ease: 'Back.easeOut',
    });
  }

  private hideDie(): void {
    this.tweens.killTweensOf([this.die, this.dieShadow]);
    this.die.setVisible(false).setAlpha(1).setRotation(0).setY(DIE_Y).setScale(DIE_SCALE);
    this.dieShadow.setVisible(false).setAlpha(DIE_SHADOW_ALPHA).setScale(1);
  }

  private startTumbleTicker(): void {
    this.tumbleTicker?.remove();
    this.tumbleTicker = this.time.addEvent({
      delay: TUMBLE_TICK,
      loop: true,
      callback: () => {
        this.die.setTexture(dieIcon(rollRoulette(Math.random)));
        this.die.setRotation((Math.random() - 0.5) * 0.5);
        this.cue(TICK);
      },
    });
  }

  private stopTumbleTicker(): void {
    this.tumbleTicker?.remove();
    this.tumbleTicker = null;
  }

  private throwDie(roll: number, done: () => void): void {
    const lead = this.die.visible ? 0 : PRE_THROW_TUMBLE;
    if (lead > 0) {
      this.showDie();
      this.startTumbleTicker();
    }
    this.tumbling = false;

    this.time.delayedCall(lead, () => {
      this.stopTumbleTicker();
      this.tweens.killTweensOf(this.die);
      this.die.setTexture(dieIcon(roll)).setAlpha(1).setY(DIE_Y).setScale(DIE_SCALE);
      this.cue(THROW);
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: THROW_DURATION,
        onUpdate: (tween) => {
          const pose = throwPose(tween.getValue() ?? 1);
          this.die
            .setY(DIE_Y - pose.lift * THROW_HEIGHT)
            .setRotation(pose.angle)
            .setScale(DIE_SCALE * pose.scale);
          this.dieShadow
            .setAlpha(DIE_SHADOW_ALPHA * (1 - pose.lift * 0.7))
            .setScale(1 - pose.lift * 0.45);
        },
        onComplete: () => {
          this.cue(DIE_LAND);
          this.tweens.killTweensOf(this.die);
          this.die
            .setY(DIE_Y)
            .setRotation(0)
            .setScale(DIE_SCALE * 1.3);
          this.tweens.add({
            targets: this.die,
            scale: DIE_SCALE,
            duration: 160,
            ease: 'Back.easeOut',
          });
          this.time.delayedCall(THROW_HOLD, () => {
            this.tweens.add({
              targets: [this.die, this.dieShadow],
              alpha: 0,
              duration: 180,
              onComplete: () => this.hideDie(),
            });
            done();
          });
        },
      });
    });
  }

  private walk(player: number, from: number, to: number, done: () => void): void {
    if (to === from) {
      done();
      return;
    }
    const token = this.tokens[player];
    let at = from;
    const hop = (): void => {
      at += 1;
      this.cue(HOP);
      const start = { x: token.x, y: token.y };
      const end = tokenCenter(at, player);
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: HOP_DURATION,
        ease: 'Sine.easeInOut',
        onUpdate: (tween) => {
          const t = tween.getValue() ?? 1;
          token.x = start.x + (end.x - start.x) * t;
          token.y = start.y + (end.y - start.y) * t - Math.sin(Math.PI * t) * 14;
        },
        onComplete: () => {
          if (player === this.myPlayerIndex()) this.showYouRing(at);
          if (at < to) hop();
          else land();
        },
      });
    };
    const land = (): void => {
      this.cue(LAND);
      const end = tokenCenter(at, player);
      token.setPosition(end.x, end.y);
      this.tweens.add({
        targets: token,
        scaleX: 1.15,
        scaleY: 0.82,
        duration: 60,
        yoyo: true,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          token.setScale(1);
          done();
        },
      });
    };
    hop();
  }

  private reveal(log: TurnLog, state: LifeState, done: () => void): void {
    this.state = state;
    if (log.advancedFrom !== null) {
      this.setEventActive(false);
      this.playStageAdvance(state, done);
      return;
    }
    this.syncTokens(state);

    if (log.paid !== undefined && log.paid > 0) {
      this.setEventActive(false);
      if (this.handUi.visible) this.setHandActive(false);
      if (this.statusUi.visible) this.setStatusActive(false);
      this.cue(PAYDAY);
      const name = state.players[log.player]?.name ?? '';
      this.holdSplash(
        `${name}${PAID_SPLASH_SUFFIX}\n${STAT_LABELS.money} ${signed(log.paid)}`,
        (halted) => {
          if (halted) {
            done();
            return;
          }
          this.revealLanding(log, state, done);
        },
      );
      return;
    }

    this.revealLanding(log, state, done);
  }

  private revealLanding(log: TurnLog, state: LifeState, done: () => void): void {
    if (log.shielded === true) {
      this.setEventActive(false);
      if (this.handUi.visible) this.setHandActive(false);
      if (this.statusUi.visible) this.setStatusActive(false);
      this.cue(SHIELD);
      this.playSplash(SHIELD_SPLASH, done);
      return;
    }

    if (log.bought != null) {
      const label = cardById(log.bought)?.label;
      if (label !== undefined) {
        this.setEventActive(false);
        if (this.handUi.visible) this.setHandActive(false);
        if (this.statusUi.visible) this.setStatusActive(false);
        this.cue(CARD);
        this.playSplash(`${CARD_DRAWN_PREFIX}${label}`, done);
        return;
      }
    }

    if (log.handFull === true) {
      this.setEventActive(false);
      if (this.handUi.visible) this.setHandActive(false);
      if (this.statusUi.visible) this.setStatusActive(false);
      this.cue(CARD);
      this.playSplash(HAND_FULL_SPLASH, done);
      return;
    }

    if (log.event === null) {
      this.setEventActive(false);
      this.finishTurn();
      done();
      return;
    }

    this.renderEventContent(log, state);

    if (revealStep(log) >= 2) {
      this.setEventActive(false);
      this.finishTurn();
      done();
      return;
    }

    this.setEventActive(true);
    const tier = dealtTier(log, STAGES[state.stage].board[log.to]);
    if (tier === 'great') this.starBurst.explode(26);
    else if (tier === 'terrible') this.puffBurst.explode(18);
    this.cue(eventCue(log, tier));
    done();
  }

  private renderEventContent(log: TurnLog, state: LifeState): void {
    const square = STAGES[state.stage].board[log.to];
    repaintText(this.eventOwner, this.eventOwnerText(state, log.player));
    this.eventOwner.setColor(PLAYER_TEXT_CSS[seatOfPlayer(this.room, log.player) ?? log.player]);
    const tier = dealtTier(log, square);
    if (tier) {
      this.eventIcon
        .setTexture(TIER_THEME[tier].icon)
        .setTint(TIER_THEME[tier].iconTint)
        .setVisible(true);
      this.eventBand.setTexture(this.bandTexture(tier)).setVisible(true);
    } else {
      this.eventIcon.setVisible(false);
      this.eventBand.setVisible(false);
    }
    this.stressNote.setVisible(luckDowngraded(log, square));
    this.eventLabel.setText(log.event?.label ?? '');
    this.renderEventStats(state.players[log.player].stats, log.event ?? null);
    this.renderEventPanel(log);
  }

  private renderEventPanel(log: TurnLog, phase: TapPhase = 'ready'): void {
    const step = revealStep(log);
    const panel = eventPanel(step, log.player === this.myPlayerIndex(), phase);

    for (const cell of this.statCells) {
      cell.value.setVisible(panel.showStats);
      cell.delta.setVisible(panel.showStats && cell.delta.text.length > 0);
    }
    this.eventOthers.setVisible(panel.showStats && this.eventOthers.text.length > 0);

    if (panel.button === null) {
      this.nextButton.setVisible(false).disableInteractive();
      this.nextLabel.setVisible(false);
      this.setSpinnerActive(false);
      return;
    }
    this.nextButton.setVisible(true);
    this.setSpinnerActive(panel.button.spinner);
    if (panel.button.spinner) this.nextButton.disableInteractive();
    else this.nextButton.setInteractive({ useHandCursor: true });

    this.nextLabel.setVisible(panel.button.label !== null);
    if (panel.button.label !== null) repaintText(this.nextLabel, panel.button.label);
  }

  private setSpinnerActive(active: boolean): void {
    this.tweens.killTweensOf(this.eventSpinner);
    this.eventSpinner.setAngle(0).setVisible(active);
    if (!active) return;

    this.tweens.add({
      targets: this.eventSpinner,
      angle: 360,
      duration: SPINNER_TURN,
      repeat: -1,
      ease: 'Linear',
    });
  }

  private playStageAdvance(state: LifeState, done: () => void): void {
    this.cue(GOAL_FANFARE);
    const splash = this.add
      .text(WIDTH / 2, HEIGHT / 2 - 60, `${STAGE_NAMES[state.stage]}！`, {
        ...TEXT_STYLE,
        fontSize: '40px',
        color: ACCENT_CSS,
        stroke: FLOAT_STROKE_CSS,
        strokeThickness: floatStrokeWidth(40),
      })
      .setOrigin(0.5)
      .setAlpha(0);

    this.tweens.add({
      targets: splash,
      alpha: { from: 0, to: 1 },
      scale: { from: 0.6, to: 1 },
      duration: 350,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(STAGE_SPLASH_HOLD, () => {
          if (this.halted) {
            splash.destroy();
            done();
            return;
          }
          this.renderStage(state);
          const home = tileCenter(0);
          this.youRing.setRotation(tileAngle(0));
          this.tweens.add({
            targets: this.youRing,
            x: home.x,
            y: home.y,
            duration: STAGE_RETURN_DURATION,
            ease: 'Sine.easeInOut',
          });
          state.players.forEach((_, index) => {
            const { x, y } = tokenCenter(0, index);
            this.tweens.add({
              targets: this.tokens[index],
              x,
              y,
              duration: STAGE_RETURN_DURATION,
              ease: 'Sine.easeInOut',
            });
          });
          this.tweens.add({
            targets: splash,
            alpha: 0,
            duration: 300,
            delay: STAGE_RETURN_DURATION,
            onComplete: () => {
              splash.destroy();
              this.syncTokens(state);
              this.finishTurn();
              done();
            },
          });
        });
      },
    });
  }

  private playJobChosen(log: TurnLog, state: LifeState, done: () => void): void {
    this.setJobActive(false);
    this.setEventActive(false);
    if (this.handUi.visible) this.setHandActive(false);
    if (this.statusUi.visible) this.setStatusActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const player = state.players[log.player];
    const label = jobById(log.job)?.label ?? '';
    this.cue(TIER_STINGER.great);
    const splash = this.add
      .text(WIDTH / 2, HEIGHT / 2 - 60, `${player?.name ?? ''}は\n${label}${BECAME_SUFFIX}`, {
        ...TEXT_STYLE,
        fontSize: '30px',
        color: ACCENT_CSS,
        stroke: FLOAT_STROKE_CSS,
        strokeThickness: floatStrokeWidth(30),
        align: 'center',
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(19);

    this.tweens.add({
      targets: splash,
      alpha: { from: 0, to: 1 },
      scale: { from: 0.6, to: 1 },
      duration: 350,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(STAGE_SPLASH_HOLD, () => {
          if (this.halted) {
            splash.destroy();
            done();
            return;
          }
          this.tweens.add({
            targets: splash,
            alpha: 0,
            duration: 300,
            onComplete: () => {
              splash.destroy();
              this.finishTurn();
              done();
            },
          });
        });
      },
    });
  }

  private playSplash(text: string, done: () => void): void {
    this.holdSplash(text, (halted) => {
      if (!halted) this.finishTurn();
      done();
    });
  }

  private holdSplash(text: string, resume: (halted: boolean) => void): void {
    const splash = this.add
      .text(WIDTH / 2, HEIGHT / 2 - 60, text, {
        ...TEXT_STYLE,
        fontSize: '28px',
        color: ACCENT_CSS,
        stroke: FLOAT_STROKE_CSS,
        strokeThickness: floatStrokeWidth(28),
        align: 'center',
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(19);

    this.tweens.add({
      targets: splash,
      alpha: { from: 0, to: 1 },
      scale: { from: 0.6, to: 1 },
      duration: 350,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(STAGE_SPLASH_HOLD, () => {
          if (this.halted) {
            splash.destroy();
            resume(true);
            return;
          }
          this.tweens.add({
            targets: splash,
            alpha: 0,
            duration: 300,
            onComplete: () => {
              splash.destroy();
              resume(this.halted);
            },
          });
        });
      },
    });
  }

  private playCardUsed(log: TurnLog, state: LifeState, done: () => void): void {
    this.setEventActive(false);
    if (this.handUi.visible) this.setHandActive(false);
    if (this.statusUi.visible) this.setStatusActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const player = state.players[log.player];
    const label = cardById(log.card?.id)?.label ?? '';
    const target = log.card?.target;
    const victim = target != null ? state.players[target] : undefined;
    const aimed = victim === undefined ? '' : `\n${CARD_TARGET_ARROW}${victim.name}`;

    this.cue(CARD);
    this.playSplash(`${player?.name ?? ''}が\n${label}${CARD_USED_SUFFIX}${aimed}`, done);
  }

  private playRested(log: TurnLog, state: LifeState, done: () => void): void {
    this.setEventActive(false);
    if (this.handUi.visible) this.setHandActive(false);
    if (this.statusUi.visible) this.setStatusActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const player = state.players[log.player];
    const shed = log.rest?.stress ?? 0;
    this.playSplash(
      `${player?.name ?? ''}${REST_SPLASH_SUFFIX}\n${STAT_LABELS.stress} ${signed(-shed)}`,
      done,
    );
  }

  private playCardBought(log: TurnLog, state: LifeState, done: () => void): void {
    this.setEventActive(false);
    if (this.handUi.visible) this.setHandActive(false);
    if (log.player === this.myPlayerIndex()) this.cue(CARD);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);
    this.finishTurn();
    done();
  }

  private playExamResult(log: TurnLog, state: LifeState, done: () => void): void {
    this.setExamActive(false);
    this.setEventActive(false);
    if (this.handUi.visible) this.setHandActive(false);
    if (this.statusUi.visible) this.setStatusActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const exam = log.exam;
    if (exam === undefined) {
      this.finishTurn();
      done();
      return;
    }

    this.throwDie(exam.roll, () => {
      if (this.halted) {
        done();
        return;
      }

      this.cue(exam.passed ? EXAM_PASS : EXAM_FAIL);
      const verdict = this.add
        .text(0, -22, exam.passed ? PASSED_TEXT : FAILED_TEXT, {
          ...TEXT_STYLE,
          fontSize: '38px',
          color: exam.passed ? ACCENT_CSS : DIM_FLOAT_CSS,
          stroke: FLOAT_STROKE_CSS,
          strokeThickness: floatStrokeWidth(38),
          align: 'center',
        })
        .setOrigin(0.5);
      const detail = this.add
        .text(0, 26, `${examBarLine(exam.required)}\n${examRollText(exam.roll)}`, {
          ...TEXT_STYLE,
          fontSize: '18px',
          color: DIM_FLOAT_CSS,
          stroke: FLOAT_STROKE_CSS,
          strokeThickness: floatStrokeWidth(18),
          align: 'center',
        })
        .setOrigin(0.5)
        .setLineSpacing(4);
      const splash = this.add
        .container(WIDTH / 2, HEIGHT / 2 - 60, [verdict, detail])
        .setAlpha(0)
        .setDepth(19);

      if (exam.passed) {
        const burst = this.add.particles(0, -20, STAR_TEXTURE, {
          speed: { min: 70, max: 240 },
          angle: { min: 0, max: 360 },
          scale: { start: 1, end: 0 },
          lifespan: 700,
          gravityY: 140,
          emitting: false,
        });
        splash.add(burst);
        burst.explode(26);
      }
      this.tweens.add({
        targets: splash,
        alpha: { from: 0, to: 1 },
        scale: { from: 0.6, to: 1 },
        duration: 350,
        ease: 'Back.easeOut',
        onComplete: () => {
          this.time.delayedCall(STAGE_SPLASH_HOLD, () => {
            if (this.halted) {
              splash.destroy();
              done();
              return;
            }
            this.tweens.add({
              targets: splash,
              alpha: 0,
              duration: 300,
              onComplete: () => {
                splash.destroy();
                this.finishTurn();
                done();
              },
            });
          });
        },
      });
    });
  }

  private eventOwnerText(state: LifeState, player: number): string {
    if (player === this.myPlayerIndex()) return 'あなたのイベント';
    return `${state.players[player].name} のイベント`;
  }

  private renderEventStats(stats: Stats, event: LifeEvent | null): void {
    statLines(stats, event?.effects ?? {}).forEach((line, index) => {
      const cell = this.statCells[index];
      cell.value
        .setText(`${STAT_LABELS[line.key]} ${line.value}`)
        .setColor(line.delta === null ? DIM : DAY_INK_CSS);

      if (line.delta === null) {
        cell.delta.setText('').setVisible(false);
        return;
      }
      cell.delta
        .setText(signed(line.delta))
        .setColor(isGain(line.key, line.delta) ? GAIN : LOSS)
        .setVisible(true);
    });
    this.eventOthers.setText(othersLine(event) ?? '');
  }

  private advanceEvent(): void {
    if (this.halted) return;
    if (!canAdvance(this.room, this.clientId)) return;
    const log = this.state?.last;
    if (log != null) this.renderEventPanel(log, 'waiting');
    else this.nextButton.disableInteractive();

    this.commitOrRestore(applyAdvance(this.room), () => this.rearmNextButton(), 'advance');
  }

  private rearmNextButton(): void {
    if (!this.eventUi.visible) return;

    const log = this.state?.last;
    if (log != null) this.renderEventPanel(log, 'retry');
  }

  private finishTurn(): void {
    if (this.halted) return;

    this.renderStats();
    this.renderTurn();

    if (this.state?.finished) {
      this.showResult();
      return;
    }
    if (this.state !== null) this.renderStage(this.state);
    this.refreshSpin();
    this.refreshJobChoice();
    this.refreshExam();
  }

  private showResult(celebrate = true): void {
    const state = this.state;
    if (state === null) return;

    const mine = this.myPlayerIndex();
    const ranked = rankPlayers(state);
    let myTotal = 0;
    const opening = !this.resultUi.visible;
    const midCeremony = this.ceremonyRows.length > 0;
    const rows: { row: number; entry: ResultRow }[] = [];

    this.resultRows.forEach((text, row) => {
      const entry = ranked[row];
      const medal = this.resultMedals[row];
      if (entry === undefined) {
        text.setText('').setVisible(false);
        medal.setVisible(false);
        return;
      }
      if (entry.index === mine) myTotal = entry.total;
      const tint = RANK_MEDAL_TINTS[row];
      if (tint === null || tint === undefined) medal.setVisible(false);
      else medal.setTint(tint).setVisible(true);
      const rankedPlayer = state.players[entry.index];
      const family = familyBadge(partnerOf(rankedPlayer), childrenOf(rankedPlayer));
      const badges = awardBadge(entry.awards);
      const line: ResultRow = {
        rank: row + 1,
        name: entry.name,
        badges: `${family}${badges}`,
        total: entry.total,
        mine: entry.index === mine,
      };
      rows.push({ row, entry: line });
      repaintText(text, resultRowText(line));
      text.setFontSize(
        fitFontSize(
          (size) => {
            text.setFontSize(size);
            return text.width;
          },
          RESULT_ROW_WIDTH,
          RESULT_ROW_SIZE,
          RESULT_ROW_MIN_SIZE,
        ),
      );
      text
        .setColor(PLAYER_TEXT_CSS[seatOfPlayer(this.room, entry.index) ?? entry.index])
        .setVisible(true);
      if (!midCeremony) {
        text.setAlpha(1);
        medal.setAlpha(1);
      }
    });

    if (midCeremony) {
      for (const fresh of rows) {
        const held = this.ceremonyRows.find((beat) => beat.row === fresh.row);
        if (held !== undefined) held.entry = fresh.entry;
      }
    }

    this.bestText.setText(mine === null ? '' : `ベスト ${saveBest(this.scene.key, myTotal)}`);
    this.setResultActive(true);
    if (celebrate && opening) this.playCeremony(rows);
  }

  private playCeremony(rows: { row: number; entry: ResultRow }[]): void {
    if (rows.length === 0) return;
    this.ceremonyRows = rows;

    for (const { row } of rows) {
      this.resultRows[row].setAlpha(0);
      this.resultMedals[row].setAlpha(0);
    }

    this.resultDim.setInteractive({ useHandCursor: true });
    this.resultDim.once('pointerdown', () => this.finishCeremony());

    let at = 0;
    for (let i = rows.length - 1; i >= 0; i--) {
      const winner = i === 0;
      at += winner ? CEREMONY_DRUMROLL : CEREMONY_GAP;
      const beat = rows[i];
      this.ceremonyTimers.push(this.time.delayedCall(at, () => this.revealRank(beat, winner)));
    }
    this.ceremonyTimers.push(
      this.time.delayedCall(at + CEREMONY_COUNT_UP, () => this.finishCeremony()),
    );
  }

  private revealRank(beat: { row: number; entry: ResultRow }, winner: boolean): void {
    const text = this.resultRows[beat.row];
    const medal = this.resultMedals[beat.row];
    text.setText(resultRowText(beat.entry, 0)).setVisible(true);

    this.ceremonyTweens.push(
      this.tweens.add({
        targets: [text, medal],
        alpha: 1,
        duration: CEREMONY_FADE,
        ease: 'Quad.easeOut',
      }),
    );
    this.ceremonyTweens.push(
      this.tweens.addCounter({
        from: 0,
        to: 1,
        duration: CEREMONY_COUNT_UP,
        ease: 'Cubic.easeOut',
        onUpdate: (tween: Phaser.Tweens.Tween) => {
          text.setText(
            resultRowText(beat.entry, countUpTotal(beat.entry.total, tween.getValue() ?? 1)),
          );
        },
        onComplete: () => text.setText(resultRowText(beat.entry)),
      }),
    );

    if (winner) {
      this.confetti.start();
      this.confettiStop?.remove();
      this.confettiStop = this.time.delayedCall(CONFETTI_HOLD, () => {
        this.confetti.stop();
        this.confettiStop = null;
      });
      this.cue(RESULT_FANFARE);
    } else {
      this.confetti.explode(8);
      this.cue(LAND);
    }
  }

  private finishCeremony(): void {
    if (this.ceremonyRows.length === 0) return;

    for (const timer of this.ceremonyTimers) timer.remove();
    this.ceremonyTimers = [];
    for (const tween of this.ceremonyTweens) tween.remove();
    this.ceremonyTweens = [];

    for (const { row, entry } of this.ceremonyRows) {
      this.resultRows[row].setText(resultRowText(entry)).setAlpha(1).setVisible(true);
      this.resultMedals[row].setAlpha(1);
    }
    this.ceremonyRows = [];

    this.resultDim.off('pointerdown');
    this.resultDim.disableInteractive();
  }

  private refreshSpin(): void {
    if (
      this.halted ||
      this.eventUi.visible ||
      this.resultUi.visible ||
      this.statusUi.visible ||
      this.jobUi.visible ||
      this.examUi.visible ||
      this.handUi.visible ||
      this.pauseUi.visible
    ) {
      this.cancelTumble();
      this.setSpinMode('disabled');
      return;
    }
    if (!isMyTurn(this.room, this.clientId) || this.pending.length > 0) {
      this.cancelTumble();
      this.setSpinMode('disabled');
      return;
    }
    if (this.animating) {
      this.setSpinMode('disabled');
      return;
    }
    this.setSpinMode(this.tumbling ? 'throw' : 'roll');
  }

  private setSpinMode(mode: SpinMode): void {
    const control = spinControl(mode);
    this.spinButton.setTexture(
      buttonTexture(this, control.style, SPIN_BUTTON_WIDTH, TURN_BUTTON_HEIGHT),
    );
    this.spinLabel.setColor(BUTTON_LABEL_CSS[control.style]);
    repaintText(this.spinLabel, control.label);
    this.tweens.killTweensOf([this.spinButton, this.spinLabel]);
    this.spinButton.setScale(1);
    this.spinLabel.setScale(1);
    if (control.enabled) {
      this.spinButton.setInteractive({ useHandCursor: true });
      this.tweens.add({
        targets: [this.spinButton, this.spinLabel],
        scale: 1.04,
        duration: 460,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      this.spinButton.disableInteractive();
    }
  }

  private bandTexture(tier: Tier): string {
    const theme = TIER_THEME[tier];
    return ensureRoundedRect(this, `life-band-${tier}`, 320, 84, 16, {
      fill: theme.fill,
      stroke: theme.stroke,
      shadow: false,
    });
  }

  private buildEventUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    this.eventDim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, DIM_COLOR, DIM_ALPHA);
    const panel = this.add
      .image(
        0,
        0,
        ensureRoundedRect(this, 'life-panel-event', WIDTH - 80, 340, 20, {
          fill: PANEL_FILL,
          stroke: ACCENT,
          raised: false,
        }),
      )
      .setAlpha(PANEL_ALPHA);
    this.eventBand = this.add.image(0, -124, this.bandTexture('good'));
    this.eventOwner = this.add
      .text(0, -152, '', { ...TEXT_STYLE, fontSize: '18px' })
      .setOrigin(0.5);
    this.eventIcon = this.add.image(0, -116, TIER_THEME.good.icon).setDisplaySize(44, 44);
    this.eventLabel = this.add
      .text(0, -62, '', { ...TEXT_STYLE, fontSize: '22px', align: 'center' })
      .setOrigin(0.5);
    this.stressNote = this.add
      .text(0, -38, STRESS_NOTE, { ...TEXT_STYLE, fontSize: '13px' })
      .setOrigin(0.5)
      .setColor(LOSS)
      .setVisible(false);
    this.statCells = STAT_KEYS.map((_, index) => {
      const column = index % GRID_COLUMNS;
      const y = GRID_ROW_Y[Math.floor(index / GRID_COLUMNS)];

      return {
        value: this.add
          .text(GRID_LABEL_X[column], y, '', { ...TEXT_STYLE, fontSize: '16px' })
          .setOrigin(0, 0.5),
        delta: this.add
          .text(GRID_DELTA_X[column], y, '', { ...TEXT_STYLE, fontSize: '16px' })
          .setOrigin(1, 0.5),
      };
    });

    this.eventOthers = this.add
      .text(0, 78, '', { ...TEXT_STYLE, fontSize: '15px', color: DIM })
      .setOrigin(0.5)
      .setVisible(false);

    const next = makeButton(this, 0, 118, 220, 52, 'つぎへ', 'primary', 24);
    this.nextButton = next.image.on('pointerdown', () => this.advanceEvent());
    this.nextLabel = next.label;
    addPressEffect(this, next);
    this.eventSpinner = this.add.image(0, 118, SPINNER_TEXTURE).setVisible(false);

    this.starBurst = this.add.particles(0, -116, STAR_TEXTURE, {
      speed: { min: 70, max: 240 },
      angle: { min: 0, max: 360 },
      scale: { start: 1, end: 0 },
      lifespan: 700,
      gravityY: 140,
      emitting: false,
    });
    this.puffBurst = this.add.particles(0, -116, SPARK_TEXTURE, {
      speed: { min: 30, max: 120 },
      angle: { min: 0, max: 360 },
      scale: { start: 1.8, end: 0 },
      alpha: { start: 0.8, end: 0 },
      tint: 0x5a4a5e,
      lifespan: 650,
      emitting: false,
    });

    this.eventInner = this.add.container(cx, cy, [
      panel,
      this.eventBand,
      this.eventOwner,
      this.eventIcon,
      this.eventLabel,
      this.stressNote,
      ...this.statCells.flatMap((cell) => [cell.value, cell.delta]),
      this.eventOthers,
      next.image,
      next.label,
      this.eventSpinner,
      this.starBurst,
      this.puffBurst,
    ]);
    this.eventUi = this.add
      .container(0, 0, [this.eventDim, this.eventInner])
      .setDepth(20)
      .setVisible(false);
  }

  private buildStatusUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    this.statusDim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, DIM_COLOR, DIM_ALPHA);
    const panel = this.add
      .image(
        0,
        0,
        ensureRoundedRect(this, 'life-panel-status', WIDTH - 60, 470, 20, {
          fill: PANEL_FILL,
          stroke: ACCENT,
          raised: false,
        }),
      )
      .setAlpha(PANEL_ALPHA);
    const title = this.add
      .text(0, -205, 'ステータス', { ...TEXT_STYLE, fontSize: '28px' })
      .setOrigin(0.5);

    this.statusRows = Array.from({ length: SEAT_COUNT }, (_, row) => {
      const top = -155 + row * STATUS_ROW_HEIGHT;
      return {
        pawn: this.add
          .image(-150, top + 22, PAWN_TEXTURES[0])
          .setScale(0.8)
          .setVisible(false),
        name: this.add.text(0, top, '', { ...TEXT_STYLE, fontSize: '19px' }).setOrigin(0.5),
        job: this.add
          .text(-150, top + 48, '', { ...TEXT_STYLE, fontSize: '11px', color: DIM })
          .setOrigin(0.5)
          .setVisible(false),
        lines: [0, 1].map((line) =>
          this.add
            .text(0, top + 26 + line * 22, '', { ...TEXT_STYLE, fontSize: '15px', color: DIM })
            .setOrigin(0.5),
        ),
      };
    });

    const close = makeButton(this, 0, 190, 220, 52, 'とじる', 'primary', 24);
    this.closeStatusButton = close.image.on('pointerdown', () => this.setStatusActive(false));
    addPressEffect(this, close);

    this.statusInner = this.add.container(cx, cy, [
      panel,
      title,
      ...this.statusRows.flatMap((row) => [row.pawn, row.name, row.job, ...row.lines]),
      close.image,
      close.label,
    ]);
    this.statusUi = this.add
      .container(0, 0, [this.statusDim, this.statusInner])
      .setDepth(20)
      .setVisible(false);
  }

  private buildJobUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    this.jobDim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, DIM_COLOR, DIM_ALPHA);
    const panel = this.add
      .image(
        0,
        0,
        ensureRoundedRect(this, 'life-panel-job', WIDTH - 60, 560, 20, {
          fill: PANEL_FILL,
          stroke: ACCENT,
          raised: false,
        }),
      )
      .setAlpha(PANEL_ALPHA);
    const title = this.add
      .text(0, -240, CHOOSE_TITLE, { ...TEXT_STYLE, fontSize: '26px' })
      .setOrigin(0.5);

    this.jobRows = JOBS.map((job, index) => {
      const y = -190 + index * 54;
      const row = makeButton(this, 0, y, 340, 52, job.label, 'ghost', 20);
      row.label.setX(-150).setOrigin(0, 0.5);
      row.image.on('pointerdown', () => this.onJobPressed(job.id));
      addPressEffect(this, row);
      return {
        button: row.image,
        label: row.label,
        requirement: this.add
          .text(150, y, requirementText(job), { ...TEXT_STYLE, fontSize: '13px', color: DIM })
          .setOrigin(1, 0.5),
      };
    });

    this.jobInner = this.add.container(cx, cy, [
      panel,
      title,
      ...this.jobRows.flatMap((row) => [row.button, row.label, row.requirement]),
    ]);
    this.jobUi = this.add
      .container(0, 0, [this.jobDim, this.jobInner])
      .setDepth(20)
      .setVisible(false);
  }

  private renderJobChoice(): void {
    const state = this.state;
    const mine = this.myPlayerIndex();
    if (state === null || mine === null || mine >= state.players.length) return;

    const player = state.players[mine];
    this.jobRows.forEach((row, index) => {
      const live = canChoose(JOBS[index], player.stats, player.graduated ?? null);
      row.button.setAlpha(live ? 1 : 0.35);
      row.label.setAlpha(live ? 1 : 0.5);
      if (live) row.button.setInteractive({ useHandCursor: true });
      else row.button.disableInteractive();
    });
  }

  private setJobActive(active: boolean): void {
    if (active) this.renderJobChoice();
    if (active && !this.jobUi.visible) popIn(this, this.jobDim, this.jobInner);
    if (!active) {
      restOverlay(this, this.jobDim, this.jobInner);
      for (const row of this.jobRows) row.button.disableInteractive();
    }
    this.jobUi.setVisible(active);
    this.closeCoveredStatus(active);
    this.closeCoveredPause(active);
    this.refreshSpin();
    this.refreshBoardButtons();
  }

  private refreshJobChoice(): void {
    const open =
      !this.halted &&
      !this.animating &&
      this.pending.length === 0 &&
      !this.eventUi.visible &&
      !this.resultUi.visible &&
      !this.examUi.visible &&
      !this.handUi.visible &&
      mustChooseJob(this.room, this.clientId);
    if (open !== this.jobUi.visible) this.setJobActive(open);
    else if (open) this.renderJobChoice();
  }

  private onJobPressed(job: string): void {
    if (this.halted) return;
    if (!mustChooseJob(this.room, this.clientId)) return;

    for (const row of this.jobRows) row.button.disableInteractive();
    this.commitOrRestore(applyChoose(this.room, job), () => this.refreshJobChoice(), 'choose');
  }

  private buildExamUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    this.examDim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, DIM_COLOR, DIM_ALPHA);
    const panel = this.add
      .image(
        0,
        0,
        ensureRoundedRect(this, 'life-panel-exam', WIDTH - 80, 240, 20, {
          fill: PANEL_FILL,
          stroke: ACCENT,
          raised: false,
        }),
      )
      .setAlpha(PANEL_ALPHA);
    const title = this.add
      .text(0, -75, EXAM_TITLE, { ...TEXT_STYLE, fontSize: '26px' })
      .setOrigin(0.5);
    this.examBar = this.add
      .text(0, -20, '', { ...TEXT_STYLE, fontSize: '18px', color: ACCENT_TEXT_CSS })
      .setOrigin(0.5);

    const button = makeButton(this, 0, 55, 240, 56, EXAM_THROW_LABEL, 'primary', 22);
    button.image.on('pointerdown', () => this.onExamPressed());
    addPressEffect(this, button);
    this.examButton = button.image;

    this.examInner = this.add.container(cx, cy, [
      panel,
      title,
      this.examBar,
      button.image,
      button.label,
    ]);
    this.examUi = this.add
      .container(0, 0, [this.examDim, this.examInner])
      .setDepth(20)
      .setVisible(false);
  }

  private renderExam(): void {
    const state = this.state;
    const mine = this.myPlayerIndex();
    if (state === null || mine === null || mine >= state.players.length) return;

    repaintText(this.examBar, examBarText(state.players[mine].stats.smart));
    this.examButton.setInteractive({ useHandCursor: true });
  }

  private setExamActive(active: boolean): void {
    if (active) this.renderExam();
    if (active && !this.examUi.visible) popIn(this, this.examDim, this.examInner);
    if (!active) {
      restOverlay(this, this.examDim, this.examInner);
      this.examButton.disableInteractive();
    } else {
      this.examButton.setInteractive({ useHandCursor: true });
    }
    this.examUi.setVisible(active);
    this.closeCoveredStatus(active);
    this.closeCoveredPause(active);
    this.refreshSpin();
    this.refreshBoardButtons();
  }

  private refreshExam(): void {
    const open =
      !this.halted &&
      !this.animating &&
      this.pending.length === 0 &&
      !this.eventUi.visible &&
      !this.resultUi.visible &&
      !this.jobUi.visible &&
      !this.handUi.visible &&
      mustExamNow(this.room, this.clientId);
    if (open !== this.examUi.visible) this.setExamActive(open);
    else if (open) this.renderExam();
  }

  private onExamPressed(): void {
    if (this.halted) return;
    if (!mustExamNow(this.room, this.clientId)) return;

    this.examButton.disableInteractive();
    const roll = rollRoulette(Math.random);
    this.commitOrRestore(applyExam(this.room, roll), () => this.refreshExam(), 'exam');
  }

  private buildResultUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    this.resultDim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, DIM_COLOR, DIM_ALPHA);
    const panel = this.add
      .image(
        0,
        0,
        ensureRoundedRect(this, 'life-panel-result', WIDTH - 80, 420, 20, {
          fill: PANEL_FILL,
          stroke: ACCENT,
          raised: false,
        }),
      )
      .setAlpha(PANEL_ALPHA);
    const title = this.add
      .text(0, -170, 'ゴール！', { ...TEXT_STYLE, fontSize: '34px', color: ACCENT_TEXT_CSS })
      .setOrigin(0.5);

    this.resultRows = Array.from({ length: SEAT_COUNT }, (_, row) =>
      this.add
        .text(0, -100 + row * 34, '', { ...TEXT_STYLE, fontSize: `${RESULT_ROW_SIZE}px` })
        .setOrigin(0.5),
    );
    this.resultMedals = Array.from({ length: SEAT_COUNT }, (_, row) =>
      this.add
        .image(RESULT_MEDAL_X, -100 + row * 34, MEDAL_ICON)
        .setDisplaySize(RESULT_MEDAL_SIZE, RESULT_MEDAL_SIZE)
        .setVisible(false),
    );

    this.bestText = this.add
      .text(0, 56, '', { ...TEXT_STYLE, fontSize: '20px', color: DIM })
      .setOrigin(0.5);

    const reset = makeButton(this, 0, 116, 220, 56, 'リセット', 'primary', 24);
    this.resetButton = reset.image.on('pointerdown', () => this.commitReset());
    addPressEffect(this, reset);

    const toMenu = makeButton(this, 0, 182, 220, 56, 'メニューへ', 'ghost', 24);
    this.toMenuButton = toMenu.image.on('pointerdown', () => {
      this.leaving = true;
      this.scene.start('Menu');
    });
    addPressEffect(this, toMenu);

    this.confetti = this.add.particles(0, -240, CONFETTI_TEXTURE, {
      x: { min: -160, max: 160 },
      speedY: { min: 120, max: 240 },
      speedX: { min: -40, max: 40 },
      rotate: { min: 0, max: 360 },
      tint: [0xffb347, 0x7ddf8f, 0x8fc7ff, 0xff8a8a],
      scale: { min: 0.7, max: 1.2 },
      lifespan: 2200,
      quantity: 2,
      emitting: false,
    });

    this.resultInner = this.add.container(cx, cy, [
      panel,
      title,
      ...this.resultRows,
      ...this.resultMedals,
      this.bestText,
      reset.image,
      reset.label,
      toMenu.image,
      toMenu.label,
      this.confetti,
    ]);
    this.resultUi = this.add
      .container(0, 0, [this.resultDim, this.resultInner])
      .setDepth(20)
      .setVisible(false);
  }

  private commitReset(): void {
    void commitRoom(resetRoom(this.room), this.room.version).catch((error) => {
      console.warn('reset rejected', error);
    });
  }

  private setStatusActive(active: boolean): void {
    if (active) this.renderStatus();
    if (active && !this.statusUi.visible) popIn(this, this.statusDim, this.statusInner);
    if (!active) restOverlay(this, this.statusDim, this.statusInner);
    this.statusUi.setVisible(active);
    if (active) this.closeStatusButton.setInteractive({ useHandCursor: true });
    else this.closeStatusButton.disableInteractive();
    this.closeCoveredPause(active);
    this.refreshSpin();
    this.refreshBoardButtons();
    if (!active) this.refreshJobChoice();
    if (!active) this.refreshExam();
  }

  private buildHandUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    this.handDim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, DIM_COLOR, DIM_ALPHA);
    const panel = this.add
      .image(
        0,
        0,
        ensureRoundedRect(this, 'life-panel-hand', WIDTH - 60, 420, 20, {
          fill: PANEL_FILL,
          stroke: ACCENT,
          raised: false,
        }),
      )
      .setAlpha(PANEL_ALPHA);
    this.handTitle = this.add
      .text(0, -170, 'カード', { ...TEXT_STYLE, fontSize: '28px' })
      .setOrigin(0.5);
    this.handRows = this.add.container(0, 0);

    const close = makeButton(this, 0, 165, 220, 52, 'とじる', 'primary', 24);
    this.closeHandButton = close.image.on('pointerdown', () => this.onHandBack());
    this.closeHandLabel = close.label;
    addPressEffect(this, close);

    this.handInner = this.add.container(cx, cy, [
      panel,
      this.handTitle,
      this.handRows,
      close.image,
      close.label,
    ]);
    this.handUi = this.add
      .container(0, 0, [this.handDim, this.handInner])
      .setDepth(20)
      .setVisible(false);
  }

  private renderHandPanel(): void {
    this.handRows.removeAll(true);
    this.handButtons = [];
    repaintText(
      this.handTitle,
      this.handMode === 'target' ? 'だれに？' : this.handMode === 'face' ? 'どの目？' : 'カード',
    );
    repaintText(this.closeHandLabel, this.handMode === 'hand' ? 'とじる' : 'もどる');

    if (this.handMode === 'target') this.buildTargetPicker();
    else if (this.handMode === 'face') this.buildFacePicker();
    else this.buildHandList();
  }

  private addHandButton(spec: {
    x: number;
    y: number;
    width: number;
    height: number;
    text: string;
    fontSize: number;
    live?: boolean;
    onPress: () => void;
  }): Button {
    const live = spec.live !== false;
    const button = makeButton(
      this,
      spec.x,
      spec.y,
      spec.width,
      spec.height,
      spec.text,
      'ghost',
      spec.fontSize,
    );
    button.image.setAlpha(live ? 1 : 0.35);
    button.label.setAlpha(live ? 1 : 0.5);
    if (live) {
      button.image.setInteractive({ useHandCursor: true }).on('pointerdown', spec.onPress);
      addPressEffect(this, button);
    }
    this.handRows.add([button.image, button.label]);
    this.handButtons.push(button.image);
    return button;
  }

  private buildHandList(): void {
    const state = this.state;
    if (state === null) return;
    const { rows, price, canBuyNow } = handPanel(state);

    rows.forEach((row, index) => {
      const y = HAND_ROW_TOP + index * HAND_ROW_HEIGHT;
      this.handRows.add(
        this.add
          .text(-140, y, row.label, { ...TEXT_STYLE, fontSize: '19px' })
          .setOrigin(0, 0.5)
          .setAlpha(row.live ? 1 : 0.5),
      );
      this.addHandButton({
        x: 105,
        y,
        width: 110,
        height: 44,
        text: 'つかう',
        fontSize: 18,
        live: row.live,
        onPress: () => this.onCardPressed(row.id, row.kind),
      });
    });

    this.handRows.add(
      this.add
        .image(-140, HAND_SHOP_Y, STAT_ICONS.money)
        .setOrigin(0, 0.5)
        .setDisplaySize(18, 18)
        .setTint(DAY_INK),
    );
    this.handRows.add(
      this.add
        .text(-114, HAND_SHOP_Y, String(price), { ...TEXT_STYLE, fontSize: '19px' })
        .setOrigin(0, 0.5),
    );
    this.addHandButton({
      x: 105,
      y: HAND_SHOP_Y,
      width: 110,
      height: 44,
      text: 'かう',
      fontSize: 18,
      live: canBuyNow,
      onPress: () => this.onBuyPressed(),
    });
  }

  private buildTargetPicker(): void {
    const state = this.state;
    if (state === null) return;

    targetOptions(state).forEach((option, index) => {
      const button = this.addHandButton({
        x: 0,
        y: HAND_ROW_TOP + index * HAND_ROW_HEIGHT,
        width: 300,
        height: 48,
        text: option.name,
        fontSize: 20,
        onPress: () => this.onTargetPressed(option.index),
      });
      button.label.setColor(PLAYER_TEXT_CSS[seatOfPlayer(this.room, option.index) ?? option.index]);
    });
  }

  private buildFacePicker(): void {
    for (let face = 1; face <= ROULETTE_MAX; face++) {
      const cell = face - 1;
      this.addHandButton({
        x: -100 + (cell % 3) * 100,
        y: -80 + Math.floor(cell / 3) * 76,
        width: 84,
        height: 60,
        text: String(face),
        fontSize: 26,
        onPress: () => this.onFacePressed(face),
      });
    }
  }

  private setHandActive(active: boolean): void {
    if (active) {
      this.handMode = 'hand';
      this.pendingCard = null;
      this.renderHandPanel();
    }
    if (active && !this.handUi.visible) popIn(this, this.handDim, this.handInner);
    if (!active) {
      restOverlay(this, this.handDim, this.handInner);
      for (const button of this.handButtons) button.disableInteractive();
      this.closeHandButton.disableInteractive();
      this.handMode = 'hand';
      this.pendingCard = null;
    } else {
      this.closeHandButton.setInteractive({ useHandCursor: true });
    }
    this.handUi.setVisible(active);
    this.closeCoveredStatus(active);
    this.closeCoveredPause(active);
    this.refreshSpin();
    this.refreshBoardButtons();
    if (!active) {
      this.refreshJobChoice();
      this.refreshExam();
    }
  }

  private buildPauseUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    const pauseKey = ensureRoundedRect(
      this,
      'life-btn-pause',
      PAUSE_BUTTON_SIZE,
      PAUSE_BUTTON_SIZE,
      PAUSE_BUTTON_SIZE / 2,
      { fill: 0xffffff, stroke: ACCENT, shadow: true },
    );
    this.add
      .image(PAUSE_BUTTON_X, PAUSE_BUTTON_Y, pauseKey)
      .setDepth(15)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.setPauseActive(true));
    this.add
      .rectangle(
        PAUSE_BUTTON_X - PAUSE_BAR_GAP / 2,
        PAUSE_BUTTON_Y,
        PAUSE_BAR_WIDTH,
        PAUSE_BAR_HEIGHT,
        PAUSE_BAR_FILL,
      )
      .setDepth(16);
    this.add
      .rectangle(
        PAUSE_BUTTON_X + PAUSE_BAR_GAP / 2,
        PAUSE_BUTTON_Y,
        PAUSE_BAR_WIDTH,
        PAUSE_BAR_HEIGHT,
        PAUSE_BAR_FILL,
      )
      .setDepth(16);

    this.pauseDim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, DIM_COLOR, DIM_ALPHA);
    const panel = this.add
      .image(
        0,
        0,
        ensureRoundedRect(this, 'life-panel-pause', WIDTH - 100, 320, 20, {
          fill: PANEL_FILL,
          stroke: ACCENT,
          raised: false,
        }),
      )
      .setAlpha(PANEL_ALPHA);
    const title = this.add
      .text(0, -110, 'きゅうけい', { ...TEXT_STYLE, fontSize: '26px' })
      .setOrigin(0.5);

    const menu = makeButton(this, 0, -30, 220, 56, 'メニューへ', 'ghost', 22);
    this.pauseMenuButton = menu.image.on('pointerdown', () => {
      this.leaving = true;
      this.scene.start('Menu');
    });
    addPressEffect(this, menu);

    const reset = makeButton(this, 0, 40, 220, 56, 'リセット', 'ghost', 22);
    this.boardResetButton = reset.image.on('pointerdown', () => this.commitReset());
    addPressEffect(this, reset);

    const close = makeButton(this, 0, 110, 220, 52, 'とじる', 'primary', 24);
    this.closePauseButton = close.image.on('pointerdown', () => this.setPauseActive(false));
    addPressEffect(this, close);

    this.pauseInner = this.add.container(cx, cy, [
      panel,
      title,
      menu.image,
      menu.label,
      reset.image,
      reset.label,
      close.image,
      close.label,
    ]);
    this.pauseUi = this.add
      .container(0, 0, [this.pauseDim, this.pauseInner])
      .setDepth(20)
      .setVisible(false);
  }

  private setPauseActive(active: boolean): void {
    if (active && !this.pauseUi.visible) popIn(this, this.pauseDim, this.pauseInner);
    if (!active) restOverlay(this, this.pauseDim, this.pauseInner);
    this.pauseUi.setVisible(active);
    if (active) this.pauseDim.setInteractive();
    else this.pauseDim.disableInteractive();
    if (active) this.pauseMenuButton.setInteractive({ useHandCursor: true });
    else this.pauseMenuButton.disableInteractive();
    if (active) this.closePauseButton.setInteractive({ useHandCursor: true });
    else this.closePauseButton.disableInteractive();
    this.refreshSpin();
    this.refreshBoardButtons();
  }

  private refreshCardsButton(): void {
    const mine = this.myPlayerIndex();
    const seated = mine !== null;
    this.cardsButton.setVisible(seated);
    this.cardsLabel.setVisible(seated);
    this.cardsCount.setVisible(seated);

    const state = this.state;
    const player =
      state !== null && mine !== null && mine < state.players.length ? state.players[mine] : null;
    this.cardsCount.setText(player === null ? '' : `${handOf(player).length}まい`);

    const covered =
      this.eventUi.visible ||
      this.resultUi.visible ||
      this.statusUi.visible ||
      this.jobUi.visible ||
      this.examUi.visible ||
      this.handUi.visible ||
      this.pauseUi.visible;
    const live =
      seated &&
      !this.halted &&
      !this.animating &&
      this.pending.length === 0 &&
      !covered &&
      canUseCards(this.room, this.clientId);

    this.cardsButton.setAlpha(live ? 1 : 0.4);
    this.cardsLabel.setAlpha(live ? 1 : 0.5);
    this.cardsCount.setAlpha(live ? 1 : 0.5);
    if (live) this.cardsButton.setInteractive({ useHandCursor: true });
    else this.cardsButton.disableInteractive();
  }

  private refreshRestButton(): void {
    const mine = this.myPlayerIndex();
    const state = this.state;
    const player =
      state !== null && mine !== null && mine < state.players.length ? state.players[mine] : null;
    const offered = player !== null && player.stats.stress >= REST_STRESS_MIN;
    this.restButton.setVisible(offered);
    this.restLabel.setVisible(offered);

    const covered =
      this.eventUi.visible ||
      this.resultUi.visible ||
      this.statusUi.visible ||
      this.jobUi.visible ||
      this.examUi.visible ||
      this.handUi.visible ||
      this.pauseUi.visible;
    const live =
      offered &&
      !this.halted &&
      !this.animating &&
      !this.tumbling &&
      this.pending.length === 0 &&
      !covered &&
      canRestNow(this.room, this.clientId);

    this.restButton.setAlpha(live ? 1 : 0.4);
    this.restLabel.setAlpha(live ? 1 : 0.5);
    if (live) this.restButton.setInteractive({ useHandCursor: true });
    else this.restButton.disableInteractive();
  }

  private onRestPressed(): void {
    if (this.halted) return;
    if (!canRestNow(this.room, this.clientId)) return;

    this.restButton.disableInteractive();
    this.cardsButton.disableInteractive();
    this.setSpinMode('disabled');
    this.commitOrRestore(
      applyRest(this.room),
      () => {
        this.refreshSpin();
        this.refreshRestButton();
        this.refreshCardsButton();
      },
      'rest',
    );
  }

  private onCardsPressed(): void {
    if (this.halted) return;
    if (!canUseCards(this.room, this.clientId)) return;
    this.setHandActive(true);
  }

  private onCardPressed(id: string, kind: CardKind): void {
    if (kind === 'attack' || id === 'aim') {
      this.pendingCard = id;
      this.handMode = kind === 'attack' ? 'target' : 'face';
      this.renderHandPanel();
      return;
    }
    this.commitCard(applyPlay(this.room, { card: id }), 'play');
  }

  private onTargetPressed(target: number): void {
    const card = this.pendingCard;
    if (card === null) return;
    this.commitCard(applyPlay(this.room, { card, target }), 'play');
  }

  private onFacePressed(face: number): void {
    const card = this.pendingCard;
    if (card === null) return;
    this.commitCard(applyPlay(this.room, { card, face }), 'play');
  }

  private onBuyPressed(): void {
    this.commitCard(applyBuy(this.room, Math.random()), 'buy');
  }

  private onHandBack(): void {
    if (this.handMode === 'hand') {
      this.setHandActive(false);
      return;
    }
    this.handMode = 'hand';
    this.pendingCard = null;
    this.renderHandPanel();
  }

  private commitCard(next: Room, what: string): void {
    if (this.halted) return;
    if (!canUseCards(this.room, this.clientId)) return;

    this.setHandActive(false);
    this.cardsButton.disableInteractive();
    this.commitOrRestore(next, () => this.refreshCardsButton(), what);
  }

  private refreshBoardButtons(): void {
    const live = boardButtons({
      event: this.eventUi.visible,
      result: this.resultUi.visible,
      status: this.statusUi.visible,
      job: this.jobUi.visible,
      exam: this.examUi.visible,
      hand: this.handUi.visible,
    });

    if (live.reset && this.pauseUi.visible) {
      this.boardResetButton.setInteractive({ useHandCursor: true });
    } else {
      this.boardResetButton.disableInteractive();
    }

    this.refreshCardsButton();
    this.refreshRestButton();

    if (live.status && !this.animating && !this.pauseUi.visible) {
      this.statusButton.setInteractive({ useHandCursor: true });
    } else {
      this.statusButton.disableInteractive();
    }
  }

  private setEventActive(active: boolean): void {
    if (active && !this.eventUi.visible) popIn(this, this.eventDim, this.eventInner);
    if (!active) restOverlay(this, this.eventDim, this.eventInner);
    this.eventUi.setVisible(active);
    if (!active) {
      this.nextButton.disableInteractive();
      this.setSpinnerActive(false);
    }
    this.closeCoveredStatus(active);
    this.closeCoveredHand(active);
    this.closeCoveredPause(active);
    this.refreshBoardButtons();
  }

  private setResultActive(active: boolean): void {
    if (active && !this.resultUi.visible) {
      popIn(this, this.resultDim, this.resultInner);
      this.silenceBgm();
    }
    if (!active) {
      this.finishCeremony();
      this.confettiStop?.remove();
      this.confettiStop = null;
      this.confetti.stop();
    }
    if (!active) restOverlay(this, this.resultDim, this.resultInner);
    this.resultUi.setVisible(active);
    if (active) {
      this.resetButton.setInteractive({ useHandCursor: true });
      this.toMenuButton.setInteractive({ useHandCursor: true });
    } else {
      this.resetButton.disableInteractive();
      this.toMenuButton.disableInteractive();
    }
    this.closeCoveredStatus(active);
    this.closeCoveredHand(active);
    this.closeCoveredPause(active);
    this.refreshBoardButtons();
  }

  private closeCoveredStatus(active: boolean): void {
    if (active && this.statusUi.visible) this.setStatusActive(false);
  }

  private closeCoveredHand(active: boolean): void {
    if (active && this.handUi.visible) this.setHandActive(false);
  }

  private closeCoveredPause(active: boolean): void {
    if (active && this.pauseUi.visible) this.setPauseActive(false);
  }
}
