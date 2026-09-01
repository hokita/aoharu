import { describe, expect, it } from 'vitest';
import {
  BOARD,
  drawEvent,
  EVENTS,
  GOAL_INDEX,
  LIFE_GLYPHS,
  TIERS,
  type Tier,
} from '../core/life/board';
import { applyEffects, START_STATS, STAT_KEYS, STAT_LABELS, score } from '../core/life/stats';
import { spinControl } from '../ui/lifeDice';

const tiers = (): Tier[] => BOARD.flatMap((square) => (square.tier ? [square.tier] : []));

describe('BOARD', () => {
  it('runs from スタート to ゴール', () => {
    expect(BOARD[0].label).toBe('スタート');
    expect(BOARD[GOAL_INDEX].label).toBe('ゴール');
  });

  it('is 24 squares', () => {
    expect(BOARD).toHaveLength(24);
    expect(GOAL_INDEX).toBe(23);
  });

  // The two endpoints are where a run begins and ends; drawing an event on
  // either would fire a popup nobody asked for, before the first spin or
  // over the result panel.
  it('leaves the endpoints eventless and gives every other square a tier', () => {
    expect(BOARD[0].tier).toBeNull();
    expect(BOARD[GOAL_INDEX].tier).toBeNull();
    expect(tiers()).toHaveLength(22);
  });

  it('labels only the endpoints — the rest are read from their tier icon', () => {
    const labelled = BOARD.filter((square) => square.label.length > 0);

    expect(labelled).toHaveLength(2);
  });

  it('uses all four tiers', () => {
    expect([...new Set(tiers())].sort()).toEqual([...TIERS].sort());
  });

  // Not a taste check: a board weighted toward its bad tiers can never pay for
  // itself over enough landings, no matter how the roulette falls.
  it('lands on a good square more often than a bad one', () => {
    const good = tiers().filter((tier) => tier === 'great' || tier === 'good').length;

    expect(good).toBeGreaterThan(tiers().length - good);
  });
});

describe('EVENTS', () => {
  const pools = TIERS.map((tier) => [tier, EVENTS[tier]] as const);

  it.each(pools)('gives %s several events to draw from', (_tier, pool) => {
    expect(pool.length).toBeGreaterThanOrEqual(4);
  });

  it.each(pools)('labels every %s event and has it change something', (_tier, pool) => {
    for (const event of pool) {
      expect(event.label.length).toBeGreaterThan(0);
      expect(Object.keys(event.effects).length).toBeGreaterThan(0);
    }
  });

  // What the tier icon promises. A star that can cost you the run, or a skull that
  // can win it, makes the board's only signal a lie.
  it.each([['great'], ['good']] as const)('only helps on a %s square', (tier) => {
    for (const event of EVENTS[tier]) {
      expect(score(applyEffects(START_STATS, event.effects))).toBeGreaterThan(score(START_STATS));
    }
  });

  it.each([['bad'], ['terrible']] as const)('only hurts on a %s square', (tier) => {
    for (const event of EVENTS[tier]) {
      expect(score(applyEffects(START_STATS, event.effects))).toBeLessThan(score(START_STATS));
    }
  });

  // No longer a rendering ceiling — the popup draws all six stats now, so a
  // fourth effect would be shown. It stays as a balance guard: an event that
  // moves more than half the stats at once is one the player cannot read the
  // shape of, whatever the panel can fit.
  it.each(pools)('keeps every %s event to three effects', (_tier, pool) => {
    for (const event of pool) {
      expect(Object.keys(event.effects).length).toBeLessThanOrEqual(3);
    }
  });

  it('swings harder at the extremes than in the middle', () => {
    const worst = (tier: Tier): number =>
      Math.min(...EVENTS[tier].map((e) => score(applyEffects(START_STATS, e.effects))));
    const best = (tier: Tier): number =>
      Math.max(...EVENTS[tier].map((e) => score(applyEffects(START_STATS, e.effects))));

    expect(best('great')).toBeGreaterThan(best('good'));
    expect(worst('terrible')).toBeLessThan(worst('bad'));
  });
});

describe('drawEvent', () => {
  it('picks the first event at the bottom of the range', () => {
    expect(drawEvent('good', 0)).toBe(EVENTS.good[0]);
  });

  it('picks the last event at the top of the range', () => {
    expect(drawEvent('good', 0.999999)).toBe(EVENTS.good[EVENTS.good.length - 1]);
  });

  // Math.random() never returns 1, but a draw off the network might.
  it('stays inside the pool for a draw of exactly 1', () => {
    expect(drawEvent('good', 1)).toBe(EVENTS.good[EVENTS.good.length - 1]);
  });

  it('reaches every event in the pool', () => {
    const pool = EVENTS.terrible;
    const drawn = new Set(pool.map((_, i) => drawEvent('terrible', (i + 0.5) / pool.length)));

    expect(drawn.size).toBe(pool.length);
  });
});

describe('LIFE_GLYPHS', () => {
  // Canvas text never reflows, so a character missing from the preload sample
  // renders in the fallback font for the whole session.
  it('covers every character of every event label', () => {
    const labels = TIERS.flatMap((tier) => EVENTS[tier].map((event) => event.label)).join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers the endpoint labels', () => {
    const labels = BOARD.map((square) => square.label).join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  // The HUD grid draws all six on every turn — the most visible text in the
  // game, and the easiest to forget when a stat is renamed.
  it('covers every stat label', () => {
    const labels = STAT_KEYS.map((key) => STAT_LABELS[key]).join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  // The spin button relabels at runtime as the roll goes through its
  // phases; a label minted in lifeDice but absent here would draw in the
  // fallback font for the whole session.
  it('covers every spin button label', () => {
    const labels = (['disabled', 'roll', 'throw'] as const)
      .map((mode) => spinControl(mode).label)
      .join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers the digits and signs the panels draw', () => {
    const missing = [...'0123456789+-'].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  // The lobby and the multiplayer board draw these; a character missing here
  // renders in the fallback font for the whole session.
  it('covers the lobby and multiplayer copy', () => {
    const copy =
      'プレイヤーをえらぶスタートリセット空あなた使用中' +
      'のばんかんせん中位せつぞくできませんP1P2P3P4' +
      'まえのゲームをリセットしてください' +
      'エラー';
    const missing = [...new Set(copy)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
});
