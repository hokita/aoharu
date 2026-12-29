import { TIERS, type Tier } from './board';
import { isPartnerName, PARTNER_NAMES } from './partnerNames';
import type { Effects } from './stats';

const PARTNERS = ['none', 'dating', 'married'] as const;

export type Partner = (typeof PARTNERS)[number];

export interface RomanceEvent {
  label: string;
  line: string;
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
        line: '{n} と つきあうことに',
        effects: { beauty: 40, stress: -30 },
        requires: 'none',
        sets: 'dating',
        babies: 0,
      },
    ],
    good: [
      {
        label: 'はじめてのデート',
        line: '{n} と はじめてのデート',
        effects: { beauty: 30, stress: -20 },
        requires: 'dating',
        sets: 'dating',
        babies: 0,
      },
    ],
    terrible: [
      {
        label: '初恋やぶれる',
        line: '{n} に ふられた',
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
        line: '{n} と であった',
        effects: { beauty: 50, stress: -30 },
        requires: 'none',
        sets: 'dating',
        babies: 0,
      },
    ],
    good: [
      {
        label: '文化祭をふたりで',
        line: '{n} と 文化祭をまわった',
        effects: { beauty: 35, stress: -25 },
        requires: 'dating',
        sets: 'dating',
        babies: 0,
      },
    ],
    terrible: [
      {
        label: '大失恋',
        line: '{n} に ふられた',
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
        line: '{n} に 告白された',
        effects: { beauty: 150, stress: -80 },
        requires: 'none',
        sets: 'dating',
        babies: 0,
      },
    ],
    good: [
      {
        label: 'いっしょに勉強する',
        line: '{n} と いっしょに勉強',
        effects: { smart: 90, stress: -50 },
        requires: 'dating',
        sets: 'dating',
        babies: 0,
      },
    ],
    terrible: [
      {
        label: '受験前に破局',
        line: '{n} と わかれた',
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
        line: '{n} と 恋におちた',
        effects: { beauty: 180, stress: -100 },
        requires: 'none',
        sets: 'dating',
        babies: 0,
      },
    ],
    good: [
      {
        label: 'デートがうまくいく',
        line: '{n} と のデート、大成功',
        effects: { beauty: 120, stress: -50 },
        requires: 'dating',
        sets: 'dating',
        babies: 0,
      },
    ],
    terrible: [
      {
        label: '大失恋する',
        line: '{n} に ふられた',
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
        line: '{n} と であった',
        effects: { beauty: 200, stress: -100 },
        requires: 'none',
        sets: 'dating',
        babies: 0,
      },
      {
        label: 'プロポーズ成功、結婚！',
        line: '{n} と 結婚！',
        effects: { beauty: 250, money: -100, stress: -150 },
        requires: 'dating',
        sets: 'married',
        babies: 0,
      },
      {
        label: '赤ちゃんが生まれる',
        line: '{n} との 赤ちゃん',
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
        line: '{n} と わかれた',
        effects: { beauty: -200, stress: 250 },
        requires: 'dating',
        sets: 'none',
        babies: 0,
      },
    ],
  },
];

export type RomanceMoment = 'wedding' | 'baby';

const ROMANCE_EVENTS: RomanceEvent[] = ROMANCE_STAGES.flatMap((chapter) =>
  Object.values(chapter).flat(),
);

const MOMENT_OF_LABEL = new Map<string, RomanceMoment>(
  ROMANCE_EVENTS.flatMap((event): [string, RomanceMoment][] => {
    if (event.babies > 0) return [[event.label, 'baby']];
    if (event.sets === 'married') return [[event.label, 'wedding']];
    return [];
  }),
);

const NAME_SLOT = '{n}';

const LINE_OF_LABEL = new Map(ROMANCE_EVENTS.map((event) => [event.label, event.line]));

export function romanceLine(label: string, partnerName: string): string | null {
  return LINE_OF_LABEL.get(label)?.replace(NAME_SLOT, partnerName) ?? null;
}

export function partnerNameAfter(
  romance: RomanceEvent,
  current: string | null,
  fresh: () => string,
): string | null {
  if (romance.sets === 'none') return null;
  return current ?? fresh();
}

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

export function partnerNameOf(player: { partnerName?: unknown }): string | null {
  return isPartnerName(player.partnerName) ? player.partnerName : null;
}

export function childrenOf(player: { children?: unknown }): number {
  const value = player.children;
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

export const ROMANCE_GLYPHS =
  ROMANCE_EVENTS.map((event) => event.label + event.line.replace(NAME_SLOT, '')).join('') +
  PARTNER_NAMES.join('');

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
