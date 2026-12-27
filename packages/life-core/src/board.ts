import type { Effects } from './stats';

export const TIERS = ['great', 'good', 'bad', 'terrible'] as const;

export type Tier = (typeof TIERS)[number];

export const STRESS_LIMIT = 100;

export const REST_STRESS_MIN = STRESS_LIMIT / 2;

export function restRelief(stage: number): number {
  return 60 * (stage + 1);
}

export function downgradeTier(tier: Tier): Tier {
  return TIERS[Math.min(TIERS.length - 1, TIERS.indexOf(tier) + 1)];
}

export interface Square {
  label: string;
  tier: Tier | null;
  card?: true;
  heart?: true;
  payday?: true;
}

export interface LifeEvent {
  label: string;
  effects: Effects;
  others?: Effects;
}

export const STAGE_NAMES = ['高校1年', '高校2年', '高校3年', '大学', '社会人'] as const;

export const STAGE_LENGTH = 30;
export const GOAL_INDEX = STAGE_LENGTH - 1;
