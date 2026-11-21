import { TIERS, type Tier } from './board';
import type { Effects } from './stats';

export const PARTNERS = ['none', 'dating', 'married'] as const;

export type Partner = (typeof PARTNERS)[number];

export interface RomanceEvent {
  label: string;
  effects: Effects;
  requires: Partner;
  sets: Partner;
  babies: number;
}

export const CHILD_BONUS = 100;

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

export type RomanceMoment = 'wedding' | 'baby';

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

export function romanceMoment(label: string): RomanceMoment | null {
  return MOMENT_OF_LABEL.get(label) ?? null;
}

export function romancePool(stage: number, tier: Tier, partner: Partner): RomanceEvent[] {
  const chapter = ROMANCE_STAGES[stage];
  if (chapter === undefined) return [];
  return chapter[tier].filter((event) => event.requires === partner);
}

export function partnerOf(player: { partner?: unknown }): Partner {
  const value = player.partner;
  return value === 'dating' || value === 'married' ? value : 'none';
}

export function childrenOf(player: { children?: unknown }): number {
  const value = player.children;
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

const BADGE_CHILD_CAP = 8;

export function familyBadge(partner: Partner, children: number): string {
  const heart = partner === 'married' ? '💍' : partner === 'dating' ? '💕' : '';
  return heart + '👶'.repeat(Math.min(childrenOf({ children }), BADGE_CHILD_CAP));
}

export const ROMANCE_GLYPHS = ROMANCE_STAGES.map((stage) =>
  Object.values(stage)
    .flat()
    .map((event) => event.label)
    .join(''),
).join('');

export interface HeartDraw {
  event: RomanceEvent;
  tier: Tier;
}

export function heartPool(stage: number, partner: Partner): HeartDraw[] {
  const chapter = ROMANCE_STAGES[stage];
  if (chapter === undefined) return [];
  return TIERS.flatMap((tier) =>
    chapter[tier].filter((event) => event.requires === partner).map((event) => ({ event, tier })),
  );
}
