export interface Stats {
  money: number;
  smart: number;
  beauty: number;
  art: number;
  sport: number;
  stress: number;
}

export type StatKey = keyof Stats;

export const STAT_KEYS: StatKey[] = ['money', 'smart', 'beauty', 'art', 'sport', 'stress'];

export const STAT_LABELS: Record<StatKey, string> = {
  money: 'お金',
  smart: '賢さ',
  beauty: '美容',
  art: '芸術',
  sport: '運動',
  stress: 'ストレス',
};

export const START_STATS: Stats = {
  money: 100,
  smart: 0,
  beauty: 0,
  art: 0,
  sport: 0,
  stress: 0,
};

export type Effects = Partial<Record<StatKey, number>>;

export const MAX_STAT_MAGNITUDE = 1e9;

function clampStat(value: number): number {
  return Math.max(-MAX_STAT_MAGNITUDE, Math.min(MAX_STAT_MAGNITUDE, value));
}

export function applyEffects(stats: Stats, effects: Effects): Stats {
  const next = { ...stats };
  for (const key of STAT_KEYS) {
    const delta = effects[key];
    if (delta !== undefined) next[key] = clampStat(next[key] + delta);
  }
  return next;
}

export function isGain(key: StatKey, delta: number): boolean {
  return key === 'stress' ? delta < 0 : delta > 0;
}

export function score(stats: Stats): number {
  return stats.money + stats.smart + stats.beauty + stats.art + stats.sport - stats.stress;
}

export interface StatLine {
  key: StatKey;
  value: number;
  delta: number | null;
}

export function statLines(stats: Stats, effects: Effects): StatLine[] {
  return STAT_KEYS.map((key) => ({
    key,
    value: stats[key],
    delta: effects[key] ?? null,
  }));
}
