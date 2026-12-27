import type { StatKey, Tier } from '@aoharu/life-core';

export const TIER_THEME: Record<
  Tier,
  { icon: string; iconTint: number; fill: number; stroke: number; badge: number }
> = {
  great: {
    icon: 'life-icon-great',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0xf6c344,
  },
  good: {
    icon: 'life-icon-good',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0x79cf9b,
  },
  bad: {
    icon: 'life-icon-bad',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0x9fb3cc,
  },
  terrible: {
    icon: 'life-icon-terrible',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0xe8695f,
  },
};

export const TIER_GLOW: Record<Tier, number> = {
  great: TIER_THEME.great.badge,
  good: TIER_THEME.good.badge,
  bad: TIER_THEME.bad.badge,
  terrible: TIER_THEME.terrible.badge,
};

export const HEART_THEME = {
  icon: 'life-icon-heart',
  iconTint: 0xffffff,
  fill: 0xfbf6ec,
  stroke: 0xe6dbc6,
  badge: 0xff9ab8,
};

export const CARD_THEME = {
  icon: 'life-icon-card',
  iconTint: 0xffffff,
  fill: 0xfbf6ec,
  stroke: 0xe6dbc6,
  badge: 0xb39bea,
};

export const STAT_ICONS: Record<StatKey, string> = {
  money: 'life-icon-money',
  smart: 'life-icon-smart',
  beauty: 'life-icon-beauty',
  art: 'life-icon-art',
  sport: 'life-icon-sport',
  stress: 'life-icon-stress',
};

export const PAYDAY_THEME = {
  icon: STAT_ICONS.money,
  iconTint: 0xffffff,
  fill: 0xfbf6ec,
  stroke: 0xe6dbc6,
  badge: 0x6fc9c0,
};

export const MEDAL_ICON = 'life-icon-medal';

export const RANK_MEDAL_TINTS: readonly [number, number, number, null] = [
  0xe0a92b,
  0x9aa6bd,
  0xc07a45,
  null,
];

export function dieIcon(roll: number): string {
  const face = Number.isInteger(roll) && roll >= 1 && roll <= 6;
  return face ? `life-icon-die-cube-${roll}` : 'life-icon-die-cube-blank';
}

export const LIFE_ICON_FILES: Record<string, string> = {
  'life-icon-great': 'life-icons/round-star.svg',
  'life-icon-good': 'life-icons/thumb-up.svg',
  'life-icon-bad': 'life-icons/thumb-down.svg',
  'life-icon-terrible': 'life-icons/death-skull.svg',
  'life-icon-money': 'life-icons/two-coins.svg',
  'life-icon-smart': 'life-icons/graduate-cap.svg',
  'life-icon-beauty': 'life-icons/sparkles.svg',
  'life-icon-art': 'life-icons/palette.svg',
  'life-icon-sport': 'life-icons/soccer-ball.svg',
  'life-icon-stress': 'life-icons/lightning-storm.svg',
  'life-icon-heart': 'life-icons/heart.svg',
  'life-icon-card': 'life-icons/card-pickup.svg',
  'life-icon-medal': 'life-icons/award.svg',
  'life-icon-calm': 'life-icons/meditation.svg',
  'life-icon-family': 'life-icons/family-house.svg',
  'life-icon-ring': 'life-icons/diamond-ring.svg',
  'life-icon-baby': 'life-icons/baby-face.svg',
  'life-icon-die-cube-blank': 'life-icons/die-cube-blank.svg',
  'life-icon-die-cube-1': 'life-icons/die-cube-1.svg',
  'life-icon-die-cube-2': 'life-icons/die-cube-2.svg',
  'life-icon-die-cube-3': 'life-icons/die-cube-3.svg',
  'life-icon-die-cube-4': 'life-icons/die-cube-4.svg',
  'life-icon-die-cube-5': 'life-icons/die-cube-5.svg',
  'life-icon-die-cube-6': 'life-icons/die-cube-6.svg',
};
