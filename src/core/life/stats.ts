// The six numbers a life is measured in, and the arithmetic over them.
//
// Kept apart from board.ts and state.ts because both need it and neither owns
// it: the board writes effects in these terms, the reducer folds them, and the
// scene draws them. Nothing here imports anything, so that stays a tree rather
// than a cycle.

export interface Stats {
  /** 万円. May go negative — the board can bankrupt you. */
  money: number;
  smart: number;
  beauty: number;
  art: number;
  sport: number;
  /** The one stat you want low. `score` subtracts it. */
  stress: number;
}

export type StatKey = keyof Stats;

/**
 * Draw order, used by every place that renders stats.
 *
 * The HUD grid, the event popup and the result panel all iterate this rather
 * than listing the stats themselves, so the six stay in one order and a new
 * one cannot be added to `Stats` and then quietly go undrawn.
 */
export const STAT_KEYS: StatKey[] = ['money', 'smart', 'beauty', 'art', 'sport', 'stress'];

export const STAT_LABELS: Record<StatKey, string> = {
  money: 'お金',
  smart: '賢さ',
  beauty: '美容',
  art: '芸術',
  sport: '運動',
  stress: 'ストレス',
};

/** What every player starts with. Money only: the rest is what a life adds. */
export const START_STATS: Stats = {
  money: 100,
  smart: 0,
  beauty: 0,
  art: 0,
  sport: 0,
  stress: 0,
};

/** What one event does. Absent keys are untouched, not zeroed. */
export type Effects = Partial<Record<StatKey, number>>;

/**
 * The largest magnitude any stat may carry.
 *
 * Every value already has to be finite, but two finite values can still
 * sum to Infinity in score()'s addition — 1e9 is nowhere near a real
 * match's numbers (START_STATS.money is 100) but keeps six stats' worth
 * of headroom well under Number.MAX_VALUE.
 *
 * Defined here rather than in room.ts, which used to declare its own copy:
 * this is a leaf module, so the bound lives next to the arithmetic
 * (`applyEffects`) that actually has to respect it, and room.ts's
 * `isRenderable` imports this same constant to check that the arithmetic
 * held — one number, agreed on by the reducer and the validator, rather
 * than two that could drift apart.
 */
export const MAX_STAT_MAGNITUDE = 1e9;

/** `value`, pulled back inside `[-MAX_STAT_MAGNITUDE, MAX_STAT_MAGNITUDE]`. */
function clampStat(value: number): number {
  return Math.max(-MAX_STAT_MAGNITUDE, Math.min(MAX_STAT_MAGNITUDE, value));
}

/**
 * Folds `effects` into `stats`, clamping every written value to
 * `MAX_STAT_MAGNITUDE`.
 *
 * Without the clamp, a forged player already sitting at the bound (only
 * reachable by a hand-built document — no real match's numbers come close)
 * who then lands any ordinary event naming that stat would be pushed past
 * it, and the resulting state is exactly one `isRenderable` is bound to
 * reject on every connected client: an accepted state has to fold into
 * another accepted state, not into one the validator wedges the room on.
 * Clamping here, at the one place every stat mutation already funnels
 * through — the ordinary event path, and (via this same function)
 * `playCard`'s `bill`/`stressball` branches — closes that for the whole
 * system in one spot, rather than at each call site separately.
 */
export function applyEffects(stats: Stats, effects: Effects): Stats {
  const next = { ...stats };
  for (const key of STAT_KEYS) {
    const delta = effects[key];
    if (delta !== undefined) next[key] = clampStat(next[key] + delta);
  }
  return next;
}

/** Whether a delta is good news — the only stat where up is down. */
export function isGain(key: StatKey, delta: number): boolean {
  return key === 'stress' ? delta < 0 : delta > 0;
}

/** The single number a run is judged on, and the one `saveBest` stores. */
export function score(stats: Stats): number {
  return stats.money + stats.smart + stats.beauty + stats.art + stats.sport - stats.stress;
}

/** One row of the event popup's grid: where a stat stands, and what just moved it. */
export interface StatLine {
  key: StatKey;
  value: number;
  /** null when the event left this stat alone — the popup then draws no delta. */
  delta: number | null;
}

/**
 * All six stats as the event popup draws them.
 *
 * `stats` is the player's state *after* the event, so the caller passes the
 * post-`applyEffects` value and the same effects that produced it. Six rows
 * always, in STAT_KEYS order: the popup's cells are built once and reused, so
 * a variable-length list would leave stale text behind.
 *
 * `delta` distinguishes null from 0 on purpose. An event that names a stat
 * said something about it even when the number did not move, and "+0" is a
 * different thing to read than a blank.
 */
export function statLines(stats: Stats, effects: Effects): StatLine[] {
  return STAT_KEYS.map((key) => ({
    key,
    value: stats[key],
    delta: effects[key] ?? null,
  }));
}
