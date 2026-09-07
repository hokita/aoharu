import { describe, expect, it } from 'vitest';
import {
  downgradeTier,
  drawEvent,
  GOAL_INDEX,
  LIFE_GLYPHS,
  STAGE_LENGTH,
  STAGE_NAMES,
  STAGES,
  type Stage,
  TIERS,
  type Tier,
} from '../core/life/board';
import { applyEffects, START_STATS, STAT_KEYS, STAT_LABELS, score } from '../core/life/stats';
import { spinControl } from '../ui/lifeDice';
import { STRESS_NOTE } from '../ui/lifeEvent';

const stageCases = STAGES.map((stage, index) => [stage.name, stage, index] as const);

const tiersOf = (stage: Stage): Tier[] =>
  stage.board.flatMap((square) => (square.tier ? [square.tier] : []));

/** The best/worst score swing a tier's pool can deal, from the starting stats. */
const swing = (stage: Stage, tier: Tier, pick: (values: number[]) => number): number =>
  pick(
    stage.events[tier].map(
      (event) => score(applyEffects(START_STATS, event.effects)) - score(START_STATS),
    ),
  );
const best = (stage: Stage, tier: Tier): number => swing(stage, tier, (v) => Math.max(...v));
const worst = (stage: Stage, tier: Tier): number => swing(stage, tier, (v) => Math.min(...v));

describe('STAGES', () => {
  it('is the stages of a life, in order', () => {
    expect(STAGES.map((stage) => stage.name)).toEqual([...STAGE_NAMES]);
    expect(STAGE_NAMES).toEqual(['高校1年', '高校2年', '高校3年', '大学', '社会人']);
  });

  describe.each(stageCases)('%s board', (_name, stage) => {
    it('runs from スタート to ゴール over 24 squares', () => {
      expect(stage.board).toHaveLength(STAGE_LENGTH);
      expect(stage.board[0].label).toBe('スタート');
      expect(stage.board[GOAL_INDEX].label).toBe('ゴール');
    });

    // The two endpoints are where a stage begins and ends; drawing an event
    // on either would fire a popup nobody asked for, before the first spin
    // or over the stage advance.
    it('leaves the endpoints eventless and gives every other square a tier', () => {
      expect(stage.board[0].tier).toBeNull();
      expect(stage.board[GOAL_INDEX].tier).toBeNull();
      expect(tiersOf(stage)).toHaveLength(STAGE_LENGTH - 2);
    });

    it('labels only the endpoints — the rest are read from their tier icon', () => {
      expect(stage.board.filter((square) => square.label.length > 0)).toHaveLength(2);
    });

    it('uses all four tiers', () => {
      expect([...new Set(tiersOf(stage))].sort()).toEqual([...TIERS].sort());
    });

    // Not a taste check: a board weighted toward its bad tiers can never pay
    // for itself over enough landings, no matter how the roulette falls.
    it('lands on a good square more often than a bad one', () => {
      const tiers = tiersOf(stage);
      const good = tiers.filter((tier) => tier === 'great' || tier === 'good').length;

      expect(good).toBeGreaterThan(tiers.length - good);
    });
  });

  describe.each(stageCases)('%s events', (_name, stage) => {
    it.each(TIERS.map((tier) => [tier]))('gives %s several events to draw from', (tier) => {
      expect(stage.events[tier].length).toBeGreaterThanOrEqual(4);
    });

    it.each(TIERS.map((tier) => [tier]))(
      'labels every %s event and has it change something',
      (tier) => {
        for (const event of stage.events[tier]) {
          expect(event.label.length).toBeGreaterThan(0);
          expect(Object.keys(event.effects).length).toBeGreaterThan(0);
        }
      },
    );

    // What the tier icon promises. A star that can cost you the run, or a
    // skull that can win it, makes the board's only signal a lie.
    it.each([['great'], ['good']] as const)('only helps on a %s square', (tier) => {
      for (const event of stage.events[tier]) {
        expect(score(applyEffects(START_STATS, event.effects))).toBeGreaterThan(score(START_STATS));
      }
    });

    it.each([['bad'], ['terrible']] as const)('only hurts on a %s square', (tier) => {
      for (const event of stage.events[tier]) {
        expect(score(applyEffects(START_STATS, event.effects))).toBeLessThan(score(START_STATS));
      }
    });

    // A balance guard: an event that moves more than half the stats at once
    // is one the player cannot read the shape of.
    it.each(TIERS.map((tier) => [tier]))('keeps every %s event to three effects', (tier) => {
      for (const event of stage.events[tier]) {
        expect(Object.keys(event.effects).length).toBeLessThanOrEqual(3);
      }
    });

    it('swings harder at the extremes than in the middle', () => {
      expect(best(stage, 'great')).toBeGreaterThan(best(stage, 'good'));
      expect(worst(stage, 'terrible')).toBeLessThan(worst(stage, 'bad'));
    });
  });

  // The stakes of a life go up as it goes on: 社会人's board must be able to
  // out-pay and out-punish 高校1年's, or the late game stops mattering.
  it('escalates the stakes stage by stage', () => {
    for (let n = 0; n + 1 < STAGES.length; n++) {
      expect(best(STAGES[n + 1], 'great')).toBeGreaterThan(best(STAGES[n], 'great'));
      expect(worst(STAGES[n + 1], 'terrible')).toBeLessThan(worst(STAGES[n], 'terrible'));
    }
  });
});

describe('drawEvent', () => {
  it('picks the first event at the bottom of the range', () => {
    expect(drawEvent(0, 'good', 0)).toBe(STAGES[0].events.good[0]);
  });

  it('picks the last event at the top of the range', () => {
    const pool = STAGES[0].events.good;
    expect(drawEvent(0, 'good', 0.999999)).toBe(pool[pool.length - 1]);
  });

  // Math.random() never returns 1, but a draw off the network might.
  it('stays inside the pool for a draw of exactly 1', () => {
    const pool = STAGES[0].events.good;
    expect(drawEvent(0, 'good', 1)).toBe(pool[pool.length - 1]);
  });

  it('draws from the stage it is given, not always the first', () => {
    expect(drawEvent(3, 'great', 0)).toBe(STAGES[3].events.great[0]);
  });

  it('reaches every event in the pool', () => {
    const pool = STAGES[1].events.terrible;
    const drawn = new Set(pool.map((_, i) => drawEvent(1, 'terrible', (i + 0.5) / pool.length)));

    expect(drawn.size).toBe(pool.length);
  });
});

describe('LIFE_GLYPHS', () => {
  // Canvas text never reflows, so a character missing from the preload sample
  // renders in the fallback font for the whole session.
  it("covers every character of every stage's event labels", () => {
    const labels = STAGES.flatMap((stage) =>
      TIERS.flatMap((tier) => stage.events[tier].map((event) => event.label)),
    ).join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers the endpoint labels and the stage names', () => {
    const labels =
      STAGES.map((stage) => stage.board.map((square) => square.label).join('')).join('') +
      STAGE_NAMES.join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers every stat label', () => {
    const labels = STAT_KEYS.map((key) => STAT_LABELS[key]).join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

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

  it("covers the event popup's stress note", () => {
    const missing = [...new Set(STRESS_NOTE)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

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

describe('downgradeTier', () => {
  it('drops each tier one step, and terrible has nowhere lower to go', () => {
    expect(downgradeTier('great')).toBe('good');
    expect(downgradeTier('good')).toBe('bad');
    expect(downgradeTier('bad')).toBe('terrible');
    expect(downgradeTier('terrible')).toBe('terrible');
  });
});
