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
/**
 * The bright accent's CSS spelling — for every border/fill/stroke use here
 * (via the numeric ACCENT above) and, since the floating splashes below
 * grew a stroke of their own, for their text too. It no longer needs its
 * own darkened stand-in there: a stroke (`FLOAT_STROKE_CSS`, from
 * `lifeChrome.ts`) now makes the *stroke colour* the effective background
 * behind that text, not whatever grass or sky the board happens to be
 * showing, so the fill is free to stay this bright. See `ACCENT_TEXT_CSS`
 * below for the one place that still needs a darker ink instead.
 */
export const ACCENT_CSS = '#ffb347';
/**
 * ACCENT_CSS as ink, for the two sites that set it as *text* colour on a
 * real panel with nothing else behind it — 入試's required-score bar and
 * ゴール！'s own title, both on `PANEL_FILL`. ACCENT_CSS itself measured
 * 1.78:1 there, the same fill-doubles-as-ink defect PLAYER_TEXT_CSS exists
 * to close for the seat colours, just for the board's own accent.
 *
 * This used to also cover the four floating splashes (stage-advance, 就職,
 * カード/きゅうけい/給料, 入試's verdict), which draw no stroke, shadow or
 * backing plate — bare `add.text`/`add.container` calls straight over
 * whatever the board is showing (checked, not assumed). Against those,
 * ACCENT_CSS measured 1.06–2.27:1 across the five stage palettes, and no
 * ink held to a *panel* target (this one) can also clear 4.5:1 against
 * 社会人's own dusk-olive grass without going practically black
 * (`#1f1200`-ish) — which stops reading as amber at all. That is a missing
 * *surface*, not a colour problem: the splashes now carry `FLOAT_STROKE_CSS`
 * instead, and read `ACCENT_CSS` directly (see its own comment above).
 *
 * Freed from also having to survive grass, this can go back to reading as
 * amber: clears 4.5:1 against plain white (4.96:1) and the worst-case
 * composited panel (4.61:1), both with real margin, at a much brighter
 * value than the `#603800` this used to be forced to.
 */
export const ACCENT_TEXT_CSS = '#a36000';
/** A gain's delta, on the event popup's white stat grid — measured at 3.33:1 against plain white and 3.09:1 against the worst-case composited panel; darkened again, past the old night-panel mint's first (insufficient) correction, to clear 4.5:1 against both (5.20:1 / 4.83:1). */
export const GAIN = '#317a53';
/** A loss's delta (and the stress warning line), on the same white grid — measured at 4.14:1 against plain white and 3.84:1 against the worst-case composited panel, both still under 4.5:1 despite the old night-panel coral's first correction. Darkened again to 5.32:1 / 4.94:1. */
export const LOSS = '#b24a3f';
/**
 * A muted secondary label sitting on a real panel or a button's own opaque
 * fill — `cardsCount`, the stat card, every modal's dim labels. Was a bare
 * `#7f93b3` literal, hand-typed here and again in `LifeLobbyScene` — the
 * exact duplication `CARD_STRESS_WARN_HEX`'s own comment above warns
 * against, just for a different value, and it was never retuned when this
 * file's panels went from a dark theme to a near-white one: measured at
 * 3.12:1 against plain white and 2.90:1 against the worst-case composited
 * panel. `DIM_INK_CSS` (see lifeChrome.ts) clears both; imported here
 * instead of redeclared so the two files can no longer drift apart.
 *
 * Not for a label that floats directly over board art with nothing else
 * behind it — the exam splash's own detail line uses `DIM_FLOAT_CSS` and a
 * stroke instead; see that constant's own comment. (`stageText` used to as
 * well, before it moved onto the header's own white banner — see
 * `buildHeader`.)
 */
const DIM = DIM_INK_CSS;
/** The near-white every panel sits on. */
const PANEL_FILL = 0xffffff;
/**
 * How opaque a panel reads over its dim — just short of solid, matching
 * every other panel in this file. Exported so a colour-contrast test can
 * composite against the real value rather than a copy that could drift.
 */
export const PANEL_ALPHA = 0.96;
/**
 * The scrim behind every overlay, at DIM_ALPHA (see lifeChrome.ts) —
 * exported for the same reason as PANEL_ALPHA: a panel never actually sits
 * on the raw backdrop, it sits on this composited over it, and a contrast
 * test has to measure against that, not against pure white.
 */
export const DIM_COLOR = 0x06121f;
/**
 * ストレス's value on the white stat card, once it reaches STRESS_LIMIT —
 * LOSS alone reads too pale there even at its darkened value. Both spellings
 * derive from one number so the stat text and the bar beside it, which reads
 * the number directly, cannot drift apart — the same number is also that
 * bar's own fill, a second job the darkening below has to keep working for.
 * Exported, like DIM_COLOR and PANEL_ALPHA above, so a test can pin the two
 * spellings against each other rather than trusting a copy that could drift.
 *
 * Measured at 4.38:1 against the white card — under 4.5:1 by a hair.
 * Darkened, same hue, to 4.75:1.
 */
export const CARD_STRESS_WARN_HEX = 0xcc4242;
export const CARD_STRESS_WARN = cssColor(CARD_STRESS_WARN_HEX);

/**
 * Every life icon is rasterised at this square size and scaled down where it
 * is drawn, so one texture serves the tile, the popup, and the HUD crisply.
 */
const ICON_TEXTURE_SIZE = 96;
/** The thrown die at rest over the board, in display pixels. */
export const DIE_SIZE = 72;
const DIE_SCALE = DIE_SIZE / ICON_TEXTURE_SIZE;
/**
 * Where the die rests: the open middle of the serpentine, horizontally
 * centred, so the throw happens where the player is already looking.
 *
 * It used to sit at the canvas's bottom-left, over サイコロを振る — placed
 * there to keep its shadow inside the canvas while overlapping the button as
 * little as possible. That solved for the wrong thing. The die is
 * setVisible(false) at rest and only appears while it is in the air, so its
 * *only* job is to be seen for those few hundred milliseconds — and down
 * there it was drawn behind the stat card and under the button, invisible in
 * play. Found by playing the game, not by any test; the two in
 * lifeStatus.test.ts now pin it.
 *
 * Between rows two and three the gap is 88px against a die that needs 89
 * with its shadow, so it grazes a chip by ~6px mid-throw. That is fine: the
 * die is transient and lands on top, and a roll that briefly covers a square
 * reads as a dice roll rather than as a mistake.
 */
export const DIE_X = 210;
export const DIE_Y = 430;
const DIE_SHADOW_ALPHA = 0.35;
/** How far the shadow's own bottom falls below the die's centre. */
export const DIE_SHADOW_DROP = DIE_SIZE / 2 + 8 + 9;
/** How high the toss carries the die above its rest point. */
const THROW_HEIGHT = 130;
const THROW_DURATION = 620;
/** Face-flick cadence while the die tumbles in hand. */
const TUMBLE_TICK = 90;
/**
 * How long a watcher sees the die tumble before a throw they didn't start.
 *
 * The same floor `canThrow` holds なげる！ against on the throwing device, so
 * the die that is actually in a player's hand rolls for at least as long as
 * the copy every other table sees — see TUMBLE_FLOOR_MS for both jobs.
 */
const PRE_THROW_TUMBLE = TUMBLE_FLOOR_MS;
/** The settled face holds this long before the die fades and the walk starts. */
const THROW_HOLD = 380;
/**
 * How often the board re-asks whether the table has gone quiet.
 *
 * A poll rather than an event because the condition *is* the absence of
 * events: nothing fires when nothing happens. One second is far finer than
 * STALL_MS needs and costs a comparison, so the banner turns over within a
 * second of the threshold rather than up to a threshold late.
 */
const STALL_TICK = 1000;
/** One square's worth of token movement. */
const HOP_DURATION = 120;

/**
 * The ring's own breathing: how far its alpha falls, and how long one half
 * of that takes.
 *
 * A pulse rather than a steady outline, because the ring's whole job is to
 * be *found* — on a board of four students, a busy backdrop and a hand of
 * cards, a mark that never moves is a mark an eye skims past. Slow enough
 * not to compete with the die or the walk.
 */
const YOU_RING_DIM = 0.45;
const YOU_RING_PULSE = 780;

/** The path ribbon's stroke width, in board pixels. */
const RIBBON_WIDTH = 54;
/** How solid the ribbon reads against the backdrop — a wash, not a stroke. */
const RIBBON_ALPHA = 0.38;

/**
 * How long a write may be in flight before the button that started it comes
 * back. Well past any round trip a phone on a working connection makes, and
 * short enough that a player whose connection is *not* working is not left
 * tapping a dead button — see `commitOrRestore` for why a Firestore
 * transaction can hang rather than fail.
 */
const COMMIT_STALLED_MS = 6000;

/** One full turn of the waiting ring. */
const SPINNER_TURN = 900;

/**
 * The header: 青春 wordmark top-left, the stage name in a white banner with
 * a pink underline, and the turn banner below it — per the redesign spec's
 * HUD section. All three sit above the board band and below ⏸
 * (PAUSE_BUTTON_X/Y below): the wordmark and both banners are centred or
 * left-aligned well clear of ⏸'s own x-range (364–408), so the two never
 * compete for the same pixels even though their y-ranges overlap.
 *
 * The header's own bottom edge (TURN_BANNER_Y + TURN_BANNER_HEIGHT/2 = 150)
 * sits 39px clear of the board's own top edge — tileCenter(0) is (44, 218)
 * and スタート's cap is CHIP_SIZE+14 (58) across, so its top edge is 189.
 */
const WORDMARK_X = 20;
const WORDMARK_Y = 30;

/** The stage name's own banner, and the pink bar directly under it. */
const STAGE_BANNER_Y = 66;
const STAGE_BANNER_WIDTH = 200;
const STAGE_BANNER_HEIGHT = 32;
const STAGE_UNDERLINE_HEIGHT = 4;
/**
 * ゴール's own pink (see lifeTextures.ts's endpoint fills) — the one pink
 * already in the day palette, reused here rather than inventing a second.
 */
const STAGE_UNDERLINE_FILL = 0xef6f8e;

/** The turn banner: the portrait on the left, the existing turn text to its right. */
const TURN_BANNER_Y = 122;
const TURN_BANNER_WIDTH = 260;
const TURN_BANNER_HEIGHT = 56;
/** The portrait's own circle, inset from the turn banner's left edge. */
const PORTRAIT_RADIUS = 19;
const PORTRAIT_X = WIDTH / 2 - TURN_BANNER_WIDTH / 2 + 16 + PORTRAIT_RADIUS;
const PORTRAIT_Y = TURN_BANNER_Y;
/** How much bigger than its native size the portrait draws the pawn — a
 *  close-up crop needs more scale than the on-board token does. */
const PORTRAIT_SCALE = 1.4;
/** The ring around the portrait, tinted to the seat whose turn it is. */
const PORTRAIT_RING_WIDTH = 3;
/** Where the turn text sits: centred in the banner's own remaining width,
 *  right of the portrait, not the banner's full centre. */
const TURN_TEXT_X =
  (PORTRAIT_X + PORTRAIT_RADIUS + 12 + (WIDTH / 2 + TURN_BANNER_WIDTH / 2 - 16)) / 2;

/** How long the stage splash holds before the new board fades in under it. */
const STAGE_SPLASH_HOLD = 900;
/** Tokens glide back to スタート under the splash in this long. */
const STAGE_RETURN_DURATION = 300;

/**
 * What a spent おまもり says over the board. The landing's event was never
 * drawn, so without this the square reads as an empty one and the charm looks
 * like it did nothing.
 */
const SHIELD_SPLASH = 'おまもりはつどう';
/**
 * What a カードマス landing says instead of the popup it never opens: the
 * square deals a card, not an event, so without this the drawer's own badge
 * tick is the only sign a card changed hands — and an attack card aimed at
 * someone else at the table would land with no announcement at all.
 */
const CARD_DRAWN_PREFIX = 'カードをひいた\n';
/**
 * What a カードマス says when the lander's hand was already full. The square
 * deals nothing by rule, so without this the landing is byte-for-byte an
 * empty one: the token hops onto the teal square and the turn ends with no
 * card, no popup and no line, which reads as a broken board rather than a
 * hand with no room. Keyed off the log's own `handFull`, so the lander and
 * every watcher play the same beat.
 */
const HAND_FULL_SPLASH = 'てもちがいっぱい';
/** The play splash's connective: 「◯◯が(カード)をつかった」. */
const CARD_USED_SUFFIX = 'をつかった';
/** How that splash names an attack card's victim, on a line of its own. */
const CARD_TARGET_ARROW = '→ ';
/**
 * The 給料マス splash: 「◯◯に\nきゅうりょう」 over what the walk collected.
 *
 * Shaped like the rest splash below — name, what happened, then the one stat
 * that moved — because it is the same kind of beat: a number the player is
 * owed an explanation for, drawn where the popup would be.
 */
const PAID_SPLASH_SUFFIX = 'に\nきゅうりょう';
/** The rest splash: 「◯◯はひとやすみ」 over what the break shed. */
const REST_SPLASH_SUFFIX = 'はひとやすみ';
/** The size a result row is drawn at when it fits, and its floor when not. */
/** How long one rank holds the screen before the next arrives. */
const CEREMONY_GAP = 700;
/**
 * The extra beat before 1位. Longer than CEREMONY_GAP on purpose — it is the
 * drum roll, and a winner arriving on the same cadence as the runners-up is
 * just the next row.
 */
const CEREMONY_DRUMROLL = 1200;
/** How long a revealed rank's total takes to count up to its score. */
const CEREMONY_COUNT_UP = 520;
/** How long a revealed rank's row and medal take to fade up. */
const CEREMONY_FADE = 220;
/** How long the winner's confetti keeps falling. */
const CONFETTI_HOLD = 1600;
const RESULT_ROW_SIZE = 20;
/**
 * Small, but still the panel's own type rather than a scaled-down texture —
 * only a row carrying a full name, a large family and several awards at once
 * ever reaches it.
 */
const RESULT_ROW_MIN_SIZE = 10;
/** Where the rank medal sits, and how big, in the result panel's own space. */
const RESULT_MEDAL_X = -150;
const RESULT_MEDAL_SIZE = 24;
/** Clear air between the medal and the row that starts after it. */
const RESULT_MEDAL_GAP = 8;
/**
 * The width a result row is fitted to.
 *
 * Not the panel's own width: the rows are centred on x=0 while the medal
 * hangs off to the left at RESULT_MEDAL_X, and the medals are added to the
 * container *after* the rows, so they draw on top. A row fitted to the full
 * panel spans far enough left to run under the medal, which then covers the
 * rank it belongs to. Fitting to twice the distance from centre to the
 * medal's inner edge reserves that column, so the two never overlap however
 * long the name, family and awards run.
 */
const RESULT_ROW_WIDTH = 2 * (-(RESULT_MEDAL_X + RESULT_MEDAL_SIZE / 2) - RESULT_MEDAL_GAP);

/**
 * The stat card: six stats, three to a row, on one white panel.
 *
 * CARD_Y/CARD_HEIGHT (and, below, STAT_ROW_Y/CARD_HINT_Y, which are
 * absolute y-coordinates rather than offsets from CARD_Y and so have to
 * move with it by hand) were shrunk and raised together from the values
 * task 10 shipped (CARD_Y 740, CARD_HEIGHT 148, STAT_ROW_Y [702, 770],
 * CARD_HINT_Y 800) to make room below for the turn buttons' own safe-area
 * fix — see SPIN_BUTTON_Y's comment for the numbers that forced this.
 * Internal offsets (row positions, the hint) are the old ones scaled by
 * the new/old half-height ratio (60/74 ≈ 0.81), not independently chosen,
 * so the card's internal proportions read the same, just smaller.
 *
 * Top edge (655) sits 12px clear of the board's own goal cap (see
 * lifeChrome.ts's board-band comment: the last tile centres at y=614, and
 * an endpoint cap is CHIP_SIZE+14 — 58 — so its bottom edge is 643, not
 * 614). Bottom edge (775) sits 18px clear of the turn buttons' own visible
 * top face (793) — 2px past the 16px this file's own layout asks for
 * elsewhere.
 */
const CARD_X = 210;
export const CARD_Y = 715;
const CARD_WIDTH = 380;
export const CARD_HEIGHT = 120;
const STAT_COLUMNS = 3;
const STAT_COLUMN_GAP = 126;
const STAT_ROW_Y = [684, 739];
/** The tap hint, inside the card's lower edge. */
const CARD_HINT_Y = 764;
/** ストレス's own small bar, right of its value — how close it sits to STRESS_LIMIT. */
const STRESS_BAR_WIDTH = 38;
const STRESS_BAR_HEIGHT = 6;
/** Each stat disc's colour, from the approved mockup, in STAT_KEYS order. */
const STAT_DISC_TINTS: Record<StatKey, number> = {
  money: 0xf0b429,
  smart: 0x5b9bd8,
  beauty: 0xf07aa0,
  art: 0xc08457,
  sport: 0x5aab7a,
  stress: 0x8a93b8,
};
/** How faint each disc's tint sits behind its white icon. */
const DISC_TINT_ALPHA = 0.16;

/**
 * The three turn actions: 20px margins, 10px gaps.
 *
 * SPIN_BUTTON_Y is an inset from the bottom of the canvas — safe-area
 * clearance lives in-scene, same as every other bottom-anchored constant
 * in this file — and task 10 (which replaced the old `HEIGHT - 82`/56px
 * layout with today's card-plus-buttons one) dropped that comment along
 * with the coordinate, without working out what the old placement had
 * actually reserved. Reconstructed here: `HEIGHT - 82` with a 56px button
 * centred the button 41px from the bottom (830 of 912); its *visible*
 * face (half-height 28) then sat 54px clear of the bottom edge, and its
 * *padded* texture — `ensureRoundedRect` pads every button's canvas by
 * `CHIP_PAD` (8px, `lifeTextures.ts`) a side, for the baked drop shadow —
 * sat 46px clear.
 *
 * Today's button is 62px, not 56 (a second, separate change task 10 also
 * made), so matching the *same* 830 no longer reserves the same clearance:
 * a 62px button's half-height is 31, six more than 56's 28, eating six of
 * those 46/54px straight away, before whatever moved the button down
 * further ate the rest. Measured against the *padded* texture (the tighter
 * of the two — a real shadow, not just the button's visible face, is what
 * a system gesture area actually has to clear): the shipped 869 reserved
 * only 4px (869 + 31 + 8 = 908 of 912), not 46.
 *
 * 824 reserves 49 (824 + 31 + 8 = 863 of 912) — 3px more than the old
 * layout's own 46, not merely matching it. It is also the highest this
 * button can sit and still clear CARD_Y/CARD_HEIGHT (above) by the 16px
 * this file's layout holds elsewhere: 824 − 31 (visible top) − 16 (gap) =
 * 777, one past the card's own bottom edge (775).
 */
export const SPIN_BUTTON_Y = 824;
const SPIN_BUTTON_X = 120;
const SPIN_BUTTON_WIDTH = 200;
const CARDS_BUTTON_X = 270;
const REST_BUTTON_X = 360;
const SMALL_BUTTON_WIDTH = 80;
export const TURN_BUTTON_HEIGHT = 62;

/**
 * ⏸, top-right corner: opens きゅうけい, which holds メニューへ and リセット
 * (task 11 moved both off the board and behind this one button). Round, per
 * the task brief, so its texture key uses PAUSE_BUTTON_SIZE for both width
 * and height at radius = size / 2.
 */
const PAUSE_BUTTON_X = 386;
const PAUSE_BUTTON_Y = 58;
const PAUSE_BUTTON_SIZE = 44;
/** The two bars drawn over the round button, reading as ⏸ rather than ⏺. */
const PAUSE_BAR_WIDTH = 5;
const PAUSE_BAR_HEIGHT = 16;
const PAUSE_BAR_GAP = 7;
/** The bars' own colour — ink, same as body text, not PANEL_FILL: the chip beneath them is white. */
const PAUSE_BAR_FILL = DAY_INK;

/** Vertical pitch of one player's block in the status panel. */
const STATUS_ROW_HEIGHT = 76;

/** Vertical pitch of one row in the カード panel, hand rows and shop alike. */
const HAND_ROW_HEIGHT = 60;
/** The topmost hand row, measured from the panel's own centre. */
const HAND_ROW_TOP = -100;
/** Where the shop row sits, under however few cards the hand holds. */
const HAND_SHOP_Y = 100;

/**
 * The event popup's stat grid: two columns of three, one cell per stat.
 *
 * Two columns rather than the HUD's three because a cell here carries a delta
 * as well as a value — `ストレス 100 +60` does not fit in a third of the
 * panel. Each cell left-aligns its label at LABEL_X and right-aligns its
 * delta at DELTA_X, so the labels line up down the left of a column and the
 * deltas down its right, and neither ragged number pushes the other around.
 */
const GRID_COLUMNS = 2;
const GRID_LABEL_X = [-150, 10];
const GRID_DELTA_X = [-10, 150];
const GRID_ROW_Y = [-16, 14, 44];

export class LifeScene extends Phaser.Scene {
  private room: Room = createRoom();
  private clientId = '';
  private unsubscribe: (() => void) | null = null;
  /** The state currently drawn on screen, which trails the room during a walk. */
  private state: LifeState | null = null;
  /** States waiting to be animated, in the order they arrived. */
  private pending: LifeState[] = [];
  private animating = false;
  /** The first snapshot is rendered, never animated. */
  private rendered = false;
  /**
   * Latched whenever this device can no longer trust the board it would
   * draw: `showRoomError` sets it on a corrupt-but-shape-legal document
   * (fails `isRenderable`), and `onError` sets it on a dead listener (no
   * further snapshot will ever arrive to fix things). Cleared only when a
   * later snapshot passes `isRenderable` — which can never happen after a
   * listener error, so that path stays latched forever, on purpose. While
   * set, `drain`, `finishTurn`, and `commitOrRestore` all refuse
   * to re-arm ルーレット or overwrite whichever banner is currently shown
   * — without this, a turn already mid-animation (or already in flight to
   * Firestore) when either failure lands would finish, call `finishTurn`,
   * and re-enable spinning against a room this device can no longer trust.
   * It is also the guard on both of the scene's writes: `refreshSpin` reads
   * it before ever arming ルーレット, and `advanceEvent` reads it directly,
   * since つぎへ has no equivalent refresh to disable it from.
   */
  private halted = false;
  /**
   * Set just before `scene.start`, which Phaser defers to the next frame.
   * The Firestore listener stays live until shutdown, so without this a
   * second snapshot in the same frame would queue a second `scene.start`
   * and keep animating a match this scene is about to abandon.
   */
  private leaving = false;
  /**
   * Bumped once per `create()` — deliberately NOT reset to a constant like
   * every other per-visit field above, because its whole job is to differ
   * between visits. Phaser reuses this scene instance across `scene.start`,
   * so `halted`/`leaving` alone are not enough: both are reset to `false`
   * by the very `create()` that starts a new visit, which is exactly the
   * window a promise from the *previous* visit (e.g. takeTurn's in-flight
   * commitRoom) can still resolve in and read them as if it belonged to the
   * new one. A callback that captures `this.generation` before the async
   * boundary and compares it after can tell "my visit" from "some later
   * visit" even though every other flag has already been reset.
   */
  private generation = 0;
  /**
   * Which write `commitOrRestore` is currently waiting on, counted up per
   * attempt so a superseded one can be told from the live one — see there.
   *
   * Deliberately not reset in `create()`, for the same reason as
   * `generation`: a counter reset to zero could hand a new visit's first
   * attempt the number an in-flight write from the previous visit is still
   * carrying, which is precisely the collision it exists to catch.
   */
  private commitAttempt = 0;

  /**
   * Whether the run still wants music: true through the match, false from the
   * moment the result is up.
   *
   * Deliberately *not* the same flag as "a gesture has opened the output",
   * which `audioReady` answers for the whole page. Every tap reaches
   * `onPointerDown`, including one on an inert part of the result panel, so
   * folding the two together would let that tap start the final stage's theme
   * underneath the result — over the fanfare that is meant to be the last
   * thing anyone hears.
   */
  private bgmWanted = true;
  /** Which of the stage themes is playing; -1 when nothing is. */
  private bgmTheme = -1;

  private tokens!: Phaser.GameObjects.Image[];
  /**
   * The ring round the square this device's own pawn stands on — see
   * `showYouRing`, and `drawYouRing` in lifeTextures for why the board
   * needs one at all.
   */
  private youRing!: Phaser.GameObjects.Image;
  /**
   * The stage's scene — sky, clouds, building, grass — beneath the board.
   * Built empty first thing in create() so it sits at the bottom of the
   * display list; paintStage rebuilds its contents alongside boardLayer's.
   */
  private backdropLayer!: Phaser.GameObjects.Container;
  private boardLayer!: Phaser.GameObjects.Container;
  /** Which stage boardLayer and backdropLayer currently show; -1 before the first paint. */
  private drawnStage = -1;
  private stageText!: Phaser.GameObjects.Text;
  private statTexts!: Record<StatKey, Phaser.GameObjects.Text>;
  /** The fill half of ストレス's small bar; the track beside it never changes. */
  private stressBarFill!: Phaser.GameObjects.Rectangle;
  private turnText!: Phaser.GameObjects.Text;
  /**
   * The turn banner's portrait — drawPawn's own art, reused rather than
   * redrawn (see buildHeader) — and the ring around it that carries the
   * seat's colour. Both are updated wherever turnText itself is: see
   * renderTurn's own call to updateTurnPortrait.
   */
  private turnPortrait!: Phaser.GameObjects.Image;
  private turnPortraitRing!: Phaser.GameObjects.Arc;
  private die!: Phaser.GameObjects.Image;
  private dieShadow!: Phaser.GameObjects.Ellipse;
  /**
   * The room version this device has seen, and the scene-clock time it
   * arrived — the two `tableStalled` measures the table's silence with.
   * Version rather than object identity: the listener redelivers the same
   * document, and a redelivery is not the room moving.
   */
  private seenVersion = -1;
  private roomChangedAt = 0;
  /** Whether the banner is currently saying the table has stopped. */
  private stalled = false;
  private stallTicker: Phaser.Time.TimerEvent | null = null;

  /** True from ルーレット's press until the throw begins or is cancelled. */
  private tumbling = false;
  /**
   * Scene-clock time the die went up, which `canThrow` measures the next
   * press against — see TUMBLE_FLOOR_MS for the tap this exists to refuse.
   */
  private tumbleArmedAt = 0;
  private tumbleTicker: Phaser.Time.TimerEvent | null = null;
  private spinButton!: Phaser.GameObjects.Image;
  private spinLabel!: Phaser.GameObjects.Text;
  /** リセット, moved off the board and into きゅうけい by task 11 — see buildPauseUi. */
  private boardResetButton!: Phaser.GameObjects.Image;

  // ⏸ itself is a local in buildPauseUi, not a field: nothing else in the
  // scene ever reads or toggles it — that is the whole point, see there.
  private pauseUi!: Phaser.GameObjects.Container;
  /** The panel half of the overlay, scaled by popIn; the dim stays put. */
  private pauseInner!: Phaser.GameObjects.Container;
  private pauseDim!: Phaser.GameObjects.Rectangle;
  /** メニューへ, moved off the board and into きゅうけい by task 11 — see buildPauseUi. */
  private pauseMenuButton!: Phaser.GameObjects.Image;
  private closePauseButton!: Phaser.GameObjects.Image;

  private eventUi!: Phaser.GameObjects.Container;
  /** The panel half of the overlay, scaled by popIn; the dim stays put. */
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
  /** The waiting ring, up in the button's place while a write is in flight. */
  private eventSpinner!: Phaser.GameObjects.Image;
  /** Held beside the button so the two can be hidden together. */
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

  /** カード, beside ステータス: hidden outright while spectating. */
  private cardsButton!: Phaser.GameObjects.Image;
  private cardsLabel!: Phaser.GameObjects.Text;
  /** The hand size badge inside that button — `3まい`. */
  private cardsCount!: Phaser.GameObjects.Text;

  /**
   * やすむ, カード's mirror on the left: hidden while spectating, and hidden
   * again whenever this device's own stress is too low to be worth shedding.
   */
  private restButton!: Phaser.GameObjects.Image;
  private restLabel!: Phaser.GameObjects.Text;

  private handUi!: Phaser.GameObjects.Container;
  private handInner!: Phaser.GameObjects.Container;
  private handDim!: Phaser.GameObjects.Rectangle;
  private handTitle!: Phaser.GameObjects.Text;
  /**
   * The panel's middle, rebuilt from scratch on every open and on every mode
   * swap. The hand holds at most HAND_CAP cards, so destroying three rows and
   * building three more costs nothing — and it buys the panel out of any
   * stale-cell bookkeeping, which is what every other panel here pays for a
   * fixed row count with.
   */
  private handRows!: Phaser.GameObjects.Container;
  /**
   * Every button currently inside `handRows`. Held separately from the
   * container because a hidden container's interactive children still land in
   * the pointer hit-test, so each hide has to disable them one by one — see
   * setEventActive.
   */
  private handButtons: Phaser.GameObjects.Image[] = [];
  private closeHandButton!: Phaser.GameObjects.Image;
  private closeHandLabel!: Phaser.GameObjects.Text;
  /**
   * Which face the one panel is wearing: the hand itself, or the picker an
   * attack card (`target`) or ねらいうち (`face`) opens. The pickers are
   * modes rather than panels of their own so the backdrop never blinks
   * between the two taps of one play.
   */
  private handMode: 'hand' | 'target' | 'face' = 'hand';
  /** The card a picker is collecting an argument for, or null. */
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
  /**
   * The ranking beats still to come, and what they drive — held so a skip, a
   * repaint or the natural end can retire all three together. Empty is the
   * whole of "no ceremony is running"; see finishCeremony.
   */
  private ceremonyTimers: Phaser.Time.TimerEvent[] = [];
  private ceremonyTweens: Phaser.Tweens.Tween[] = [];
  private ceremonyRows: { row: number; entry: ResultRow }[] = [];
  /**
   * The winner's confetti teardown, held apart from `ceremonyTimers` on
   * purpose: it is cleanup, not a beat. The ceremony's own finish lands
   * CEREMONY_COUNT_UP after the winner's reveal — well inside CONFETTI_HOLD —
   * so a timer retired with the beats would never fire, and the emitter would
   * go on throwing confetti for as long as the panel stayed open.
   */
  private confettiStop: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super('Life');
  }

  preload(): void {
    for (const [key, file] of Object.entries(LIFE_ICON_FILES)) {
      // Guarded: create() re-runs on every visit, and MenuScene registers
      // the card die under the same key.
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
    // Per-visit like every flag above: a new visit has seen no version yet,
    // and its silence starts now rather than carrying the last visit's.
    this.seenVersion = -1;
    this.roomChangedAt = this.time.now;
    this.stalled = false;
    // The previous visit's ticker died with its scene; only the ref is stale.
    this.stallTicker = null;
    // The previous visit's loop was stopped on its shutdown; only the two
    // flags are stale. A new match wants music again — the previous one's
    // result took it down — and waits for this visit's own first tap.
    this.bgmWanted = true;
    this.bgmTheme = -1;
    // The previous visit's ticker died with its scene; only the ref is stale.
    this.tumbleTicker = null;
    // Same for the previous visit's カード panel: its buttons died with the
    // scene, and the panel is rebuilt closed on the hand's own face.
    this.handMode = 'hand';
    this.pendingCard = null;
    this.handButtons = [];
    // boardLayer itself is rebuilt below, empty — without this, a new visit
    // that also starts on the previous visit's last-painted stage would find
    // paintStage's guard already satisfied and leave that fresh container
    // unpainted.
    this.drawnStage = -1;
    // Incremented, not reset — see the field's own comment for why.
    this.generation += 1;

    ensureLifeTextures(this);
    // Built empty, before anything else, so it stays at the bottom of the
    // display list; paintStage(0) below fills it in for the starting stage.
    this.backdropLayer = this.add.container(0, 0);
    this.drawBoardChrome();
    this.boardLayer = this.add.container(0, 0);
    this.paintStage(0);
    this.buildHeader();
    this.buildStatCard();

    // Hidden until someone rolls. Depth sits between the tokens (10) and
    // the overlays (20): the die is thrown over the board, never over a
    // popup.
    this.dieShadow = this.add
      .ellipse(DIE_X, DIE_Y + DIE_SIZE / 2 + 8, 64, 18, 0x000000, DIE_SHADOW_ALPHA)
      .setDepth(15)
      .setVisible(false);
    // Untinted, unlike every other life icon: the cube's lit top, front and
    // shaded side are painted into the SVG, and a tint would flatten the
    // three tones back into one.
    this.die = this.add
      .image(DIE_X, DIE_Y, 'life-icon-die-cube-blank')
      .setScale(DIE_SCALE)
      .setDepth(15)
      .setVisible(false);

    // Depth 9: over the board it rings (the boardLayer container, which
    // takes the default 0) and under the tokens that stand in it, so a ring
    // can never hide the pawn it is pointing at — nor anyone else's.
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
        // The pawn stands on its spot rather than being centred over it, so
        // the base — not the head — marks the corner it holds. Imported
        // from lifeLayout.ts rather than hand-typed here a second time:
        // that file's head/body clearance geometry converts drawPawn's
        // canvas-local coordinates using this exact anchor.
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
      // The label used to sit off-centre, anchored clear of the die's right
      // edge — but the die is setVisible(false) at rest and only appears
      // during the tumble/throw, so at rest that was an empty gutter for no
      // reason. 18 (up from the 16 that compromise forced) fits centred:
      // seven full-width characters at 18px is ≈126px against the button's
      // 200, leaving comfortable margins either side. The die overlays the
      // centred label transiently during a throw, which is what the
      // animation is for.
      18,
    );
    this.spinButton = spin.image.on('pointerdown', () => this.onSpinPressed());
    this.spinLabel = spin.label;

    // リセット and メニューへ no longer sit on the board — task 11 moved both
    // into きゅうけい, behind the ⏸ corner button; see buildPauseUi.

    // ステータス's own makeButton call is gone — buildStatCard, above, wires
    // the same handler onto the stat card image instead.

    // Unlike ステータス this one does write, so it starts dead and hidden and
    // is armed only by refreshCardsButton — which is also what keeps it off a
    // spectator's screen entirely.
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
    // Stacked rather than side-by-side, now that the button is narrow (80px)
    // but tall (62px): the label rides above centre, the hand-size badge
    // below it.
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

    // Like カード this writes, so it starts dead and hidden and is armed only
    // by refreshRestButton — which is also what keeps it off a spectator's
    // screen, and off the screen of anyone with no stress to shed.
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
    // Before anything can call refreshBoardButtons, which reads statusUi.
    this.buildStatusUi();
    this.buildJobUi();
    this.buildExamUi();
    // Before anything can call refreshSpin or refreshBoardButtons, both of
    // which read handUi.
    this.buildHandUi();
    // Last of the seven: refreshSpin and refreshBoardButtons both read
    // pauseUi too, now that リセット and メニューへ live inside it.
    this.buildPauseUi();
    this.setSpinMode('disabled');

    this.unsubscribe = subscribeRoom(
      (room) => this.onRoom(room),
      () => this.onError(),
    );
    // Every touch of the board, whatever it lands on — a spectator never
    // presses ルーレット, and hanging the gesture off that one button would
    // leave them watching in silence.
    this.input.on('pointerdown', () => this.onPointerDown());

    // Both outputs, not just the tune: a cue is up to 1.6s of voices already
    // handed to the clock, and メニューへ or リセット during the result's
    // fanfare would otherwise carry it into the menu behind the next scene.
    // Every second, ask whether the table has gone quiet — there is no event
    // for "nothing happened", which is the whole condition being watched.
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

  /**
   * Every cue this scene plays goes through here, so the error latch can mute
   * all of them at once.
   *
   * `showRoomError` and `onError` do not cancel an in-flight walk: its tween
   * chain has to reach its own `done()` or the queue never drains, which is
   * why those two take the buttons and the popups away rather than the
   * animation. So a walk a corrupt snapshot interrupts goes on hopping,
   * lands, and reveals over 「エラー」. That much predates the sound — a token
   * still bouncing over a frozen board is merely odd — but a board that goes
   * on *chirping* over its own error banner reads as working.
   */
  private cue(tones: ToneSpec[]): void {
    if (this.halted) return;
    playSfx(tones);
  }

  /**
   * Any tap on the board: the gesture that opens the audio output, and the
   * moment to put the music on if it is not already.
   *
   * Runs on every tap rather than only the first. `unlockAudio` is idempotent
   * — after the first it only resumes a context the browser suspended behind
   * our back — and `syncBgm` is a no-op once the right theme is playing, so
   * the repeat costs nothing and buys back the music on a tab that returned
   * from the background.
   */
  private onPointerDown(): void {
    unlockAudio();
    // A tap can beat the first snapshot in; the schoolyard is where every
    // match opens, and the next renderStage corrects a rejoin mid-run.
    this.syncBgm(this.state?.stage ?? 0);
  }

  /**
   * Puts the current stage's theme on, swapping only when the stage actually
   * turns the theme over — three school years share one tune, so an ordinary
   * turn must not restart the music from the top.
   *
   * Silent until a gesture has opened the output: without that check the
   * theme would be *recorded* as playing on the first snapshot, while
   * `startBgm` quietly did nothing, and the tap that followed would find
   * nothing left to swap.
   *
   * Silent under `halted` too, which is what keeps a tap on a frozen board
   * from starting a cheerful schoolyard loop over 「エラー」 — the one thing
   * left telling the player the game is fine when it is not.
   *
   * `stopBgm` first: `startBgm` refuses to start over a loop already playing,
   * so without it the swap would be a no-op and 大学 would keep the
   * schoolyard's tune for the rest of the match.
   */
  private syncBgm(stage: number): void {
    if (this.halted || !this.bgmWanted || !audioReady()) return;
    const theme = lifeThemeForStage(stage);
    if (theme === this.bgmTheme) return;
    this.bgmTheme = theme;
    stopBgm();
    startBgm(lifeBgmLoop(stage));
  }

  /**
   * Stops everything without giving up on it — the room is unreadable, and a
   * board frozen under 「エラー」 should neither be scored nor chirp.
   *
   * `bgmWanted` deliberately stays up, unlike `silenceBgm`: `halted` is
   * cleared by the next renderable snapshot, and a room that comes back
   * should bring its tune with it. `bgmTheme` goes to -1 so the `renderStage`
   * on that recovery reads the theme as not playing and starts it again.
   */
  private hushAudio(): void {
    // `cue` mutes what has not been asked for yet; this cuts what already
    // was. A fanfare is up to 1.6s of voices already handed to the clock,
    // and the snapshot that froze the board can land in the middle of one.
    stopSfx();
    this.bgmTheme = -1;
    stopBgm();
  }

  /**
   * Quiet for the rest of the run — the result is up, and the fanfare is the
   * last thing anyone should hear. Neither a later snapshot's `renderStage`
   * nor a tap on the panel can bring the tune back: `bgmWanted` is what both
   * paths read, and only a fresh match through `create()` sets it again.
   */
  private silenceBgm(): void {
    this.bgmWanted = false;
    this.bgmTheme = -1;
    stopBgm();
  }

  /**
   * Everything about the board that is the same on every stage: the path
   * ribbon and the breathing ゴール glow. Drawn once; only the tiles above it
   * change when the stage turns over.
   */
  private drawBoardChrome(): void {
    // The path ribbon first, under everything: one translucent stroke
    // through every tile centre, so the route reads as a single road rather
    // than thirty separate stones. Continuous by construction, which is why
    // the old per-gap direction arrows were removed along with this — a
    // ribbon already says which way the road runs.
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
    // Round caps at both ends of the road; the interior joints are already
    // filled by Phaser's own per-vertex join quads, so no extra circles are
    // needed there.
    ribbon.fillStyle(0xffffff, RIBBON_ALPHA);
    ribbon.fillCircle(first.x, first.y, RIBBON_WIDTH / 2);
    const last = tileCenter(STAGE_LENGTH - 1);
    ribbon.fillCircle(last.x, last.y, RIBBON_WIDTH / 2);

    // ゴール breathes: the one square worth walking toward.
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

  /**
   * The current stage's tiles, into a container created right after the
   * chrome so a mid-match repaint keeps them under the tokens. removeAll(true)
   * rather than a rebuild-in-place: 22 images is nothing, and reusing them
   * would trade this method's one invariant (the layer always shows exactly
   * `stage`) for bookkeeping.
   */
  private paintStage(stage: number): void {
    if (this.drawnStage === stage) return;
    this.drawnStage = stage;
    // Same teardown as boardLayer, for the same reason: a repaint must leave
    // exactly one stage's worth of graphics behind, never a stale one under it.
    this.backdropLayer.removeAll(true);
    this.backdropLayer.add(drawBackdrop(this, stage));
    this.boardLayer.removeAll(true);

    STAGES[stage].board.forEach((square, index) => {
      const { x, y } = tileCenter(index);

      // The chip follows the path's tangent — it is the road surface, so it
      // turns with the curve. Nothing drawn on top of it (badge, icon, or an
      // endpoint's label) rotates: a tilted skull or an upside-down ゴール
      // both read as a rendering bug, not as a road.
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
      // A ハートマス, a 給料マス and a カードマス each say what they are with
      // an icon, exactly as a tier's chip does; only the endpoints are
      // lettered now. All three are tierless, so without their own dress
      // they would fall through to the ゴール chip and an empty label.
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

  /**
   * The header, per the redesign spec's HUD section: 青春 wordmark top-left,
   * the stage name in a white banner with a pink underline, and the turn
   * banner below it carrying the current player's portrait.
   *
   * The portrait is `drawPawn`'s own art (`PAWN_TEXTURES`, already one
   * texture per seat), not new art: scaled up, clipped to a circle, framed
   * with a ring in the seat's own colour. No turn logic lives here or in
   * `updateTurnPortrait` below — both only read `state.turn`, exactly what
   * `turnText` already reads, and are called from the same place
   * (`renderTurn`) on the same path.
   */
  private buildHeader(): void {
    this.add
      .text(WORDMARK_X, WORDMARK_Y, '青春', { ...TEXT_STYLE, fontSize: '26px', fontStyle: 'bold' })
      .setOrigin(0, 0.5);

    // The stage banner: white, with a pink underline peeking out from
    // beneath its bottom edge.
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

    // The turn banner: the portrait on the left, the turn text to its
    // right — both updated together in updateTurnPortrait/renderTurn.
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
      // Origin, not a container offset: (0.5, headCentreFraction) puts the
      // *head's* centre — not the whole sprite's — at (PORTRAIT_X,
      // PORTRAIT_Y), regardless of PORTRAIT_SCALE (Phaser scales a game
      // object about its own origin). headCentreLocalY is drawPawn's own
      // head-centre landmark (see lifeLayout.ts's HEAD_CENTER_UNITS),
      // computed here rather than re-derived, so a future pawn rescale
      // carries this crop with it instead of leaving it pointed at the
      // old head position.
      .setOrigin(
        0.5,
        (PAWN_HEIGHT - FEET_UNITS * PAWN_SCALE - HEAD_CENTER_UNITS * PAWN_SCALE) / PAWN_HEIGHT,
      )
      .setScale(PORTRAIT_SCALE);
    // Added (not `make.graphics`, which this file's other Graphics uses only
    // ever bake into a texture and then destroy) and hidden, not left
    // untracked: a GeometryMask's source only supplies geometry — Phaser
    // never renders it through the normal display-list pass regardless of
    // `visible` — so hiding it costs nothing, and adding it means Phaser's
    // own scene-shutdown destroys it on the next visit exactly the way it
    // already destroys stageText/turnText/the tokens, rather than leaking
    // one Graphics object per visit to this scene.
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
      // Centre-aligned for the one two-line string it ever shows, the
      // choosing banner; single lines are unaffected.
      .text(TURN_TEXT_X, TURN_BANNER_Y, '', { ...TEXT_STYLE, fontSize: '20px', align: 'center' })
      .setOrigin(0.5);
  }

  /**
   * Sets the turn banner's portrait to `player` — the same player
   * `renderTurn` (its only caller) names in `turnText`, read the same way
   * (`seatOfPlayer`, falling back to the player index) every other per-seat
   * visual in this file does (see `syncTokens`/`renderStatus`). No turn
   * logic: this only chooses which already-drawn texture to show.
   *
   * Takes the index rather than the state it used to read `state.turn` off:
   * the stalled banner names `waitingOn`, and while a popup is stranded
   * that is the thrower, not `state.turn`. Left as it was, the banner named
   * one player beside another player's face.
   */
  private updateTurnPortrait(player: number): void {
    const seat = seatOfPlayer(this.room, player) ?? player;
    this.turnPortrait.setTexture(PAWN_TEXTURES[seat]);
    this.turnPortraitRing.setStrokeStyle(PORTRAIT_RING_WIDTH, PLAYER_COLORS[seat]);
  }

  /**
   * The stat card: six stats, three to a row, on one white panel — and,
   * doubling as ステータス, the tap that opens everyone's.
   *
   * Needs no network, so it stays live offline and under `halted`: a player
   * frozen on an error banner can still read the stats they had. (This was
   * `statusButton`'s own comment, carried onto the card unchanged along with
   * its guard — see `refreshBoardButtons` for where that guard lives now.)
   */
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

    // One disc texture, tinted per stat (STAT_DISC_TINTS) at DISC_TINT_ALPHA
    // — opaque white so setTint reproduces each colour exactly rather than
    // mixing with whatever the texture itself was drawn in.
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
      // Corrected per the coordinator: on the stat card (unlike the board's
      // tiles) the glyph itself carries the stat's colour at full strength,
      // over the same colour's disc at DISC_TINT_ALPHA behind it — the icon
      // files are white assets, so this tint is what gives each one its
      // colour rather than leaving it white-on-white.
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

      // ストレスだけ、値の右に小さいバーを描く: how close this device's own
      // player sits to STRESS_LIMIT, at a glance, beside the number itself.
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

    // Someone pressed リセット. Everyone goes back to the lobby together.
    if (room === null || room.phase === 'lobby') {
      this.leaving = true;
      this.scene.start('LifeLobby');
      return;
    }

    this.room = room;

    // Ahead of isRenderable's early return: a corrupt document is still the
    // room moving, and `halted` is what speaks for the board from there —
    // leaving the clock to run under it would have a recovered board come
    // back already claiming to be stalled.
    //
    // Version, not object identity: the listener redelivers the same
    // document, and a redelivery is not the room moving.
    if (room.version !== this.seenVersion) {
      this.seenVersion = room.version;
      this.roomChangedAt = this.time.now;
      if (this.stalled) {
        this.stalled = false;
        // Repainted here, not left to the render paths below. Not all of
        // them draw the banner: a snapshot carrying the next reveal step of
        // the turn already on screen takes playTurn's `isSameTurn` branch,
        // which repaints the popup and nothing else. The ticker cannot
        // cover for it either — it only acts when the answer *changes*, and
        // the flag is already false by then. Left to them, the board would
        // go on claiming the table was stopped while it plainly moved.
        //
        // `this.state` is still the previous snapshot, which is what
        // renderTurn draws from everywhere (see its own comment); the paths
        // below redraw from the new one moments later.
        if (this.state !== null) this.renderTurn();
      }
    }

    // The rules bound the document's shape but cannot iterate state.players
    // to check each element, so a write that passes them can still be
    // garbage — syncTokens calling state.players.forEach on undefined would
    // crash the board for every connected client, not just the writer.
    // Freeze in place instead: don't route to the lobby, because
    // LifeLobbyScene starts Life whenever phase is 'playing', and a
    // corrupt-but-playing room would bounce the two scenes off each other
    // forever.
    if (!isRenderable(room)) {
      this.showRoomError();
      return;
    }
    // A renderable snapshot clears any earlier error latch — see `halted`.
    // This is the only place that clears it: onError's listener is dead, so
    // no snapshot will ever arrive there to clear it, which is intentional.
    const recovered = this.halted;
    this.halted = false;
    // isRenderable(room) being true guarantees state is a well-shaped,
    // non-null LifeState.
    const state = room.state as LifeState;

    // The error latch hushed the music; this is where it comes back. It has
    // to be here rather than left to `renderStage`, because not every
    // recovery repaints the stage: a snapshot carrying another step of the
    // turn already on screen takes `playTurn`'s `isSameTurn` branch, and a
    // board recovered under an open popup would stay silent until whoever
    // holds that popup finally closed it. Guarded by `recovered` so an
    // ordinary snapshot still leaves the swap to `renderStage`, which times
    // it to the board repaint under the splash rather than to the arrival.
    if (recovered) this.syncBgm(state.stage);

    // Names are typed at runtime, so their Zen Maru Gothic subsets cannot come
    // from main.ts's fixed sample — and canvas text never reflows when a font
    // lands late. The lobby starts this load before it starts this scene, but
    // in flight is not finished, and a spectator can land here mid-match
    // without ever having seen those names in a lobby. Repaint the banner when
    // it resolves; the popup header, the status panel and the result rows are
    // all drawn later, by which time the subset is in.
    const generation = this.generation;
    void ensureGlyphs(state.players.map((p) => p.name).join('')).then(() => {
      if (generation !== this.generation || this.leaving || this.halted) return;
      // Every place a typed name is already on screen, not just the banner: a
      // slow first load can render the panel, the popup or the result before
      // the subset arrives, and those would otherwise keep the fallback font
      // for the rest of the session — the exact failure ensureGlyphs exists
      // to prevent.
      this.renderTurn();
      if (this.statusUi.visible) this.renderStatus();
      if (this.resultUi.visible) this.showResult();
      const log = this.state?.last;
      if (this.eventUi.visible && this.state !== null && log != null) {
        repaintText(this.eventOwner, this.eventOwnerText(this.state, log.player));
      }
    });

    // The first snapshot is where we came in: render it, never animate it. A
    // spectator arriving mid-match, or a player reloading, would otherwise
    // animate a turn they never saw.
    if (!this.rendered) {
      this.rendered = true;
      this.renderAll(state);
      return;
    }

    this.pending.push(state);
    this.drain();
  }

  /**
   * phase is 'playing' but the state isn't something the board can draw. No
   * rendering, no animation — just the error banner, ルーレット disabled,
   * and リセット left live so the room can be cleared.
   *
   * Both popups are retired. The result panel because refreshBoardButtons
   * takes リセット away underneath it, and リセット is the only way out of
   * a corrupt room. The event popup because its card was drawn from a
   * document that has since proved corrupt, and because — dismissal being a
   * network write now — nothing local could ever close it: a player who did
   * not throw has no button, and the thrower's つぎへ would be aimed at the
   * corrupt document itself. Closing it also hands back ステータス, which
   * refreshBoardButtons keeps off while any popup covers the board.
   */
  private showRoomError(): void {
    this.halted = true;
    // Nothing queued should replay against a room that just proved corrupt,
    // and drain() checks `halted` before shifting the next one anyway.
    this.pending = [];
    this.setEventActive(false);
    this.setResultActive(false);
    this.setJobActive(false);
    this.setExamActive(false);
    // Same reasoning as the job modal: every button in the カード panel is a
    // write, and under this latch `this.room` *is* the corrupt document.
    this.setHandActive(false);
    // The banner may still wear the choosing line's smaller type.
    this.turnText.setFontSize(20).setText('エラー');
    this.cancelTumble();
    this.setSpinMode('disabled');
    // Every other run-ending overlay takes the music with it; a tune looping
    // over a frozen board would be the last thing still saying this is fine.
    // Hushed rather than silenced: a renderable snapshot clears this latch.
    this.hushAudio();
  }

  /**
   * The Firestore listener failed permanently — no further snapshot is
   * ever coming, so `halted` latches here just like it does in
   * showRoomError, and for the same reason: an outstanding spin or walk
   * must not finish, call `finishTurn`, and re-arm ルーレット for a room
   * this device can no longer see updates to.
   *
   * An open event popup is retired for a sharper reason than that. It is
   * advanced by a snapshot now, not by a local tap, so on a dead listener
   * nothing is left that could ever close it: a player who did not throw
   * has no button at all and would read that card for the rest of the
   * session, and the thrower's つぎへ would stay live over a room already
   * latched as untrusted. Closing it is also what hands ステータス back —
   * refreshBoardButtons kills it while a popup covers the board, and that
   * panel is meant to keep working under `halted` precisely because it
   * needs no network.
   *
   * The result panel is deliberately left alone, unlike in showRoomError:
   * the last snapshot to arrive was a good one, so what it shows is true,
   * and its own メニューへ needs no network to leave by.
   *
   * Neither the ⏸ button, `pauseMenuButton` (メニューへ), nor
   * `boardResetButton` (リセット) is touched by `halted` at all — none of
   * the three depends on this device trusting `this.room`: メニューへ needs
   * no network, and リセット failing here is harmless (it only logs a
   * rejected write). ⏸ itself is never disabled by anything in this file;
   * it is a player's only way to either button once this latches.
   * `boardResetButton` still goes through whatever `refreshBoardButtons`
   * computes from `live.reset` and `pauseUi.visible` — which can enable or
   * disable it depending on whether きゅうけい happens to already be open,
   * exactly as it would off this path — but ⏸ staying live means the player
   * can always open the panel and let that refresh run again with
   * `pauseUi.visible` true.
   */
  private onError(): void {
    this.halted = true;
    this.pending = [];
    this.setEventActive(false);
    // Unlike the event popup, the modal cannot outlive its listener usefully:
    // its tap is a network write aimed at a room this device can no longer
    // see updates to.
    this.setJobActive(false);
    this.setExamActive(false);
    // And the カード panel with them, for exactly the same reason.
    this.setHandActive(false);
    this.turnText.setFontSize(20).setText('せつぞくできません');
    this.cancelTumble();
    this.setSpinMode('disabled');
    // Same as showRoomError: nothing about a board this dead should still
    // sound cheerful. No snapshot is coming to clear this latch, so the hush
    // is permanent in practice — but it is `halted` that keeps it so, not a
    // flag of its own, and the two error paths stay the same shape.
    this.hushAudio();
  }

  /** Plays queued states one at a time, so a fast turn never cuts off a walk. */
  private drain(): void {
    // showRoomError/onError already cleared `pending`, but a turn already
    // mid-animation when either landed could still call back in here —
    // refuse to start another rather than resume against a room this
    // device can no longer trust.
    if (this.animating || this.halted) return;

    const next = this.pending.shift();
    if (next === undefined) return;

    this.animating = true;
    this.playTurn(next, () => {
      this.animating = false;
      this.drain();
      // finishTurn's refreshSpin ran while `animating` was still true (the
      // drain callback is the last link of the chain it belongs to), so the
      // button re-arms here — unless drain() just started the next replay,
      // in which case refreshSpin sees `animating` and stays disabled. The
      // job modal re-opens on exactly the same schedule.
      this.refreshSpin();
      this.refreshJobChoice();
      this.refreshExam();
      // ステータス is held shut for the length of a replay (see
      // refreshBoardButtons), and `animating` only clears here — so without
      // this the button would stay dead until some modal happened to open on
      // this device, which on a watcher's screen may be never.
      this.refreshBoardButtons();
    });
  }

  /**
   * Whether `log` is a further step of the turn already drawn, rather than a
   * new one.
   *
   * The identity is (walked stage, player, from, to, roll) — walked stage,
   * not raw `state.stage`. A stage-closing spin's `state.stage` is already
   * the *next* stage (the advance that produced it bumped `stage` in the
   * same write that set `last`), but the walk it describes ran on the stage
   * it closed out — `advancedFrom`. Comparing `state.stage` directly would
   * conflate that closing spin with a genuine turn on the new stage sharing
   * its tuple: a stage advance resets every position to 0, so a player's own
   * (from, to, roll) only avoids repeating *within* the stage it actually
   * walked, not across the boundary. `log.advancedFrom ?? stage` — and
   * `drawn.advancedFrom ?? this.state?.stage` for the log already drawn —
   * is each log's own walked stage, immune to that mismatch. Two snapshots
   * of one turn always agree on both fields (same `advancedFrom`, same
   * `state.stage`), so a genuine reveal step still compares equal.
   *
   * The movement fields alone do not identify a turn: neither an exam nor a
   * choice moves a token, so a solo player's failed 大学受験 and the career
   * they pick from the modal it opens agree on every one of them. `turnKind`
   * is what separates those two beats — see it for why the job's id is part
   * of the answer.
   */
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

    // A further step of the turn already on screen: no die, no walk, just
    // the popup moving on.
    if (this.isSameTurn(log, state.stage)) {
      this.state = state;
      if (revealStep(log) >= 2) {
        this.setEventActive(false);
        this.finishTurn();
      } else {
        this.renderEventStats(state.players[log.player].stats, log.event ?? null);
        this.renderEventPanel(log);
        // Opened, not merely repainted: the popup can be hidden here even
        // though the turn is mid-reveal — showRoomError closes it, and the
        // renderable snapshot that clears `halted` drains this same turn one
        // step on. Repainting alone would leave a hidden-but-interactive
        // button taking taps over the board, hide the event from this device,
        // and — because `refreshSpin` reads `eventUi.visible` — re-arm
        // ルーレット for the next player while every other device is still
        // reading the popup. Idempotent: popIn only runs when the container
        // was not already visible, so the ordinary 0→1 tap is untouched.
        // After renderEventPanel, never before: setEventActive may only take
        // the button's enabled state away.
        this.setEventActive(true);
      }
      done();
      return;
    }

    // A card played: no die, no walk — the splash is the whole beat, and the
    // log is born closed. After isSameTurn for the same reason the job splash
    // is: `turnKind` separates a play from the spin that follows it, so a
    // redelivered snapshot of this same play does not replay the splash.
    if (log.card != null) {
      this.playCardUsed(log, state, done);
      return;
    }

    // A card bought: no splash — it is the buyer's own tap, and the panel
    // closing over a badge that has ticked up is the feedback. But it must
    // still be caught here rather than fall through: a buy log carries
    // roll 0 and from === to, so the walk below would be a no-op while
    // `throwDie` threw the board's die at a face that does not exist.
    // `roll === 0` is what tells this from a カードマス landing, which mints
    // `bought` on a log that really did move a token — the same test
    // `turnKind` makes, for the same reason.
    if (log.bought != null && log.roll === 0) {
      this.playCardBought(log, state, done);
      return;
    }

    // A break: no die, no walk — the splash is the whole beat, and the log is
    // born closed. Caught here for the same reason a buy is: it carries roll
    // 0 with from === to, so the walk below would be a no-op while `throwDie`
    // threw the board's die at a face that does not exist.
    if (log.rest != null) {
      this.playRested(log, state, done);
      return;
    }

    // A job choice: no die, no walk — the splash is the whole beat. After
    // isSameTurn on purpose, so a coalesced redelivery of the same choose
    // log does not replay the splash.
    if (log.job != null) {
      this.playJobChosen(log, state, done);
      return;
    }

    // An exam: no walk — the die throw and the verdict are the whole beat.
    if (log.exam != null) {
      this.playExamResult(log, state, done);
      return;
    }

    // A listener resync can skip documents, and the board and the tokens
    // each need their own reconcile for it — one skipped snapshot does not
    // imply the other was skipped too.
    //
    // The board belongs to the stage this walk is actually on: `advancedFrom`
    // when the log closed a stage out (that spin walks the board that just
    // ended; playStageAdvance repaints to the new one afterwards) and
    // `state.stage` otherwise. Only repainted when it disagrees with what's
    // drawn — ordinary turns pass through untouched.
    const walkStage = log.advancedFrom ?? state.stage;
    const stageStale = this.drawnStage !== walkStage;
    if (stageStale) {
      this.paintStage(walkStage);
      this.stageText.setText(STAGE_NAMES[walkStage]);
    }

    // The tokens belong to the walk's own baseline, independent of whether
    // the board needed repainting: a listener can skip a *mid*-stage
    // snapshot (some other player reaching ゴール) yet still deliver the
    // closing advance snapshot with drawnStage already correct — in which
    // case that other player's token is still sitting wherever it was last
    // observed, not on ゴール, and playStageAdvance would glide it home from
    // the wrong spot.
    if (log.advancedFrom !== null) {
      // The closing spin of a stage: its precondition is that every player
      // already stands on ゴール, so every token is parked there except the
      // actor, who walks in from log.from. Always run, not guarded by
      // stageStale, so a skipped mid-stage snapshot is corrected regardless
      // — and idempotent when nothing was skipped, since that's exactly
      // where every token already is. Position-only: `state` already has
      // everyone reset to スタート — the *next* stage's zeros — which is
      // where playStageAdvance will glide them, after this walk, not before;
      // syncTokens(state) here would show that early.
      state.players.forEach((_, index) => {
        const at = index === log.player ? log.from : GOAL_INDEX;
        const spot = tokenCenter(at, index);
        this.tokens[index].setPosition(spot.x, spot.y);
        // The ring goes wherever this device's own token just went — see
        // showYouRing. `state` has everyone reset to スタート already, so
        // syncTokens' own ring would point a stage ahead of the board.
        if (index === this.myPlayerIndex()) this.showYouRing(at);
      });
    } else if (stageStale) {
      this.syncTokens(state);
      const start = tokenCenter(log.from, log.player);
      this.tokens[log.player].setPosition(start.x, start.y);
      // syncTokens rings `state`'s position — the square this walk ends on,
      // not the one it starts from. Corrected here, with the token.
      if (log.player === this.myPlayerIndex()) this.showYouRing(log.from);
    }

    this.setSpinMode('disabled');
    this.throwDie(log.roll, () => {
      this.walk(log.player, log.from, log.to, () => this.reveal(log, state, done));
    });
  }

  /** The player index this device controls, or null when spectating. */
  private myPlayerIndex(): number | null {
    return playerIndexOf(this.room, this.clientId);
  }

  /**
   * Places every player's token from `state`, hiding any seat it doesn't
   * fill. Called on every render, animated or not: `onSnapshot` does not
   * promise every intermediate document, and a coalesced snapshot after the
   * listen stream resyncs (tab backgrounded, network drop, device sleep)
   * would otherwise leave everyone but the acting player's token stale for
   * the rest of the match.
   */
  private syncTokens(state: LifeState): void {
    state.players.forEach((player, index) => {
      const { x, y } = tokenCenter(player.position, index);
      // Dressed here rather than at construction: a pawn's colour belongs to
      // the seat its player claimed, which is not known until a room arrives.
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

  /**
   * Rings square `square` as this device's own; `null` takes the ring away.
   *
   * Called from every place that moves this device's own token and nowhere
   * else — `syncTokens` for a settled board, `playTurn`'s two baselines for
   * a walk about to start, and `walk`'s own hop for each square it passes
   * through — because "which square is mine" is exactly "where is my token",
   * and a ring left behind by a token that moved is worse than no ring.
   *
   * The endpoints wear a bigger chip than the 28 squares between them, so
   * the ring grows to match (see YOU_RING_ENDPOINT_SCALE): the two of them
   * are the only squares with no tier and no dress of their own, which is
   * the same fallback `paintStage` chips them by.
   *
   * Coloured by seat, not by player index — the ring and the blazer
   * standing in it are one identity, and seat is what carries a colour
   * everywhere else in this file.
   */
  private showYouRing(square: number | null): void {
    const mine = this.myPlayerIndex();
    if (square === null || mine === null) {
      this.youRing.setVisible(false);
      return;
    }

    const { x, y } = tileCenter(square);
    this.youRing
      .setPosition(x, y)
      // The ring hugs a chip, and a chip turns with the path it paves.
      .setRotation(tileAngle(square))
      .setScale(square === 0 || square === GOAL_INDEX ? YOU_RING_ENDPOINT_SCALE : 1)
      .setTexture(YOU_RING_TEXTURES[seatOfPlayer(this.room, mine) ?? mine])
      .setVisible(true);
  }

  /** Draws a state whole, with no animation. */
  private renderAll(state: LifeState): void {
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    // A whole-state render supersedes any turn mid-animation — a die left
    // up would belong to a turn that is no longer being played.
    this.cancelTumble();
    this.renderStats();
    this.renderTurn();

    // Not hidden unconditionally any more: if the thrower reloads mid-popup,
    // this is the path their first snapshot takes, and a hidden popup would
    // leave them no way to advance while every other device sits frozen
    // behind them. Drawn statically, at the document's step — the first
    // snapshot is still where we came in, so nothing animates.
    const log = state.last;
    if (log !== null && log.event !== null && revealStep(log) < 2) {
      this.renderEventContent(log, state);
      this.setEventActive(true);
    } else {
      this.setEventActive(false);
    }

    if (state.finished) {
      // Rendered, not celebrated: this is renderAll, and the snapshot it
      // holds is where this device came in — see setResultActive.
      this.showResult(false);
    } else {
      this.setResultActive(false);
      this.refreshSpin();
    }
    // After the panels above have settled: a reload mid-choice reopens the
    // modal here, and a finished or corrupt render closes it.
    this.refreshJobChoice();
    this.refreshExam();
  }

  /** Your own six stats. A spectator watches whoever is acting instead. */
  private renderStats(): void {
    const state = this.state;
    if (state === null) return;

    // myPlayerIndex() is an index into this.room, which during a queued
    // replay can be a *later* snapshot than `state` (the trailing one being
    // drawn) — isRenderable only guarantees owners.length === players.length
    // within one document, not across two. An index valid in this.room can
    // be out of range for state.players, so it must be bounds-checked
    // against the state it is about to index rather than trusted as-is;
    // state.last?.player and state.turn are already safe, since both were
    // validated against this same state's players.length.
    const mine = this.myPlayerIndex();
    const index =
      mine !== null && mine < state.players.length ? mine : (state.last?.player ?? state.turn);
    const { stats } = state.players[index];
    for (const key of STAT_KEYS) {
      // Label and value are two separate texts on the card now — see
      // buildStatCard — so only the number goes here.
      this.statTexts[key].setText(`${stats[key]}`);
    }
    // Warn before it bites: at the limit every landing deals one tier down.
    this.statTexts.stress.setColor(stats.stress >= STRESS_LIMIT ? CARD_STRESS_WARN : DAY_INK_CSS);
    // The bar beside the value: how full ストレス is against the same limit.
    // Same signal as the number above, so it reads CARD_STRESS_WARN_HEX —
    // CARD_STRESS_WARN's own spelling — rather than a second literal that
    // could drift from it.
    const stressRatio = Math.max(0, Math.min(1, stats.stress / STRESS_LIMIT));
    this.stressBarFill
      .setSize(STRESS_BAR_WIDTH * stressRatio, STRESS_BAR_HEIGHT)
      .setFillStyle(stats.stress >= STRESS_LIMIT ? CARD_STRESS_WARN_HEX : DAY_INK);

    // A turn can animate underneath an open panel; without this it would show
    // the stats from before the event that just resolved.
    if (this.statusUi.visible) this.renderStatus();
  }

  /**
   * Everyone's six stats, from the state currently on screen.
   *
   * Reads `this.state`, the trailing snapshot being drawn, not `this.room`,
   * the newest one — the same reasoning as `renderStats`: during a queued
   * replay the two are different documents, and mixing them is what let the
   * banner and the name contradict each other.
   */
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
      // The one place the board says a life found love. OS emoji, so the
      // Zen Maru Gothic preload owes it nothing.
      const family = familyBadge(partnerOf(player), childrenOf(player));
      // repaintText: this render is also how an open panel picks up a name's
      // font subset once it lands, and setText alone would paint nothing when
      // the string has not changed.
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

  /** The board and its heading match state.stage; a no-op when they already do. */
  private renderStage(state: LifeState): void {
    this.paintStage(state.stage);
    // Keyed to the state's stage, not `drawnStage`: playTurn repaints the
    // board a stage *back* to walk a closing spin out, and the music must not
    // follow it there and then swap again when the advance lands.
    this.syncBgm(state.stage);
    const mine = this.myPlayerIndex();
    const job =
      mine !== null && mine < state.players.length ? jobById(state.players[mine].job) : null;
    this.stageText.setText(
      job ? `${STAGE_NAMES[state.stage]}・${job.label}` : STAGE_NAMES[state.stage],
    );
  }

  /**
   * Which player the board is actually waiting on.
   *
   * Not `state.turn`. A spin hands the turn to the next player in the same
   * write that opens the popup, so from the moment a card is up `state.turn`
   * names somebody who cannot do anything yet — while the popup, and the
   * only button that can close it, belong to the player who threw. Reading
   * `state.turn` here had the thrower's own device decide it was waiting on
   * itself and stay quiet, and everyone else's decide the same in reverse.
   *
   * `last.player` while a card is up, `state.turn` otherwise — which covers
   * the 大学受験 and 就職 modals too, since both hold the turn they belong to.
   */
  private waitingOn(state: LifeState): number {
    if (this.eventUi.visible && state.last !== null) return state.last.player;
    return state.turn;
  }

  /**
   * Asks whether the table has stopped, and repaints the banner when the
   * answer changes.
   *
   * Only on a change: this runs every second for the length of a match, and
   * repaintText clears and re-sets the string every time it is called (see
   * ui/fontReady), so repainting an unchanged banner would be a needless
   * canvas re-raster once a second forever.
   *
   * `waitingOnOther` is read the way renderTurn reads ownership — through
   * `playerIndexOf` against `this.state`, the snapshot on screen, not
   * `this.room` — so the banner cannot say the table is waiting on a turn
   * the board has not caught up to drawing yet. Who that is comes from
   * `waitingOn`, not `state.turn`; see there.
   */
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
    // The flag clears either way, so a recovered board does not come back
    // still claiming to be stalled — but `halted` keeps the repaint. Both
    // error paths write the banner themselves (showRoomError's エラー,
    // onError's せつぞくできません) and `renderTurn` has no halted case, so
    // repainting here would replace a permanent, true explanation with an
    // ordinary turn line — on a board whose controls are all dead anyway,
    // which is the silent dead board this whole change exists to end. The
    // snapshot that clears `halted` repaints the banner on its way through.
    if (this.halted) return;
    this.renderTurn();
  }

  /**
   * 「◯◯が\nとまっています」, on the same 14px two-line type the 大学受験 and
   * 就職 waits use — the three are one banner state answering one question,
   * and only one of them is ever on screen.
   */
  private renderStalledBanner(state: LifeState): void {
    const waited = state.players[this.waitingOn(state)]?.name ?? '';
    this.turnText.setFontSize(14);
    repaintText(this.turnText, `${waited}${STALLED_SUFFIX}`);
  }

  private renderTurn(): void {
    const state = this.state;
    if (state === null) return;

    // Whoever the line below is about, so the face and the name always agree.
    // Every branch but the stalled one is about `state.turn`; that one names
    // the player the board is waiting on, who while a popup is stranded is
    // the thrower instead — see `waitingOn`.
    this.updateTurnPortrait(this.stalled ? this.waitingOn(state) : state.turn);

    if (this.myPlayerIndex() === null) {
      // A watcher waits on the same silence a player does, so the stall line
      // wins here too — かんせん中 is who *they* are, not what the table is
      // doing, and it is the board being stuck that they need told.
      if (this.stalled) {
        this.renderStalledBanner(state);
        return;
      }
      // Its own size, like every other branch sets: the stalled line above
      // drops to 14 and this one is what a watcher comes back to, so
      // without this かんせん中 would keep the smaller type for the rest of
      // the scene.
      this.turnText.setFontSize(20).setText('かんせん中');
      return;
    }
    // Ahead of the 大学受験 and 就職 waits below, which it supersedes rather
    // than competes with: both name a player the table is waiting on, and
    // once nothing has moved for STALL_MS 「じゅけんしています」 is claiming
    // an activity this device has no evidence of. The stall line makes the
    // weaker, true claim instead. Behind the spectator branch only because
    // that one needs its own copy of this — see there.
    if (this.stalled) {
      this.renderStalledBanner(state);
      return;
    }
    // Someone else's pending 大学受験: name what the table is waiting on, the
    // same way a pending 就職 is named. The examinee's own device keeps
    // あなたのばん under the modal.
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
    // Someone else's pending 就職: name what the table is waiting on. The
    // chooser's own device keeps あなたのばん under the modal. Smaller type
    // than the banner's usual, and CHOOSING_SUFFIX carries its own line
    // break — see that constant for why.
    //
    // `mustChoose` rather than a stage check of its own: 就職 opens at 大学
    // too, for whoever the exam turned away, and the banner has to name the
    // same wait the modal is holding. One rule, read from one place.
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
    // The turn index comes from `state`, the trailing snapshot this render
    // is catching up to, not from `this.room`, the newest one — because the
    // name below is drawn from that same trailing `state`. Reading the flag
    // and the name off different snapshots is what let them contradict each
    // other while a popup held the queue open; `playerIndexOf` keeps the
    // ownership lookup routed through the tested core helper without
    // reintroducing that mismatch.
    repaintText(
      this.turnText,
      playerIndexOf(this.room, this.clientId) === state.turn
        ? 'あなたのばん'
        : `${state.players[state.turn].name} のばん`,
    );
  }

  /**
   * Commits `next`, and puts the control the player just used back if the
   * write does not land.
   *
   * Every write this scene makes takes its own button away first, so a double
   * tap cannot write twice, and hands the job of bringing it back to the
   * snapshot the write produces. That is only sound while a write either
   * lands or reports that it did not, and a phone offers a third answer: a
   * Firestore transaction on a device with no network neither resolves nor
   * rejects — it waits, indefinitely, and the promise this returns is never
   * settled at all. `restore` therefore runs on all three of the outcomes
   * that leave the room where the tap found it:
   *
   *  - the write threw (rejected rules, a dead client, App Check);
   *  - the version guard refused it (`commitRoom` resolving false), which is
   *    only "someone else's snapshot is coming" when there *is* someone else
   *    — in a one-player match nothing else will ever write, so leaving the
   *    button dead there strands the player for good;
   *  - it is still in flight after COMMIT_STALLED_MS, which is the offline
   *    case above and the one with no callback of its own.
   *
   * The stall watchdog is guarded on the room's version rather than on the
   * promise: a write that landed slowly bumped the version through its own
   * snapshot, and that snapshot has already redrawn the control properly. A
   * retry after a late landing is harmless anyway — it is minted from a
   * `this.room` the server has since moved past, so `commitRoom`'s own guard
   * refuses it rather than applying the same tap twice.
   *
   * Only the newest attempt may restore anything. The stall does not cancel
   * the transaction it gave up on — nothing can — so a write the player has
   * already retried past can still answer, late, while its replacement is in
   * flight. Restoring on that answer would take the ring down and hand back a
   * live button over a write that is still running, which is the double-tap
   * guard undone on exactly the slow path this exists for. `attempt` is what
   * tells a superseded answer from the current one; the room itself is never
   * at risk either way, since two writes minted from one version cannot both
   * pass `commitRoom`'s guard.
   *
   * `generation` is captured before the async boundary: Phaser reuses this
   * scene instance across scene.start, and create() resets `halted`/`leaving`
   * to false for the new visit — so a write still in flight when the player
   * leaves and comes back would read those two as "current visit, all clear"
   * even though it belongs to the visit before. `halted` and `leaving` are
   * then checked for this visit's own reasons: a corrupt snapshot or a dead
   * listener must not have a control re-armed over a room this device can no
   * longer trust, and a queued scene.start must not have one dereferenced
   * after destroy().
   */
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

  /**
   * Mints a turn and commits it. Nothing animates here: this device waits for
   * its own snapshot like every other, so all four render from one document
   * rather than from a local guess.
   *
   * A write that does not land re-arms ルーレット through `refreshSpin`,
   * which re-reads whose turn it is: if the room moved on under a slow write,
   * the button correctly stays down. カード is re-armed beside it through
   * `refreshCardsButton`, which re-reads the same room the same way.
   *
   * Both buttons go down here, not just the die. The card window closes the
   * moment this write is minted — `canUseCards` is the pre-spin window, and
   * the spin has been thrown — but that is only *read* at the next
   * `refreshBoardButtons`, which nothing on this path runs until the snapshot
   * lands. Left live, カード would open a panel over the very turn this
   * commits, stacked at depth 20 beside the popup it opens.
   */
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

  /**
   * ルーレット starts the tumble; the same button, now なげる！, throws.
   *
   * Both phases sit on one button, so the press that arms なげる！ leaves the
   * player's finger on a control that is already offering to throw. A tap
   * that bounces, or a doubled one, then threw the die it had only just
   * picked up — no tumble to watch, and a button grey from the moment
   * サイコロを振る was pressed. `canThrow` refuses that second press; see
   * TUMBLE_FLOOR_MS for why the window is the length it is.
   *
   * Silently, with the button left live and the die left tumbling: the
   * refusal is a tap the player never meant to make, and the die still
   * rolling in the middle of the board is what says the first one landed.
   */
  private onSpinPressed(): void {
    if (!this.tumbling) {
      this.startTumble();
      return;
    }
    if (!canThrow(this.tumbleArmedAt, this.time.now)) return;
    this.takeTurn();
  }

  /**
   * Pops the die up over the board and sets it tumbling, committing
   * nothing: the roll is minted only when なげる！ is pressed, so the
   * player — not the button — decides when the die leaves the hand.
   */
  private startTumble(): void {
    if (!isMyTurn(this.room, this.clientId)) return;
    this.tumbling = true;
    this.tumbleArmedAt = this.time.now;
    this.showDie();
    this.startTumbleTicker();
    this.setSpinMode('throw');
    // やすむ reads `tumbling`: a die in hand is a spin already under way, and
    // the break must go dead until it is thrown or taken back.
    this.refreshRestButton();
  }

  /**
   * Takes an in-hand die off the board, ticker and all. A die that is no
   * longer in hand is left alone: mid-throw it belongs to the replay, whose
   * own chain hides it — and whose `done` must still run, or `animating`
   * never clears and the board wedges.
   */
  private cancelTumble(): void {
    if (!this.tumbling) return;
    this.tumbling = false;
    this.stopTumbleTicker();
    this.hideDie();
    // The other half of startTumble's refresh: the die is back in the box, so
    // やすむ is on offer again if the room still allows it.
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
    // killTweensOf strands whatever it interrupts, so every property a die
    // tween drives is pinned back to rest here.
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
        // Decoration only: the real roll is minted at the throw, not here.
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

  /**
   * Throws the die: up, over, and down onto its rolled face, then a short
   * hold so the number can be read before the die fades and the walk
   * starts. On the acting device the die is already up and tumbling;
   * everyone else gets PRE_THROW_TUMBLE of tumble first, so the throw
   * never starts cold. The face is decoration: the real roll was minted on
   * the acting device and already folded into the state being replayed.
   */
  private throwDie(roll: number, done: () => void): void {
    const lead = this.die.visible ? 0 : PRE_THROW_TUMBLE;
    if (lead > 0) {
      this.showDie();
      this.startTumbleTicker();
    }
    this.tumbling = false;

    this.time.delayedCall(lead, () => {
      this.stopTumbleTicker();
      // The pop-in tween may still be running — pin the pose before flying.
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
          // A settle pop, from a known rest state — killTweensOf strands
          // whatever it interrupts, so the scale is pinned before tweening.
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
            // The walk overlaps the fade. The die now sits over the board
            // rather than below it, so for those 180ms it fades across the
            // path the token is starting to walk — deliberate: it is already
            // dissolving, and the alternative was a die nobody could see.
            done();
          });
        },
      });
    });
  }

  /**
   * Hops one player's token a square at a time from `from` to `to`, each hop
   * a small arc, with a squash on the final landing. The arc is driven off a
   * counter rather than tweening y directly, so the vertical lift composes
   * with the straight-line move instead of fighting it.
   */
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
          // On landing, not on take-off: the ring says which square is
          // yours, and mid-hop the honest answer is still the one behind
          // you. Here rather than in `land()` alone, so a walk of five
          // carries the ring through all five.
          if (player === this.myPlayerIndex()) this.showYouRing(at);
          if (at < to) hop();
          else land();
        },
      });
    };
    const land = (): void => {
      this.cue(LAND);
      // The counter can stop a hair short of t = 1; pin the landing spot.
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

  /**
   * What the tile would not say.
   *
   * `done` runs as the popup opens, not when it closes: the popup is
   * advanced by a snapshot now, and a queue parked behind it could never
   * drain the very snapshot that would close it. Releasing the queue here
   * cannot let a turn slip in underneath *this* popup, because it is not
   * this device's own any more — it opens from the same log on *every*
   * device, and `refreshSpin` disables ルーレット wherever a popup is
   * visible. So while this turn's own popup is up there is nowhere for a
   * spin to be committed from: the only writes the room can take are
   * further steps of this same turn, which repaint the popup instead of
   * animating over it, and リセット, which sends every device to the lobby
   * rather than queueing anything.
   *
   * What is not guaranteed is that every device sees the closing advance
   * that ends that popup: the listen stream can coalesce across a
   * background or resync and skip straight past it, or an old bundle in a
   * mixed deployment can dismiss it locally and write the next turn
   * without ever minting one. A device that missed it is still showing a
   * *previous* turn's card when the next log — a different player's, a
   * square with no event, or a stage advance — reaches this method. All
   * three of `reveal`'s early returns retire whatever popup is on screen
   * with `setEventActive(false)` before calling `finishTurn` (directly, or
   * via `playStageAdvance`), regardless of whether it belongs to the log
   * just handed in — idempotent, so it costs nothing on the ordinary path
   * where nothing was left open. Skipping that would leave `finishTurn`'s
   * `refreshSpin` reading a stale `eventUi.visible` as still-covered and
   * disable ルーレット for good, on every device, with no further snapshot
   * ever coming to close a popup that no longer belongs to any turn in
   * play — the same wedge `showRoomError`'s own closing call prevents for
   * the one device it errors out from under.
   */
  private reveal(log: TurnLog, state: LifeState, done: () => void): void {
    this.state = state;
    if (log.advancedFrom !== null) {
      // Same stale-popup hazard as this method's other two early returns —
      // see the doc comment above — before playStageAdvance's own finishTurn.
      this.setEventActive(false);
      this.playStageAdvance(state, done);
      return;
    }
    this.syncTokens(state);

    // 給料マス pay on *pass*, so unlike every other beat in this method the
    // salary is not the whole turn: the walk collected it on the way to a
    // square that still has its own event to open. The splash plays first,
    // then the landing reveals as it otherwise would.
    //
    // Ahead of every branch below because any of them can be the landing this
    // salary was collected on the way to — an empty square, a カードマス, a
    // shielded one. Behind the `advancedFrom` return above, which cannot
    // co-occur: 社会人 is the last stage, so no spin there ever advances.
    if (log.paid !== undefined && log.paid > 0) {
      // The same two overlay hazards as the splashes below, in the same shape
      // — a second tab holding カード or ステータス across this landing.
      this.setEventActive(false);
      if (this.handUi.visible) this.setHandActive(false);
      if (this.statusUi.visible) this.setStatusActive(false);
      this.cue(PAYDAY);
      const name = state.players[log.player]?.name ?? '';
      this.holdSplash(
        `${name}${PAID_SPLASH_SUFFIX}\n${STAT_LABELS.money} ${signed(log.paid)}`,
        (halted) => {
          // Halted mid-hold: leave the latched banner alone and skip the
          // landing entirely, but still drain the queue. Same contract as
          // playSplash's own.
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

  /**
   * The landing half of `reveal`: what the square the walk stopped on has to
   * say. Split from `reveal` so the 給料マス splash can run before it — every
   * other caller reaches it directly, on the same turn, with nothing drawn in
   * between.
   */
  private revealLanding(log: TurnLog, state: LifeState, done: () => void): void {
    // おまもり ate the landing: the reducer already stripped the event and
    // born the log closed, so there is nothing to open — the splash is the
    // whole reveal, and it is what tells the player their charm was spent
    // rather than that they landed on an empty square. Before the
    // `event === null` return below, which a shielded log also satisfies.
    if (log.shielded === true) {
      // Same stale-popup hazard as the two returns below: an earlier turn's
      // card may still be up, and finishTurn's refreshSpin reads it.
      this.setEventActive(false);
      // Two tabs share one clientId through localStorage, so one tab can
      // hold カード open while the other commits the turn that shields it.
      // Guarded because setHandActive re-enters refreshSpin,
      // refreshBoardButtons and both modal refreshes; on the ordinary path
      // there is nothing to close.
      if (this.handUi.visible) this.setHandActive(false);
      // A watcher may have opened ステータス while waiting on this turn, and
      // it sits at depth 20 against the splash's 19 — so without this the
      // whole beat would play and retire underneath it, unseen. The same
      // guard, in the same shape, as playJobChosen, playExamResult and
      // playCardUsed; playJobChosen spells the reasoning out in full.
      if (this.statusUi.visible) this.setStatusActive(false);
      this.cue(SHIELD);
      this.playSplash(SHIELD_SPLASH, done);
      return;
    }

    // カードマス dealt a card instead of an event — the spec's own words:
    // "no event popup; the turn log announces the draw." Without this the
    // draw showed up nowhere but the drawer's own badge, which they would
    // not see until a later turn, and observers never at all — worst for an
    // attack card aimed at them. Checked after `shielded` so a malformed log
    // carrying both fields still plays the shield splash, not this one; and
    // `cardById` is total over garbage — a `bought` naming no known card
    // falls through to the silent `event === null` finish below rather than
    // draw an empty splash.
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

    // A カードマス the lander had no room for. After `bought` — a log
    // carrying both is malformed, and the draw is the beat that actually
    // happened — and, like it, before the silent `event === null` finish this
    // landing would otherwise fall into.
    if (log.handFull === true) {
      this.setEventActive(false);
      // Same two overlay hazards as the shield and draw splashes above: a
      // second tab can hold カード or ステータス open across this landing, and
      // the splash sits at depth 19 against ステータス's 20. See playJobChosen
      // for the reasoning in full.
      if (this.handUi.visible) this.setHandActive(false);
      if (this.statusUi.visible) this.setStatusActive(false);
      this.cue(CARD);
      this.playSplash(HAND_FULL_SPLASH, done);
      return;
    }

    if (log.event === null) {
      // Retires whatever popup an *earlier* turn left on screen. playTurn
      // only reaches reveal on the different-turn path, so this log is not
      // necessarily the one whose card is still up — a missed closing
      // snapshot (a coalesced resync, or an old bundle dismissing it locally
      // and writing straight past it) can leave that popup showing right
      // through this turn. Before finishTurn, whose refreshSpin reads
      // eventUi.visible: left stale, it disables ルーレット on every device
      // for good, since no further snapshot will ever close a popup that
      // does not belong to the turn now in `last`.
      this.setEventActive(false);
      this.finishTurn();
      done();
      return;
    }

    this.renderEventContent(log, state);

    // Snapshots coalesce, so a fast thrower's taps can land before this
    // device ever drew the popup. Nothing to open in that case — and a
    // legacy log with no `step` reads the same way, via `revealStep`. Same
    // stale-popup hazard as above: this device may still be showing an
    // earlier turn's card, and finishTurn's refreshSpin must see it closed.
    if (revealStep(log) >= 2) {
      this.setEventActive(false);
      this.finishTurn();
      done();
      return;
    }

    this.setEventActive(true);
    // The extremes get a burst; the middle tiers stay quiet so the loud ones
    // keep meaning something. By the dealt tier, not the square's: stress can
    // downgrade a landing, and a great square that dealt good must not star.
    const tier = dealtTier(log, STAGES[state.stage].board[log.to]);
    if (tier === 'great') this.starBurst.explode(26);
    else if (tier === 'terrible') this.puffBurst.explode(18);
    this.cue(eventCue(log, tier));
    done();
  }

  /** The popup's contents for `log`: header, icon, band, label, stats, footer. */
  private renderEventContent(log: TurnLog, state: LifeState): void {
    const square = STAGES[state.stage].board[log.to];
    // repaintText: the name is typed at runtime, so its font subset may have
    // landed only after an earlier draw — see ui/fontReady.ts.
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
    // A good square that dealt a bad card needs to read as a rule, not a bug.
    this.stressNote.setVisible(luckDowngraded(log, square));
    // Both callers reach here only with an event to draw; the fallbacks keep
    // this total rather than asserting a shape off the network.
    this.eventLabel.setText(log.event?.label ?? '');
    this.renderEventStats(state.players[log.player].stats, log.event ?? null);
    this.renderEventPanel(log);
  }

  /**
   * Paints the popup for `log` at its own step.
   *
   * The stat cells keep their reserved space at step 0 rather than the panel
   * resizing, so the button does not move between the two taps.
   *
   * Takes only the log: whose event it is comes from `this.room`, the newest
   * snapshot, since a seat cannot change mid-match.
   *
   * `phase` is passed only by the two callers that repaint without a
   * snapshot behind them: `advanceEvent` while its write is in flight, and
   * `rearmNextButton` after one that went nowhere. Every other call is
   * drawing a step that did arrive, and takes the default back to 'ready'.
   */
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
    // Waiting on the room: the ring takes the label's place, and the button
    // stops taking taps until an answer arrives — a second one would write
    // the same step twice.
    this.setSpinnerActive(panel.button.spinner);
    if (panel.button.spinner) this.nextButton.disableInteractive();
    else this.nextButton.setInteractive({ useHandCursor: true });

    this.nextLabel.setVisible(panel.button.label !== null);
    // repaintText, not setText: the label swaps between つぎへ, とじる and
    // もういちど, and a same-string set would skip the repaint after a late
    // font load.
    if (panel.button.label !== null) repaintText(this.nextLabel, panel.button.label);
  }

  /**
   * The waiting ring on つぎへ, turning while it is up.
   *
   * The spin is a tween rather than an update hook so it costs nothing while
   * the ring is down, and it is killed from a known rest angle on the way
   * out — killTweensOf strands whatever it interrupts, and a ring left at a
   * stray angle would show tilted the next time a write is in flight.
   */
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

  /**
   * The moment between two stages: the walk has just put the last token on
   * ゴール, and `state` is already the next stage — positions reset, stage
   * bumped. Splash the new stage's name, repaint the board under it, glide
   * every token back to スタート, then hand the turn machinery back.
   * Driven off `last` like the rest of the pipeline, so the actor and every
   * watcher play the same beat.
   */
  private playStageAdvance(state: LifeState, done: () => void): void {
    // The board is cleared and the next chapter opens; the theme itself turns
    // over later, when renderStage paints the new stage under the fade.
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
          // A corrupt snapshot or a dead listener can latch mid-hold:
          // showRoomError/onError already froze the banner in place, and
          // repainting the board or gliding tokens under it would break
          // that contract the same way every other animated path in this
          // file is careful not to. done() still runs, matching walk's
          // completion, so the queue drains; nothing past this point is
          // reached, so the fade below never starts and needs no guard of
          // its own.
          if (this.halted) {
            splash.destroy();
            done();
            return;
          }
          this.renderStage(state);
          // The ring travels home with the tokens, on its own tween: it
          // rides the tiles rather than the pawns, and the splash is one
          // word over a live board — a ring left on ゴール while the board
          // has already turned over to the next stage would sit, in plain
          // view, on a square nobody is standing on. Both ends are
          // endpoints, so only the position and the turn change; the final
          // syncTokens below re-affirms all three.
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
              // Pin every token exactly where the glide aimed, then rejoin
              // the normal end-of-turn path (banner, stats, ルーレット).
              this.syncTokens(state);
              this.finishTurn();
              done();
            },
          });
        });
      },
    });
  }

  /**
   * 「◯◯は(職業)になった！」 over the board, then back to the turn
   * machinery. Driven off `last` like every other beat, so the chooser and
   * every watcher play the same splash; on the chooser's own device it also
   * takes the modal down.
   */
  private playJobChosen(log: TurnLog, state: LifeState, done: () => void): void {
    this.setJobActive(false);
    // playTurn returns early for a job choice without ever reaching reveal,
    // so none of reveal's setEventActive(false) calls run for this beat. A
    // watcher whose listener coalesced away the previous event's closing
    // snapshot can still be showing that stale popup when this log arrives —
    // and finishTurn's refreshSpin reads eventUi.visible, so left stale it
    // disables ルーレット on every device for good. Unguarded, matching the
    // shielded branch in reveal: setEventActive already no-ops when nothing
    // is open.
    this.setEventActive(false);
    // Two tabs share one clientId through localStorage, so one tab can hold
    // カード open while the other commits the job choice. Guarded because
    // `setHandActive` re-enters `refreshSpin`, `refreshBoardButtons` and
    // both modal refreshes; on the ordinary path there is nothing to close.
    if (this.handUi.visible) this.setHandActive(false);
    // A watcher may have opened ステータス while waiting on this turn, and it
    // sits at depth 20 against the splash's 19 — so without this the whole
    // beat would play and retire underneath it, unseen. `closeCoveredStatus`
    // cannot do it: that only fires when a modal *opens*. Guarded because
    // `setStatusActive` re-enters `refreshSpin`, `refreshBoardButtons` and
    // both modal refreshes; on the ordinary path there is nothing to close.
    if (this.statusUi.visible) this.setStatusActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const player = state.players[log.player];
    const label = jobById(log.job)?.label ?? '';
    // The game's own good-news cue rather than a fanfare of its own: 就職 can
    // land in the same breath as the advance into 社会人, and two fanfares
    // over one another would read as neither.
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
          // Same latch-mid-hold contract as playStageAdvance: an error
          // banner set while the splash held must not be painted over, but
          // done() still runs so the queue drains.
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

  /**
   * A line over the board, held, then the ordinary end-of-turn path.
   *
   * The shape playStageAdvance and playJobChosen each spell out for
   * themselves, factored out here because the two card beats need it a third
   * and fourth time: fade in, hold, fade out, `finishTurn`, `done`. Depth 19,
   * under the overlays at 20 — a splash never covers a popup — and the same
   * latch-mid-hold contract as the other two: an error banner set while the
   * splash held must not be painted over, but `done()` still runs so the
   * queue drains.
   */
  private playSplash(text: string, done: () => void): void {
    this.holdSplash(text, (halted) => {
      // The halted contract: an error banner latched while the splash held
      // must not be painted over by the ordinary end-of-turn refresh, but
      // `done()` still runs so the replay queue drains.
      if (!halted) this.finishTurn();
      done();
    });
  }

  /**
   * The line itself: fade in, hold, fade out, then `resume(halted)`.
   *
   * Split out of `playSplash` because the 給料マス beat is the one splash that
   * is not the whole turn — a salary is collected *on the way* to a square
   * that still has its own event to open, so that caller continues the reveal
   * where every other caller ends the turn. Keeping one implementation of the
   * hold means the two cannot drift on timing, depth or the halted contract.
   *
   * `halted` is passed through rather than checked here: what to skip when an
   * error latched mid-hold is the caller's to decide, and every caller still
   * has to drain the queue.
   */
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
              // Read again rather than passing the `false` the check above
              // proved: an error can latch during these 300ms, and the caller
              // is told what is true *now*. For the salary beat that is the
              // difference between draining the queue and calling
              // revealLanding, which would reopen the event popup the error
              // handler had just closed — with no later snapshot coming to
              // retire it, since a permanent listener error brings none.
              resume(this.halted);
            },
          });
        });
      },
    });
  }

  /**
   * 「◯◯が(カード)をつかった」 over the board, with the victim named
   * underneath when the card had one. Driven off `last` like every other
   * beat, so the player and every watcher play the same splash; on the
   * player's own device the panel is already shut by the tap that wrote this,
   * and the guard below is for the redraw path where it is not.
   */
  private playCardUsed(log: TurnLog, state: LifeState, done: () => void): void {
    // playTurn returns early for a card play without ever reaching reveal,
    // so none of reveal's setEventActive(false) calls run for this beat. A
    // watcher whose listener coalesced away the previous event's closing
    // snapshot can still be showing that stale popup when this log arrives —
    // and finishTurn's refreshSpin reads eventUi.visible, so left stale it
    // disables ルーレット on every device for good. Unguarded, matching the
    // shielded branch in reveal: setEventActive already no-ops when nothing
    // is open.
    this.setEventActive(false);
    // Guarded because setHandActive re-enters refreshSpin, refreshBoardButtons
    // and both modal refreshes; on the ordinary path the tap already shut it.
    if (this.handUi.visible) this.setHandActive(false);
    // A watcher may have opened ステータス while waiting on this turn, and it
    // sits at depth 20 against the splash's 19 — so without this the whole
    // beat would play and retire underneath it, unseen. Same reasoning as
    // playJobChosen, which spells it out in full.
    if (this.statusUi.visible) this.setStatusActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const player = state.players[log.player];
    // Total over whatever the network held, like every other read off a log.
    const label = cardById(log.card?.id)?.label ?? '';
    const target = log.card?.target;
    const victim = target != null ? state.players[target] : undefined;
    const aimed = victim === undefined ? '' : `\n${CARD_TARGET_ARROW}${victim.name}`;

    this.cue(CARD);
    this.playSplash(`${player?.name ?? ''}が\n${label}${CARD_USED_SUFFIX}${aimed}`, done);
  }

  /**
   * 「◯◯はひとやすみ」 over the board, with what the break shed underneath.
   * Driven off `last` like every other beat, so the resting player and every
   * watcher play the same splash — a turn where nobody moves needs one, or
   * the table sees only the turn banner change hands.
   */
  private playRested(log: TurnLog, state: LifeState, done: () => void): void {
    // Same stale-popup hazard as playCardUsed, which spells it out: playTurn
    // returns early for a rest without ever reaching reveal, so a popup left
    // over from a coalesced snapshot would sit through this beat and wedge
    // finishTurn's refreshSpin read of eventUi.visible.
    this.setEventActive(false);
    // Two tabs share one clientId through localStorage, so one tab can hold
    // カード open while the other commits the break. Guarded because
    // setHandActive re-enters refreshSpin, refreshBoardButtons and both modal
    // refreshes; on the ordinary path there is nothing to close.
    if (this.handUi.visible) this.setHandActive(false);
    // A watcher may have opened ステータス while waiting on this turn, and it
    // sits at depth 20 against the splash's 19. Same reasoning as
    // playJobChosen, which spells it out in full.
    if (this.statusUi.visible) this.setStatusActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const player = state.players[log.player];
    // Total over whatever the network held, like every other read off a log:
    // `isRenderable` has already refused a malformed one, but this is the
    // same defensive style its neighbours are written in.
    const shed = log.rest?.stress ?? 0;
    this.playSplash(
      `${player?.name ?? ''}${REST_SPLASH_SUFFIX}\n${STAT_LABELS.stress} ${signed(-shed)}`,
      done,
    );
  }

  /**
   * A card bought: no splash, just the state and the end-of-turn path.
   *
   * The buy is the buyer's own tap and nobody else's business — the badge on
   * カード ticks up, which drain's own refreshBoardButtons does once this
   * beat's `done()` lands, and that is the whole feedback. This exists so the
   * beat does not fall through to the die throw: see playTurn's branch for
   * why a roll-0 log must not reach it.
   *
   * Takes the log for the cue alone — every device replays this beat, and a
   * sound on all four would announce to the table exactly what the paragraph
   * above keeps quiet.
   */
  private playCardBought(log: TurnLog, state: LifeState, done: () => void): void {
    // Same stale-popup hazard as playCardUsed: playTurn returns early for a
    // card buy without ever reaching reveal, so a popup left over from a
    // coalesced snapshot would sit through this beat too and wedge
    // finishTurn's refreshSpin read of eventUi.visible. Unguarded, matching
    // the shielded branch in reveal: setEventActive already no-ops when
    // nothing is open.
    this.setEventActive(false);
    if (this.handUi.visible) this.setHandActive(false);
    // The buyer's own device only: their tap gets an answer, and nobody
    // else's table hears a card they were never shown.
    if (log.player === this.myPlayerIndex()) this.cue(CARD);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);
    this.finishTurn();
    done();
  }

  /**
   * Throws the board's die at the face the exam turned on, then 合格！ or
   * 不合格… over the board. Driven off `last` like every other beat, so the
   * examinee and every watcher play the same throw; on the examinee's own
   * device it also takes the modal down.
   */
  private playExamResult(log: TurnLog, state: LifeState, done: () => void): void {
    this.setExamActive(false);
    // playTurn returns early for an exam result without ever reaching
    // reveal, so none of reveal's setEventActive(false) calls run for this
    // beat. A watcher whose listener coalesced away the previous event's
    // closing snapshot can still be showing that stale popup when this log
    // arrives — and finishTurn's refreshSpin reads eventUi.visible, so left
    // stale it disables ルーレット on every device for good. Unguarded,
    // matching the shielded branch in reveal: setEventActive already
    // no-ops when nothing is open.
    this.setEventActive(false);
    // Two tabs share one clientId through localStorage, so one tab can hold
    // カード open while the other commits the exam result. Guarded because
    // `setHandActive` re-enters `refreshSpin`, `refreshBoardButtons` and
    // both modal refreshes; on the ordinary path there is nothing to close.
    if (this.handUi.visible) this.setHandActive(false);
    // A watcher may have opened ステータス while waiting on this turn, and it
    // sits at depth 20 against the splash's 19 — so without this the whole
    // beat would play and retire underneath it, unseen. `closeCoveredStatus`
    // cannot do it: that only fires when a modal *opens*. Guarded because
    // `setStatusActive` re-enters `refreshSpin`, `refreshBoardButtons` and
    // both modal refreshes; on the ordinary path there is nothing to close.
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
      // The room can go untrusted *during* the throw — a window playJobChosen
      // does not have, because its splash is built synchronously. Neither
      // guard downstream closes it: `showRoomError`'s `cancelTumble` is a
      // no-op here, since `throwDie` clears `tumbling` before the die ever
      // leaves the hand, and the latch below only runs once the splash has
      // already held for its full interval. Without this, 合格！ and its
      // particles would paint over the エラー banner for well over a second.
      // The die needs no cleanup: `throwDie` starts its fade before calling
      // back, and that tween retires it. `done()` still runs so the queue
      // drains.
      if (this.halted) {
        done();
        return;
      }

      this.cue(exam.passed ? EXAM_PASS : EXAM_FAIL);
      // Both lines float over the board like every other splash — no panel
      // behind either — so both carry FLOAT_STROKE_CSS and read their
      // "floating" ink (ACCENT_CSS/DIM_FLOAT_CSS), not the panel-only
      // ACCENT_TEXT_CSS/DIM. See those constants' own comments.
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
      // The bar and the throw, drawn from the log rather than recomputed:
      // every client but the examinee's own skipped the modal, so without
      // these two lines a watcher reads 合格！ with nothing saying what had
      // to be cleared — and the die has begun its fade by the time this
      // shows. This is what `last.exam.required` is carried for.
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
      // Grouped so one tween drives both lines, and one destroy retires them.
      const splash = this.add
        .container(WIDTH / 2, HEIGHT / 2 - 60, [verdict, detail])
        .setAlpha(0)
        .setDepth(19);

      // Its own emitter, not `starBurst`: that one lives inside `eventInner`,
      // and `eventUi` is hidden throughout this beat — a hidden container's
      // children never draw, so firing it here would emit nothing at all.
      // Parented to the splash instead, so it inherits the fade and one
      // `destroy()` takes any straggling grains with it.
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
            // Same latch-mid-hold contract as playJobChosen: an error banner
            // set while the splash held must not be painted over, but done()
            // still runs so the queue drains.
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

  /**
   * The popup's header: whose event this is.
   *
   * The popup covers the turn banner, so without this line a player watching
   * four tokens has nothing telling them whether the skull they are reading
   * happened to them.
   */
  private eventOwnerText(state: LifeState, player: number): string {
    if (player === this.myPlayerIndex()) return 'あなたのイベント';
    return `${state.players[player].name} のイベント`;
  }

  /**
   * Where the player now stands, and what this event just did to it.
   *
   * All six stats, not only the ones the event named: the popup covers the
   * HUD, so a player reading `お金 +300` used to have no way to see what that
   * made their money without dismissing it first. `stats` are the mover's
   * *post*-event numbers, so the value and the delta agree — `reveal` has
   * already advanced `this.state` to the state that produced them.
   *
   * An untouched stat is drawn dim with no delta, which is what makes the
   * changed ones read at a glance.
   */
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
    // The crowd's line, or blank: most events touch only the mover, and
    // renderEventPanel only shows the line when it has something to say.
    this.eventOthers.setText(othersLine(event) ?? '');
  }

  /**
   * The thrower's tap, which moves the popup on for everyone.
   *
   * The write is built from `this.room` — the newest snapshot — exactly as
   * `takeTurn`'s is, because `commitRoom`'s version guard needs it. The
   * repaint that puts the button back instead reads `this.state`: that is
   * what is on screen, and `this.room` can legitimately be ahead of it when
   * a snapshot is still queued behind an in-flight `animating` walk.
   *
   * The `halted` guard is this method's own, not a formality. ルーレット is
   * kept off an untrusted room by `refreshSpin`, which every path that could
   * arm it runs and which checks `halted` first; つぎへ has no such refresh
   * — the only thing that ever takes it away is whichever caller happened to
   * close the popup. Relying on that is relying on luck, and the write it
   * would let through is the worst one available: under showRoomError's
   * latch `this.room` *is* the corrupt document, so `applyAdvance` would
   * fold garbage and commit it back for all four players.
   */
  private advanceEvent(): void {
    if (this.halted) return;
    if (!canAdvance(this.room, this.clientId)) return;
    // The ring goes up and the button stops taking taps, so a double tap
    // cannot write twice and the wait is visible rather than looking like a
    // tap that went nowhere. The arriving snapshot re-paints it — or
    // `commitOrRestore` does, if that snapshot is never coming.
    const log = this.state?.last;
    if (log != null) this.renderEventPanel(log, 'waiting');
    else this.nextButton.disableInteractive();

    this.commitOrRestore(applyAdvance(this.room), () => this.rearmNextButton(), 'advance');
  }

  /**
   * Puts つぎへ back after a tap that never reached the room, labelled
   * もういちど so the player can tell a button that is waiting for them from
   * one that swallowed their tap.
   *
   * Structural, not incidental: only repaints over a popup that is actually
   * up, rather than relying on step/turn/halted to imply it. If the popup
   * closed while the write was in flight, its own `setEventActive(false)`
   * has already disabled the button and there is nothing to bring back.
   */
  private rearmNextButton(): void {
    if (!this.eventUi.visible) return;

    const log = this.state?.last;
    if (log != null) this.renderEventPanel(log, 'retry');
  }

  private finishTurn(): void {
    // A corrupt snapshot or a dead listener can land mid-animation of a
    // turn that started before it arrived; showRoomError/onError already
    // set the right banner and disabled ルーレット, and this must not
    // paint over either.
    if (this.halted) return;

    this.renderStats();
    this.renderTurn();

    if (this.state?.finished) {
      this.showResult();
      return;
    }
    // The heading carries this player's own job, which the turn that just
    // finished may have granted.
    if (this.state !== null) this.renderStage(this.state);
    // Still queued turns to replay: the button comes back when they are done.
    this.refreshSpin();
    this.refreshJobChoice();
    this.refreshExam();
  }

  /**
   * Draws the ranking and opens the panel.
   *
   * `celebrate` is false where the panel is merely rendered rather than
   * reached — a device re-entering a room whose match already ended. It gates
   * the ceremony and nothing else: the standings are drawn settled either
   * way, so the only difference is whether they are then hidden and walked
   * back up one rank at a time.
   */
  private showResult(celebrate = true): void {
    const state = this.state;
    if (state === null) return;

    const mine = this.myPlayerIndex();
    const ranked = rankPlayers(state);
    let myTotal = 0;
    // The ceremony runs only on the transition into the panel — the same
    // condition setResultActive's own celebration guard uses, and for the same
    // reason: showResult re-runs on every font repaint.
    const opening = !this.resultUi.visible;
    // A repaint landing mid-ceremony must not settle the table. `ensureGlyphs`
    // resolves asynchronously — up to its own 1500ms timeout — and onRoom
    // re-enters here to repaint the typed names, which on a short final roll
    // arrives *before* the first reveal: treating it as a skip suppressed the
    // whole ceremony in the ordinary case. So the rows are repainted in place
    // and the beats are left alone; only their text is refreshed, below.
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
      // The family the run built, worth CHILD_BONUS a head in the total.
      const rankedPlayer = state.players[entry.index];
      const family = familyBadge(partnerOf(rankedPlayer), childrenOf(rankedPlayer));
      // The categories this life led, worth AWARD_BONUS each in the same
      // total — so the run that lost the six-stat race on one all-in stat
      // still has something beside its name. Emoji like the family badge,
      // and absent from LIFE_GLYPHS for the same reason.
      const badges = awardBadge(entry.awards);
      // Kept as a value rather than a string, because the ceremony redraws
      // this same row at every total on the way up to `entry.total` — see
      // resultRowText for why the format lives in one place.
      const line: ResultRow = {
        rank: row + 1,
        name: entry.name,
        badges: `${family}${badges}`,
        total: entry.total,
        mine: entry.index === mine,
      };
      rows.push({ row, entry: line });
      // repaintText, not setText: the name is typed at runtime, so its font
      // subset may have landed only after an earlier draw — see fontReady.ts.
      repaintText(text, resultRowText(line));
      // Shrunk to the panel when the row runs long. Nothing here is bounded
      // by the layout — a ten-character name, up to nine 💍👶 of family, and
      // the award badges all arrive at runtime — and the row is one
      // unwrapped, centred line, so an overrun is simply clipped off both
      // edges. Re-fitted from RESULT_ROW_SIZE every draw rather than from
      // whatever the last one settled on, or a long row would ratchet the
      // size down and keep it there for every later match.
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
      // Alpha is the ceremony's to drive while it runs: a row it has not
      // reached yet is deliberately at zero, and forcing it up here would
      // reveal the whole table on a font repaint.
      if (!midCeremony) {
        text.setAlpha(1);
        medal.setAlpha(1);
      }
    });

    // The queued beats were scheduled against the rows built on an earlier
    // draw — the draw that had the wrong font subset. Their `entry` is
    // refreshed in place so those closures reveal the repainted name rather
    // than the one they captured.
    if (midCeremony) {
      for (const fresh of rows) {
        const held = this.ceremonyRows.find((beat) => beat.row === fresh.row);
        if (held !== undefined) held.entry = fresh.entry;
      }
    }

    // A spectator has no total, so there is nothing to record.
    this.bestText.setText(mine === null ? '' : `ベスト ${saveBest(this.scene.key, myTotal)}`);
    this.setResultActive(true);
    if (celebrate && opening) this.playCeremony(rows);
  }

  /**
   * Walks the standings up from last place, one rank at a time.
   *
   * The rows are already drawn settled by `showResult` — this hides them
   * again and brings them back in order, so the ceremony can never disagree
   * with the table it is revealing: a skip, or a beat that never fires, both
   * leave exactly what was already there.
   *
   * Only ever reached on the transition into the panel, and only where the
   * result was *reached* rather than rendered on arrival. See showResult.
   */
  private playCeremony(rows: { row: number; entry: ResultRow }[]): void {
    if (rows.length === 0) return;
    this.ceremonyRows = rows;

    for (const { row } of rows) {
      this.resultRows[row].setAlpha(0);
      this.resultMedals[row].setAlpha(0);
    }

    // The skip the ceremony owes an impatient table. Interactive only while
    // it runs: a hidden or finished dim that kept its hit area would go on
    // swallowing taps meant for リセット and メニューへ underneath it.
    this.resultDim.setInteractive({ useHandCursor: true });
    this.resultDim.once('pointerdown', () => this.finishCeremony());

    let at = 0;
    // `rows` is in rank order, so backwards is last place first.
    for (let i = rows.length - 1; i >= 0; i--) {
      const winner = i === 0;
      at += winner ? CEREMONY_DRUMROLL : CEREMONY_GAP;
      const beat = rows[i];
      this.ceremonyTimers.push(this.time.delayedCall(at, () => this.revealRank(beat, winner)));
    }
    // One beat past the winner's own count-up, so the dim stops taking taps
    // and the ceremony stops being skippable once there is nothing left.
    this.ceremonyTimers.push(
      this.time.delayedCall(at + CEREMONY_COUNT_UP, () => this.finishCeremony()),
    );
  }

  /** One rank arriving: the row fades up while its total counts from zero. */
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
        // Pinned rather than left wherever the last onUpdate landed: an eased
        // tween's final frame is not guaranteed to be exactly 1.
        onComplete: () => text.setText(resultRowText(beat.entry)),
      }),
    );

    // The confetti and the fanfare belong to 1位, not to the panel opening —
    // spent there, they were over before the winner was named. Everyone else
    // gets a burst of their own, which is what makes the last one read as
    // bigger rather than as the only one.
    if (winner) {
      this.confetti.start();
      // Not a ceremony beat — see `confettiStop`. Replacing any pending stop
      // rather than stacking one, so a re-revealed winner cannot leave two
      // timers racing to turn the same emitter off.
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

  /**
   * Ends the ceremony now, wherever it had got to, leaving every row settled.
   *
   * The skip, the natural end and the panel closing all land here, and all
   * three want the same thing: no pending beats, and the full standings
   * standing. A font repaint is deliberately *not* one of them — see
   * showResult. `killTweensOf` strands whatever it interrupts, so every
   * property the reveal drives — row alpha, medal alpha, and the counter's
   * text — is pinned to rest here rather than left mid-flight.
   */
  private finishCeremony(): void {
    if (this.ceremonyRows.length === 0) return;

    for (const timer of this.ceremonyTimers) timer.remove();
    this.ceremonyTimers = [];
    for (const tween of this.ceremonyTweens) tween.remove();
    this.ceremonyTweens = [];

    for (const { row, entry } of this.ceremonyRows) {
      this.resultRows[row].setText(resultRowText(entry)).setAlpha(1).setVisible(true);
      // Alpha only: a rank with no medal was already hidden by showResult,
      // and the ceremony never had anything to reveal there.
      this.resultMedals[row].setAlpha(1);
    }
    this.ceremonyRows = [];

    this.resultDim.off('pointerdown');
    this.resultDim.disableInteractive();
  }

  /**
   * Arms ルーレット from the current turn and queue — unless something is in
   * the way.
   *
   * No overlay's dim rectangle is interactive, and ルーレット sits outside
   * all six panels (きゅうけい included, task 11), so a tap in that area
   * reaches straight through and commits a turn behind whatever is open.
   * That is the same hazard `refreshBoardButtons` exists for; this is its
   * half for the one button whose enabled state is also turn-dependent,
   * which is why the two cannot be folded together.
   */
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
      // An overlay opening mid-tumble takes the die with it: なげる！ is
      // dead under a panel, and a die left flicking behind the dim would
      // outlive the turn it belonged to.
      this.cancelTumble();
      this.setSpinMode('disabled');
      return;
    }
    if (!isMyTurn(this.room, this.clientId) || this.pending.length > 0) {
      this.cancelTumble();
      this.setSpinMode('disabled');
      return;
    }
    // `pending` empties the moment drain() starts a replay, so the queue
    // alone cannot tell idle from mid-animation — in a one-player match the
    // button would re-arm during its own throw, and a second tumble would
    // start under the stale sequence still running. drain()'s completion
    // calls back in here, so this branch is not a dead end.
    if (this.animating) {
      this.setSpinMode('disabled');
      return;
    }
    // Tumbling survives a failed commit: なげる！ stays armed for a retry.
    this.setSpinMode(this.tumbling ? 'throw' : 'roll');
  }

  private setSpinMode(mode: SpinMode): void {
    const control = spinControl(mode);
    this.spinButton.setTexture(
      buttonTexture(this, control.style, SPIN_BUTTON_WIDTH, TURN_BUTTON_HEIGHT),
    );
    this.spinLabel.setColor(BUTTON_LABEL_CSS[control.style]);
    // repaintText, not setText: the label swaps between the modes' texts,
    // and a same-string set would skip the repaint after a late font load.
    repaintText(this.spinLabel, control.label);
    // The pulse below animates scale; kill it from a known rest state either
    // way — killTweensOf strands whatever it interrupts.
    this.tweens.killTweensOf([this.spinButton, this.spinLabel]);
    this.spinButton.setScale(1);
    this.spinLabel.setScale(1);
    if (control.enabled) {
      this.spinButton.setInteractive({ useHandCursor: true });
      // A soft breathe while it is this player's turn: the one button that
      // wants pressing should be the one thing on the board that moves.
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

  /** The band texture behind an event's icon, tinted to its tier. */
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
    // One cell per stat, in STAT_KEYS order, filling the grid row-major. Built
    // once and reused like every other panel here, which is why `statLines`
    // always returns six rows rather than only the ones an event touched.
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

    // One line for the whole crowd, under the grid: an interaction event
    // touches every other player the same way, so it reads as a sentence
    // rather than six more cells. Dim like an untouched stat — it is about
    // everyone else, and the mover's own numbers keep the stage.
    this.eventOthers = this.add
      .text(0, 78, '', { ...TEXT_STYLE, fontSize: '15px', color: DIM })
      .setOrigin(0.5)
      .setVisible(false);

    const next = makeButton(this, 0, 118, 220, 52, 'つぎへ', 'primary', 24);
    this.nextButton = next.image.on('pointerdown', () => this.advanceEvent());
    this.nextLabel = next.label;
    addPressEffect(this, next);
    // Sits where the label does, since it stands in for it while the write
    // this button started is still in flight.
    this.eventSpinner = this.add.image(0, 118, SPINNER_TEXTURE).setVisible(false);

    // Both bursts fire from the icon; they live in the inner container so
    // closing the popup takes any straggling grains with it.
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

  /**
   * Everyone's stats, on demand.
   *
   * One block per seat, built once and hidden when unused — the same shape as
   * the result panel, for the same reason: the row count is fixed, so the
   * objects can be. Nothing here writes to the room, so the panel works
   * offline.
   */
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
        // Dressed per render: the pawn wears its player's seat colour.
        pawn: this.add
          .image(-150, top + 22, PAWN_TEXTURES[0])
          .setScale(0.8)
          .setVisible(false),
        name: this.add.text(0, top, '', { ...TEXT_STYLE, fontSize: '19px' }).setOrigin(0.5),
        // Under the pawn, in its own column, so the longest job label never
        // crowds the name row.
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

  /**
   * The 就職 modal: one row per job, its requirement beside it. Built once
   * like every panel here; renderJobChoice paints rows live or locked per
   * open. Only the choosing player's device ever shows it.
   */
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
      // The label hugs the left edge so the requirement can hug the right;
      // makeButton centres it by default.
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

  /** Paints each row live or locked from the choosing player's stats. */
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
      // Hidden containers still hit-test — see setEventActive.
      for (const row of this.jobRows) row.button.disableInteractive();
    }
    this.jobUi.setVisible(active);
    this.closeCoveredStatus(active);
    this.closeCoveredPause(active);
    // After the visibility flip, which is what both of these read.
    this.refreshSpin();
    this.refreshBoardButtons();
  }

  /**
   * Opens or closes the modal from the current room and queue — the job
   * half of refreshSpin, run beside it at every point that can re-arm the
   * board, with the same guards: nothing opens over an animation, a queued
   * replay, another overlay, or a room this device no longer trusts.
   */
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

  /**
   * Commits the choice. The rows go dead while the write is in flight so a
   * double tap cannot write twice; the snapshot the write produces closes
   * the modal.
   *
   * The restore goes through refreshJobChoice, never straight to
   * renderJobChoice: on the losing side of a version race the winner's
   * snapshot has already closed this modal by the time the answer comes
   * back, and repainting the rows would re-arm them under a hidden
   * container — which still hit-tests, leaving six dead zones over the
   * board. refreshJobChoice re-reads the room instead, so a still-pending
   * choice gets its rows back and a superseded one stays down.
   */
  private onJobPressed(job: string): void {
    if (this.halted) return;
    if (!mustChooseJob(this.room, this.clientId)) return;

    for (const row of this.jobRows) row.button.disableInteractive();
    this.commitOrRestore(applyChoose(this.room, job), () => this.refreshJobChoice(), 'choose');
  }

  /**
   * The 大学受験 modal: the bar this player has to clear, and the button that
   * throws for it. Built once like every panel here; renderExam repaints the
   * bar per open, because 賢さ moves right up to the turn the exam opens on.
   *
   * The throw itself is not here — it is the board's own die, replayed off
   * the log by playExamResult, so the examinee and every watcher see the
   * same faces. This modal only briefs and commits.
   */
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

  /**
   * Repaints the bar from the examinee's 賢さ at the moment it opens, and
   * re-arms the button.
   *
   * The button matters here, not just at open: `refreshExam`'s
   * repaint-while-open arm calls only this, never `setExamActive`, on every
   * restore that finds the room unchanged — a rejected write, a stalled
   * commit, `!landed`. Without this, that restore would leave じゅけんする
   * dead and the examinee's only control gone, wedging every player behind
   * them: `reduce` rejects every spin while an exam is pending.
   */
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
      // Hidden containers still hit-test — see setEventActive.
      this.examButton.disableInteractive();
    } else {
      this.examButton.setInteractive({ useHandCursor: true });
    }
    this.examUi.setVisible(active);
    this.closeCoveredStatus(active);
    this.closeCoveredPause(active);
    // After the visibility flip, which is what both of these read.
    this.refreshSpin();
    this.refreshBoardButtons();
  }

  /**
   * Opens or closes the modal from the current room and queue — the exam
   * twin of refreshJobChoice, run beside it at every point that can re-arm
   * the board, with the same guards: nothing opens over an animation, a
   * queued replay, another overlay, or a room this device no longer trusts.
   */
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

  /**
   * Commits the throw. The button goes dead while the write is in flight so
   * a double tap cannot write twice; the snapshot the write produces closes
   * the modal and plays the result.
   *
   * The restore goes through refreshExam, never straight to renderExam, for
   * the reason onJobPressed documents: repainting alone would re-arm a
   * button under a hidden container, which still hit-tests.
   */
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

    // One row per seat: a four-player ranking is the result now, not one
    // player's six stats.
    this.resultRows = Array.from({ length: SEAT_COUNT }, (_, row) =>
      this.add
        .text(0, -100 + row * 34, '', { ...TEXT_STYLE, fontSize: `${RESULT_ROW_SIZE}px` })
        .setOrigin(0.5),
    );
    // The medal sits in its own column left of the centred row text: one
    // texture, tinted gold, silver or bronze per rank when the panel shows.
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
      // Same deferred-start race as onRoom: a snapshot landing before this
      // queued start flushes must not also queue a second scene.start.
      this.leaving = true;
      this.scene.start('Menu');
    });
    addPressEffect(this, toMenu);

    // Confetti rains from just above the panel, inside the inner container,
    // so closing the result takes any straggling pieces with it.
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
    // Filled before it is shown, never while hidden: the panel is the only
    // consumer of this render.
    if (active) this.renderStatus();
    if (active && !this.statusUi.visible) popIn(this, this.statusDim, this.statusInner);
    if (!active) restOverlay(this, this.statusDim, this.statusInner);
    this.statusUi.setVisible(active);
    if (active) this.closeStatusButton.setInteractive({ useHandCursor: true });
    else this.closeStatusButton.disableInteractive();
    // Not exploitable today — refreshBoardButtons only re-arms statusButton
    // when !pauseUi.visible, so there is no frame where きゅうけい is open
    // and ステータス is reachable to open over it — but that safety lives in
    // a different function from this invariant. Calling closeCoveredPause
    // here too (a no-op today) keeps the guard local: if refreshBoardButtons
    // ever changes when statusButton re-arms, this line is what still closes
    // きゅうけい rather than a distant guard nobody remembers to check.
    this.closeCoveredPause(active);
    // Set after the visibility flip, which is what refreshSpin reads.
    this.refreshSpin();
    this.refreshBoardButtons();
    // A closing status panel may be uncovering a pending job choice.
    if (!active) this.refreshJobChoice();
    if (!active) this.refreshExam();
  }

  /**
   * The カード panel: the turn player's hand, the shop under it, and the two
   * pickers a card can need before it can be played.
   *
   * The frame — dim, panel, title, the button along the bottom — is built
   * once like every other panel here. Its middle is not: see `handRows` for
   * why the hand is the one place that trade is worth making, and note that
   * keeping the frame fixed is also what stops the backdrop blinking when the
   * panel swaps to a picker.
   */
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

  /**
   * Fills the panel's middle for whichever face it is wearing, and titles it
   * to match. The only place `handRows` and `handButtons` are written, so the
   * two cannot fall out of step.
   */
  private renderHandPanel(): void {
    this.handRows.removeAll(true);
    this.handButtons = [];
    // repaintText, not setText: these swap between three strings, and a
    // same-string set would skip the repaint after a late font load.
    repaintText(
      this.handTitle,
      this.handMode === 'target' ? 'だれに？' : this.handMode === 'face' ? 'どの目？' : 'カード',
    );
    // とじる shuts the panel; a picker's もどる only backs out to the hand,
    // so a mis-tapped card costs a tap rather than the whole panel.
    repaintText(this.closeHandLabel, this.handMode === 'hand' ? 'とじる' : 'もどる');

    if (this.handMode === 'target') this.buildTargetPicker();
    else if (this.handMode === 'face') this.buildFacePicker();
    else this.buildHandList();
  }

  /**
   * One button into the panel's middle, live or greyed.
   *
   * Every button the panel draws goes through here, so none can escape
   * `handButtons` — which is what each hide walks to disable them, because a
   * hidden container's interactive children still land in the pointer
   * hit-test (see setEventActive).
   */
  private addHandButton(spec: {
    x: number;
    y: number;
    width: number;
    height: number;
    text: string;
    fontSize: number;
    /** Defaults to live; false greys the row the way a locked job row is. */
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

  /** The hand itself, with the shop under however few cards it holds. */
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
          // The label dims with its button, the way a locked 就職 row's does,
          // so a card the reducer would refuse reads as unavailable rather
          // than as a つかう that did nothing.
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

    // The shop is drawn whether or not it is open: a player who cannot afford
    // a card should still be able to read what one costs. The money icon is
    // the HUD's own, so the price needs no label of its own.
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

  /** Whom an attack card may hit: everyone at the table but the player. */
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
      // Each name in its owner's seat colour, as the status panel and the
      // result rows draw theirs — the pawn on the board is the only other
      // thing telling these four apart.
      button.label.setColor(PLAYER_TEXT_CSS[seatOfPlayer(this.room, option.index) ?? option.index]);
    });
  }

  /** The six faces ねらいうち can turn the next throw to, three to a row. */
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

  /**
   * Shows or hides the panel. Follows setStatusActive: fill before showing,
   * bring the entrance to rest on the way out, and — because a hidden
   * container's interactive children still hit-test — disable every button
   * inside it, not just the container.
   */
  private setHandActive(active: boolean): void {
    if (active) {
      // Every open starts on the hand itself: a picker left over from the
      // last one would be collecting an argument for a card already spent.
      this.handMode = 'hand';
      this.pendingCard = null;
      this.renderHandPanel();
    }
    if (active && !this.handUi.visible) popIn(this, this.handDim, this.handInner);
    if (!active) {
      restOverlay(this, this.handDim, this.handInner);
      // Hidden containers still hit-test — see setEventActive.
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
    // After the visibility flip, which is what both of these read.
    this.refreshSpin();
    this.refreshBoardButtons();
    // A closing panel may be uncovering a pending job choice or exam. Neither
    // can actually be pending while カード is armed — `canBuy`/`canPlay` are
    // shut by both — but the panel is refreshed on the same schedule as every
    // other overlay rather than on an argument about what cannot happen.
    if (!active) {
      this.refreshJobChoice();
      this.refreshExam();
    }
  }

  /**
   * きゅうけい: the ⏸ corner button and the panel it opens, holding
   * メニューへ and リセット — moved off the board by task 11. Same shape as
   * every other overlay in this file: a dim, an inner container, popIn on
   * open and restOverlay on close (see buildStatusUi).
   *
   * The ⏸ button itself is never disableInteractive'd, for the same reason
   * the board's old メニューへ never was: リセット is a spectator's only way
   * back to the lobby, and メニューへ is the escape hatch for a listener
   * that died on a persistent error (rules denial, an App Check token it
   * cannot refresh) — see the `halted` field's own comment, and
   * showRoomError/onError, neither of which touches ⏸ or `pauseUi`. If this
   * button ever went dead under that latch, both escape hatches behind it
   * would be unreachable and the player stuck in a room they cannot leave —
   * the one outcome this task must not produce.
   *
   * ⏸ opens unconditionally — over any of the other six overlays included —
   * because `boardButtons` deliberately keeps リセット reachable while an
   * event, job, or exam modal is stuck open (its thrower gone), and that is
   * the exact moment the remaining players most need this button to work.
   * An earlier revision gated the open instead and made that recovery path
   * unreachable; see the PR history for why that was wrong.
   *
   * Opening over a live panel instead of refusing to means きゅうけい can
   * legitimately sit at depth 20 above another depth-20 overlay, so taps
   * inside it must not reach the buttons of whatever is underneath —
   * `makeButton` images claim their whole padded canvas as their hit rect,
   * so a corner of some button behind the panel can sit under empty-looking
   * panel space. Every other overlay in this file solves the equivalent
   * problem by being mutually exclusive with the others, so a
   * non-interactive dim was always enough; きゅうけい is the one overlay
   * that must open over another, so its dim is the one that is made
   * interactive (see setPauseActive) — it consumes every pointer event
   * inside the full-screen rectangle that is not one of きゅうけい's own
   * buttons, stopping it there rather than letting it fall through to
   * whatever is behind. Phaser's default `topOnly` input behaviour (only the
   * topmost interactive object under the pointer fires) is what makes this
   * sufficient; nothing in this project overrides it.
   */
  private buildPauseUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    // A plain white chip, the same texture helper every other rounded shape
    // here uses, at radius = size / 2 for a circle.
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
    // Two bars over the chip, so it reads ⏸ rather than a blank disc. Ink,
    // not PANEL_FILL: the chip is white and PANEL_FILL is now white too, so
    // the panel token would paint the bars invisible on their own chip.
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

    // Verbatim from the board's old メニューへ, guard included: no guard
    // beyond the panel's own open/close, because it needs no network.
    const menu = makeButton(this, 0, -30, 220, 56, 'メニューへ', 'ghost', 22);
    this.pauseMenuButton = menu.image.on('pointerdown', () => {
      // Same deferred-start race as onRoom: a snapshot landing before this
      // queued start flushes must not also queue a second scene.start.
      this.leaving = true;
      this.scene.start('Menu');
    });
    addPressEffect(this, menu);

    // Verbatim from the board's old リセット, guard included:
    // refreshBoardButtons still decides whether this is reachable, from the
    // same boardButtons() rule as before this task — see there.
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

  /**
   * Toggles きゅうけい exactly like every other overlay's own setXActive:
   * popIn on open, restOverlay on close, visibility flipped, and the
   * panel's own buttons armed or disarmed with it. Hidden Phaser containers
   * still hit-test their interactive children (see setEventActive), so
   * メニューへ and リセット would otherwise go on catching taps at their
   * panel position even while the panel itself is invisible — and the same
   * trap applies to `pauseDim` itself, which is why its interactivity is
   * toggled here on the same schedule as the two buttons, not left armed
   * once and forgotten: armed while closed, it would swallow every tap on
   * the ⏸ button that is meant to open the panel in the first place.
   *
   * `pauseDim` being interactive at all is what lets きゅうけい open over
   * another live overlay (see buildPauseUi's doc comment): armed, it
   * catches every pointer event across the full screen except the panel's
   * own buttons (which sit above it and, per Phaser's default `topOnly`
   * input behaviour, claim the event first), so a tap meant for whatever
   * this panel is covering stops at the dim instead of falling through to a
   * live button underneath.
   *
   * リセット's own guard is unchanged by this: refreshBoardButtons still
   * decides whether it is *safe*, from the same boardButtons() rule as
   * before this task. This call only decides whether it can be *reached* at
   * all — which is also why refreshBoardButtons runs again below, so a
   * リセット that was live before the panel closed does not stay
   * interactive underneath it.
   */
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
    // After the visibility flip, which is what both of these read — the
    // spin button and boardResetButton both sit under whichever dim
    // currently covers the board (this one included, now that it is
    // interactive), exactly like every other overlay's own hazard.
    this.refreshSpin();
    this.refreshBoardButtons();
  }

  /**
   * Arms カード from the room, the queue, and what is open over the board,
   * and re-counts the hand on its badge.
   *
   * Hidden outright while spectating rather than merely greyed: a watcher
   * holds no hand, so the button would be a promise their seat cannot keep.
   * Otherwise the rule is `canUseCards`' — the turn player's own pre-spin
   * window, with a card to play or the price of one — narrowed by the two
   * things that narrow ルーレット as well: nothing arms under an overlay.
   * This button sits outside every one of their containers, so it is the
   * `covered` check below, not a dim, that has to shut it — six of those
   * dims are still non-interactive, since those panels are mutually
   * exclusive with one another and never need to stop a tap reaching what
   * they cover from outside; きゅうけい's own dim is the one exception,
   * interactive precisely because it has to open *over* another panel (see
   * setPauseActive). And nothing arms while a beat is still playing.
   *
   * Run from `refreshBoardButtons` alone, which is the one call every path
   * that could change any of that goes through: a whole-state render (through
   * setEventActive), the end of every replay (through drain's own callback),
   * and every panel that opens or closes over the board. The badge rides
   * along rather than living in `renderStats` for the same reason — that
   * method draws whoever is *acting*, and the hand is this device's own.
   */
  private refreshCardsButton(): void {
    const mine = this.myPlayerIndex();
    const seated = mine !== null;
    this.cardsButton.setVisible(seated);
    this.cardsLabel.setVisible(seated);
    this.cardsCount.setVisible(seated);

    // From `this.state`, the snapshot on screen, not `this.room` — the same
    // reasoning as renderStats: during a queued replay the two are different
    // documents, and a badge from the newer one would count cards the board
    // has not shown being dealt yet.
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

  /**
   * やすむ: on screen whenever this device's own player is carrying enough
   * stress to shed, live only inside the window `canRestNow` describes.
   *
   * Visibility reads the stress off `this.state` — the snapshot on screen,
   * not `this.room` — for the same reason the カード badge does: during a
   * queued replay the two are different documents, and a button that appeared
   * off the newer one would offer a break for stress the board has not shown
   * being dealt yet. Whether the tap is *allowed* still reads the room, which
   * is what the write will be judged against.
   *
   * Being visible-but-dead off-turn is deliberate: a table can see that
   * someone is stressed enough to be thinking about it.
   */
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
      // A die already up over the board is a spin this player started; the
      // break is not a second thing they can be doing at the same time.
      !this.tumbling &&
      this.pending.length === 0 &&
      !covered &&
      canRestNow(this.room, this.clientId);

    this.restButton.setAlpha(live ? 1 : 0.4);
    this.restLabel.setAlpha(live ? 1 : 0.5);
    if (live) this.restButton.setInteractive({ useHandCursor: true });
    else this.restButton.disableInteractive();
  }

  /**
   * Commits a break. Nothing animates here: this device waits for its own
   * snapshot like every other, exactly as `takeTurn` does.
   *
   * Both writing buttons go down for the same reason they do there — the
   * window they each read is closed by this write, but that is only *read* at
   * the next refresh, which nothing on this path runs until the snapshot
   * lands. The restore goes back through the refreshes rather than straight
   * to `setInteractive`: on the losing side of a version race the room has
   * moved on, and each button must be armed from what the room says now.
   */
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

  /** Opens the panel, if the room still says this device may use cards. */
  private onCardsPressed(): void {
    if (this.halted) return;
    if (!canUseCards(this.room, this.clientId)) return;
    this.setHandActive(true);
  }

  /**
   * A card in the hand. A self card with no argument is played on this one
   * tap; an attack card and ねらいうち each ask for theirs first, in a picker
   * the same panel wears. The reducer re-checks all of it, so a row minted
   * from a snapshot the room has since moved past is refused rather than
   * misapplied.
   */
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

  /**
   * かう. The draw is minted here, at the call site, and passed into
   * `applyBuy`: randomness belongs to whoever mints the action, never to the
   * reducer that folds it — see `rollRoulette` for the whole argument.
   */
  private onBuyPressed(): void {
    this.commitCard(applyBuy(this.room, Math.random()), 'buy');
  }

  /** もどる backs a picker out to the hand; とじる shuts the panel. */
  private onHandBack(): void {
    if (this.handMode === 'hand') {
      this.setHandActive(false);
      return;
    }
    this.handMode = 'hand';
    this.pendingCard = null;
    this.renderHandPanel();
  }

  /**
   * Closes the panel and commits, the way every other control here writes:
   * the button that started it goes dead so a double tap cannot write twice,
   * and the snapshot the write produces brings it back.
   *
   * The disable comes after the close, not before — `setHandActive` runs
   * `refreshCardsButton` on its way out, which would arm the very button this
   * is taking away. And the restore goes through that same refresh rather
   * than straight to `setInteractive`, for the reason `onJobPressed` spells
   * out: on the losing side of a version race the room has moved on, and the
   * button must be armed from what the room says now.
   */
  private commitCard(next: Room, what: string): void {
    if (this.halted) return;
    if (!canUseCards(this.room, this.clientId)) return;

    this.setHandActive(false);
    this.cardsButton.disableInteractive();
    this.commitOrRestore(next, () => this.refreshCardsButton(), what);
  }

  /**
   * Applies `boardButtons` to what is currently open. ステータス sits
   * outside every popup, and every popup's dim but きゅうけい's own is
   * non-interactive — those six are mutually exclusive with one another and
   * never need to stop a tap reaching what they cover from outside — so
   * without this a stray tap would reach straight through whatever covers
   * it; see the helper for why the event, job, and exam popups are
   * リセット's exceptions.
   *
   * `boardButtons` itself is unchanged by task 11 — `live.reset` still means
   * exactly what it meant when リセット sat on the board. リセット now lives
   * inside きゅうけい instead, so `live.reset` alone is no longer enough: a
   * hidden Phaser container does not stop its interactive children from
   * hit-testing (see setPauseActive), so `boardResetButton` also needs
   * `pauseUi.visible` before it is safe to arm — otherwise it would come
   * alive the moment `live.reset` turned true, long before anyone had
   * opened the panel it sits inside.
   */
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

    // カード sits beside ステータス, outside every popup, so it needs the same
    // treatment — and one more rule of its own: it is a write, so it is
    // hidden outright while spectating. やすむ is its mirror on the left and
    // lives under the same rules.
    this.refreshCardsButton();
    this.refreshRestButton();

    // `boardButtons` reads only what is *open*, so it cannot see that a beat
    // is mid-flight — and the splashes draw at depth 19, under the status
    // panel's 20. Without this, closing a panel at the head of a splash
    // re-arms ステータス through this very call, and a tap during the throw
    // or the hold covers the result again. `animating` is the queue's own
    // "a turn is playing" flag, which is exactly the window to hold it shut.
    // `pauseUi.visible` joins the same guard for its own reason, not this
    // one: きゅうけい's own dim is interactive (see setPauseActive) and
    // already stops a tap from physically reaching this far while it is
    // open, but that is a property of one dim among seven, not something
    // this method can lean on for the other six — so ステータス's own
    // arm/disarm still checks pauseUi.visible directly here, the same way
    // it already checks every other overlay above.
    if (live.status && !this.animating && !this.pauseUi.visible) {
      this.statusButton.setInteractive({ useHandCursor: true });
    } else {
      this.statusButton.disableInteractive();
    }
  }

  // Visibility alone is not enough: a hidden container's interactive children
  // still land in the pointer hit-test, which would leave dead zones over the
  // board and swallow taps on ルーレット. Same reason as
  // BirdScene.setGameOverUiActive.
  private setEventActive(active: boolean): void {
    if (active && !this.eventUi.visible) popIn(this, this.eventDim, this.eventInner);
    if (!active) restOverlay(this, this.eventDim, this.eventInner);
    this.eventUi.setVisible(active);
    // Only ever disabled here. Whether the button is live at all — and
    // whether it is drawn, label and all — is renderEventPanel's call, since
    // a player who did not throw has no button; it runs before every path
    // that opens the popup, so there is nothing to enable here and nothing
    // stale to hide either. The ring is taken down with it: a popup retired
    // while a write was in flight would otherwise leave it turning, hidden,
    // for the rest of the session.
    if (!active) {
      this.nextButton.disableInteractive();
      this.setSpinnerActive(false);
    }
    this.closeCoveredStatus(active);
    this.closeCoveredHand(active);
    this.closeCoveredPause(active);
    this.refreshBoardButtons();
  }

  /**
   * `celebrate` is false where the panel is merely being *rendered* rather
   * than reached: a reload into a room whose match already ended comes
   * through renderAll, whose contract is that the first snapshot is where we
   * came in — render it, never animate it. Confetti and a 1.6s fanfare for a
   * match this device never watched break that, and the fanfare loudly.
   */
  private setResultActive(active: boolean): void {
    if (active && !this.resultUi.visible) {
      popIn(this, this.resultDim, this.resultInner);
      // The run is over however we got here: the tune goes down and stays
      // down, so no later tap or snapshot starts it under the panel.
      this.silenceBgm();
    }
    // The panel going away takes the ceremony with it. Without this its
    // timers would go on firing into a hidden panel, and the dim it made
    // interactive for the skip would keep its hit area — a hidden Phaser
    // object still hit-tests, so it would swallow taps meant for the board.
    //
    // The confetti goes down here too, rather than in finishCeremony: the
    // ceremony ends CEREMONY_COUNT_UP after the winner lands and the confetti
    // is meant to outlive it, so only the panel closing cuts it short.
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

  /**
   * The three panels are mutually exclusive, and an event or a result wins.
   *
   * Another player's turn can reach an event — or finish the match — while
   * this player has ステータス open. Stacking them is not just untidy: no dim
   * layer is interactive, so つぎへ and the result's リセット would go on
   * taking taps from underneath the status panel, and リセット clears the
   * match for all four players before anyone has read the result.
   *
   * Called only after the covering panel's own visibility is already set,
   * because `setStatusActive` re-arms ルーレット from what is visible — run
   * the other way round it would bring the button back alive under the popup.
   */
  private closeCoveredStatus(active: boolean): void {
    if (active && this.statusUi.visible) this.setStatusActive(false);
  }

  /**
   * The カード panel's half of the rule above, and it needs its own method
   * rather than a second line inside `closeCoveredStatus`.
   *
   * `setHandActive` calls that helper *after* its own `setVisible`, exactly
   * as the status panel does — so a `closeCoveredStatus` taught to close the
   * hand panel too would close the very panel that call had just opened.
   * Only the two panels that can genuinely arrive over an open hand call this
   * one: an event popup and the result. Neither the job modal nor the exam
   * can, because `refreshJobChoice` and `refreshExam` both refuse to open
   * while `handUi` is visible.
   *
   * The window this closes is real, not theoretical: `takeTurn` takes
   * ルーレット away but the カード button only goes down at the next
   * `refreshBoardButtons`, so between なげる！ and the snapshot it produces
   * the panel can still be opened — and it would then be sitting at depth 20
   * beside the popup that turn opens, with its rows taking taps over つぎへ
   * and, at the end of a match, over the result's リセット. (`takeTurn` now
   * disables the button as well, so this is belt and braces for every other
   * path a popup can arrive on.)
   */
  private closeCoveredHand(active: boolean): void {
    if (active && this.handUi.visible) this.setHandActive(false);
  }

  /**
   * きゅうけい's half of the same rule. ⏸ is deliberately never
   * disableInteractive'd (see buildPauseUi), so a snapshot can open any of
   * the five panels above while パウズ already sits on top of them in the
   * display list (see buildPauseUi's own doc comment). `pauseDim` being
   * interactive (see setPauseActive) stops a tap in パウズ's own empty space
   * from falling through to whatever just opened underneath it — but it
   * does nothing about パウズ's own buttons, which sit above that dim and,
   * like every `makeButton` image, claim their whole padded canvas as their
   * hit rect regardless of what is behind them: a tap meant for つぎへ on
   * the panel now open beneath can still land on リセット or メニューへ
   * instead, if they happen to share a screen position. Without this, that
   * tap reaches a write the player never intended — see the task note this
   * method was added for.
   */
  private closeCoveredPause(active: boolean): void {
    if (active && this.pauseUi.visible) this.setPauseActive(false);
  }
}
