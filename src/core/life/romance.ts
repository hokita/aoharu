// The love a life finds along the way: 恋人, 結婚, and the children after.
// Rebalancing the romances is edits to this file and nothing else.
//
// Unlike board.ts's pools, these events carry *state*: each names the standing
// it requires and the standing it leaves behind, so a single player can fall
// in love, a dating one can be proposed to, and only the married are dealt a
// birth. The reducer merges whichever of these the turn player qualifies for
// into the landed square's pool — data-and-arithmetic only, like jobs.ts. It
// takes TIERS from board.ts to walk the pools in board order, and board.ts
// imports nothing back, so the module tree stays a tree.

import { TIERS, type Tier } from './board';
import type { Effects } from './stats';

/** Where a heart stands. Every player starts at 'none'. */
export const PARTNERS = ['none', 'dating', 'married'] as const;

export type Partner = (typeof PARTNERS)[number];

export interface RomanceEvent {
  label: string;
  effects: Effects;
  /** The standing a player must hold to be dealt this. */
  requires: Partner;
  /** The standing it leaves them in. */
  sets: Partner;
  /** Children delivered. Only a married player's events ever carry any. */
  babies: number;
}

/** What one child is worth at the final ranking, on top of the six stats. */
export const CHILD_BONUS = 100;

/**
 * One stage's romance events, keyed by the tier of the square that deals
 * them. Parallel to STAGES, which `lifeRomance.test.ts` holds as an
 * invariant — a stage added to board.ts without a chapter here would
 * silently offer no romance at all.
 *
 * The pools obey board.ts's own tier promises, children counted: a great
 * square's romance is good news, a terrible square's is heartbreak. Weddings
 * and births belong to 社会人 alone.
 *
 * School therefore deals 恋人, a date, and 失恋 — and the date is not padding.
 * Marriage being 社会人's alone leaves 'none' as the only other standing a
 * school event could set, so without an event that *keeps* 'dating' every
 * romance a 恋人 could be dealt at school was a breakup, and the ハートマス
 * — whose whole character is that the draw decides — decided nothing.
 */
type RomanceStage = Record<Tier, RomanceEvent[]>;

const quiet: Pick<RomanceStage, 'bad' | 'terrible'> = { bad: [], terrible: [] };

export const ROMANCE_STAGES: RomanceStage[] = [
  {
    ...quiet,
    great: [
      {
        label: '初めての恋人',
        effects: { beauty: 40, stress: -30 },
        requires: 'none',
        sets: 'dating',
        babies: 0,
      },
    ],
    good: [
      {
        label: 'はじめてのデート',
        effects: { beauty: 30, stress: -20 },
        requires: 'dating',
        sets: 'dating',
        babies: 0,
      },
    ],
    terrible: [
      {
        label: '初恋やぶれる',
        effects: { beauty: -40, stress: 60 },
        requires: 'dating',
        sets: 'none',
        babies: 0,
      },
    ],
  },
  {
    ...quiet,
    great: [
      {
        label: '運命の出会い',
        effects: { beauty: 50, stress: -30 },
        requires: 'none',
        sets: 'dating',
        babies: 0,
      },
    ],
    good: [
      {
        label: '文化祭をふたりで',
        effects: { beauty: 35, stress: -25 },
        requires: 'dating',
        sets: 'dating',
        babies: 0,
      },
    ],
    terrible: [
      {
        label: '大失恋',
        effects: { beauty: -40, stress: 60 },
        requires: 'dating',
        sets: 'none',
        babies: 0,
      },
    ],
  },
  {
    ...quiet,
    great: [
      {
        label: '卒業式で告白される',
        effects: { beauty: 150, stress: -80 },
        requires: 'none',
        sets: 'dating',
        babies: 0,
      },
    ],
    good: [
      {
        label: 'いっしょに勉強する',
        effects: { smart: 90, stress: -50 },
        requires: 'dating',
        sets: 'dating',
        babies: 0,
      },
    ],
    terrible: [
      {
        label: '受験前に破局',
        effects: { beauty: -100, stress: 120 },
        requires: 'dating',
        sets: 'none',
        babies: 0,
      },
    ],
  },
  {
    ...quiet,
    great: [
      {
        label: 'キャンパスで恋におちる',
        effects: { beauty: 180, stress: -100 },
        requires: 'none',
        sets: 'dating',
        babies: 0,
      },
    ],
    good: [
      {
        label: 'デートがうまくいく',
        effects: { beauty: 120, stress: -50 },
        requires: 'dating',
        sets: 'dating',
        babies: 0,
      },
    ],
    terrible: [
      {
        label: '大失恋する',
        effects: { beauty: -250, stress: 200 },
        requires: 'dating',
        sets: 'none',
        babies: 0,
      },
    ],
  },
  {
    ...quiet,
    great: [
      {
        label: '運命の人に出会う',
        effects: { beauty: 200, stress: -100 },
        requires: 'none',
        sets: 'dating',
        babies: 0,
      },
      {
        label: 'プロポーズ成功、結婚！',
        effects: { beauty: 250, money: -100, stress: -150 },
        requires: 'dating',
        sets: 'married',
        babies: 0,
      },
      {
        label: '赤ちゃんが生まれる',
        effects: { beauty: 150, money: -100, stress: -50 },
        requires: 'married',
        sets: 'married',
        babies: 1,
      },
    ],
    good: [],
    terrible: [
      {
        label: '破局してしまう',
        effects: { beauty: -200, stress: 250 },
        requires: 'dating',
        sets: 'none',
        babies: 0,
      },
    ],
  },
];

/** The milestones worth their own fanfare rather than their tier's stinger. */
export type RomanceMoment = 'wedding' | 'baby';

/**
 * Built from the pools, so a wedding written into a later chapter is
 * announced without touching this classifier. Keyed by label because that is
 * all a TurnLog carries: `requires`/`sets`/`babies` are pool bookkeeping the
 * reducer strips before writing (see state.ts), and the scene reading the log
 * has only the line the popup prints.
 */
const MOMENT_OF_LABEL = new Map<string, RomanceMoment>(
  ROMANCE_STAGES.flatMap((chapter) =>
    Object.values(chapter)
      .flat()
      .flatMap((event): [string, RomanceMoment][] => {
        if (event.babies > 0) return [[event.label, 'baby']];
        if (event.sets === 'married') return [[event.label, 'wedding']];
        return [];
      }),
  ),
);

/**
 * The milestone `label` marks, or null when the event is an ordinary romance
 * — a first 恋人 or a 失恋 says enough through its tier's own stinger.
 */
export function romanceMoment(label: string): RomanceMoment | null {
  return MOMENT_OF_LABEL.get(label) ?? null;
}

/** The romance events `partner` qualifies for on this stage and tier. */
export function romancePool(stage: number, tier: Tier, partner: Partner): RomanceEvent[] {
  const chapter = ROMANCE_STAGES[stage];
  if (chapter === undefined) return [];
  return chapter[tier].filter((event) => event.requires === partner);
}

/**
 * Where a player's heart stands, however the document spells it.
 *
 * Total over garbage like `jobById`: a document from before romance existed
 * has no `partner` key at all, and its holder is simply single.
 */
export function partnerOf(player: { partner?: unknown }): Partner {
  const value = player.partner;
  return value === 'dating' || value === 'married' ? value : 'none';
}

/**
 * How many children a player has, however the document spells it. Total for
 * the same reason as `partnerOf` — absent reads as none, garbage reads as
 * none rather than propagating into arithmetic or a repeat().
 */
export function childrenOf(player: { children?: unknown }): number {
  const value = player.children;
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

/**
 * The largest family the badge will draw. The count comes off a network
 * document, and `'👶'.repeat` of an absurd value would build an absurd
 * string for every connected client to paint.
 */
const BADGE_CHILD_CAP = 8;

/** The 💕/💍 and 👶s after a name. OS emoji, so no glyph preload needed. */
export function familyBadge(partner: Partner, children: number): string {
  const heart = partner === 'married' ? '💍' : partner === 'dating' ? '💕' : '';
  return heart + '👶'.repeat(Math.min(childrenOf({ children }), BADGE_CHILD_CAP));
}

/**
 * Every character romance adds to the drawable set, appended to LIFE_GLYPHS
 * wherever it is preloaded — derived from the pools so it cannot rot, same as
 * JOB_GLYPHS. The badges are deliberately absent: emoji come from the OS
 * emoji font, which Zen Maru Gothic has nothing to say about.
 */
export const ROMANCE_GLYPHS = ROMANCE_STAGES.map((stage) =>
  Object.values(stage)
    .flat()
    .map((event) => event.label)
    .join(''),
).join('');

/** One romance event as a ハートマス deals it: the event and where it came from. */
export interface HeartDraw {
  event: RomanceEvent;
  /** The tier whose pool holds it — what the popup colours itself by. */
  tier: Tier;
}

/**
 * Everything a ハートマス can deal `partner` on this stage: every tier's
 * romance at once, rather than the one tier a square promises.
 *
 * That mix is the square's whole character. `romancePool` is filtered by the
 * tier the board landed on, so heartbreak only ever reaches a player who
 * lands somewhere terrible; here the good and the bad sit in one pool and
 * the draw decides. A single player still cannot be dealt heartbreak — every
 * 失恋 requires 'dating' — so the gamble is real only once there is
 * something to lose.
 *
 * For that to be more than a promise, every stage a 恋人 can stand on needs
 * both halves in reach. Each chapter carries one for them — a date and a
 * 失恋 in school, the wedding and the breakup at 社会人 — because a pool
 * filtered down to a single entry is a verdict the draw cannot touch, which
 * is exactly what a dating player used to walk into. `lifeRomance.test.ts`
 * holds that as an invariant across every stage.
 */
export function heartPool(stage: number, partner: Partner): HeartDraw[] {
  const chapter = ROMANCE_STAGES[stage];
  if (chapter === undefined) return [];
  return TIERS.flatMap((tier) =>
    chapter[tier].filter((event) => event.requires === partner).map((event) => ({ event, tier })),
  );
}
