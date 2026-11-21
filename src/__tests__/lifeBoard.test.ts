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
import { CARDS } from '../core/life/cards';
import { applyEffects, START_STATS, STAT_KEYS, STAT_LABELS, score } from '../core/life/stats';
import { GAMES } from '../games';
import { spinControl } from '../ui/lifeDice';
import { STRESS_NOTE } from '../ui/lifeEvent';

const stageCases = STAGES.map((stage, index) => [stage.name, stage, index] as const);

const tiersOf = (stage: Stage): Tier[] =>
  stage.board.flatMap((square) => (square.tier ? [square.tier] : []));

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
    it('runs from スタート to ゴール over 30 squares', () => {
      expect(stage.board).toHaveLength(STAGE_LENGTH);
      expect(stage.board[0].label).toBe('スタート');
      expect(stage.board[GOAL_INDEX].label).toBe('ゴール');
    });

    it('leaves the endpoints, card, heart and payday squares eventless, tiers on the rest', () => {
      expect(stage.board[0].tier).toBeNull();
      expect(stage.board[GOAL_INDEX].tier).toBeNull();
      const paydays = stage.board.filter((square) => square.payday === true).length;
      expect(tiersOf(stage)).toHaveLength(STAGE_LENGTH - 8 - paydays);
    });

    it('labels only the endpoints', () => {
      expect(stage.board.filter((square) => square.label.length > 0)).toHaveLength(2);
    });

    it('uses all four tiers', () => {
      expect([...new Set(tiersOf(stage))].sort()).toEqual([...TIERS].sort());
    });

    it('lands on a good square more often than a bad one', () => {
      const tiers = tiersOf(stage);
      const good = tiers.filter((tier) => tier === 'great' || tier === 'good').length;

      expect(good).toBeGreaterThan(tiers.length - good);
    });
  });

  describe.each(stageCases)('%s card squares', (_name, stage) => {
    const cardSquares = stage.board.filter((square) => square.card === true);

    it('has exactly three, neither at an endpoint', () => {
      expect(cardSquares).toHaveLength(3);
      expect(stage.board[0].card).toBeUndefined();
      expect(stage.board[GOAL_INDEX].card).toBeUndefined();
    });

    it('leaves them unlabelled with no tier', () => {
      for (const square of cardSquares) {
        expect(square.label).toBe('');
        expect(square.tier).toBeNull();
      }
    });

    it('puts one in each third of the board', () => {
      const at = stage.board.flatMap((square, index) => (square.card === true ? [index] : []));
      const third = STAGE_LENGTH / 3;

      expect(at.filter((index) => index < third)).toHaveLength(1);
      expect(at.filter((index) => index >= third && index < third * 2)).toHaveLength(1);
      expect(at.filter((index) => index >= third * 2)).toHaveLength(1);
    });
  });

  describe.each(stageCases)('%s heart squares', (_name, stage) => {
    const heartSquares = stage.board.filter((square) => square.heart === true);

    it('has exactly three, neither at an endpoint', () => {
      expect(heartSquares).toHaveLength(3);
      expect(stage.board[0].heart).toBeUndefined();
      expect(stage.board[GOAL_INDEX].heart).toBeUndefined();
    });

    it('leaves them unlabelled with no tier, and never also a card square', () => {
      for (const square of heartSquares) {
        expect(square.label).toBe('');
        expect(square.tier).toBeNull();
        expect(square.card).toBeUndefined();
      }
    });

    it('puts one in each third of the board', () => {
      const at = stage.board.flatMap((square, index) => (square.heart === true ? [index] : []));
      const third = STAGE_LENGTH / 3;

      expect(at.filter((index) => index < third)).toHaveLength(1);
      expect(at.filter((index) => index >= third && index < third * 2)).toHaveLength(1);
      expect(at.filter((index) => index >= third * 2)).toHaveLength(1);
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

  describe('interaction events', () => {
    const school = STAGES.slice(0, 4);
    const interactions = (stage: Stage) =>
      TIERS.flatMap((tier) =>
        stage.events[tier].flatMap((event) => (event.others ? [{ tier, event }] : [])),
      );

    it.each(school.map((stage) => [stage.name, stage] as const))(
      '%s deals at least one',
      (_name, stage) => {
        expect(interactions(stage).length).toBeGreaterThan(0);
      },
    );

    it('moves the crowd against the lander, in the direction the tier promises', () => {
      for (const stage of school) {
        for (const { tier, event } of interactions(stage)) {
          if (!event.others) continue;
          const delta = score(applyEffects(START_STATS, event.others)) - score(START_STATS);
          if (tier === 'great' || tier === 'good') expect(delta).toBeLessThan(0);
          else expect(delta).toBeGreaterThan(0);
        }
      }
    });

    it('keeps every others block to two stats', () => {
      for (const stage of STAGES) {
        for (const { event } of interactions(stage)) {
          expect(Object.keys(event.others ?? {}).length).toBeLessThanOrEqual(2);
        }
      }
    });
  });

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

  it('covers every card label', () => {
    const labels = CARDS.map((card) => card.label).join('');
    const missing = [...new Set(labels)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers the payday splash', () => {
    const missing = [...new Set('にきゅうりょう')].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers the カード panel, its pickers and both card splashes', () => {
    const copy =
      'カードつかうかうまいえらんでだれに？どの目？もどるとじる' +
      'がをつかった→おまもりはつどうカードをひいたてもちがいっぱい';
    const missing = [...new Set(copy)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it('covers the header wordmark', () => {
    const missing = [...new Set('青春')].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });

  it("covers the menu card's tagline", () => {
    const tagline = GAMES.find((game) => game.gameKey === 'life')?.tagline ?? '';
    const missing = [...new Set(tagline)].filter((char) => !LIFE_GLYPHS.includes(char));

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
