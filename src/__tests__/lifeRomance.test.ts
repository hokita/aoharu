import { describe, expect, it } from 'vitest';

import { STAGES, TIERS } from '../core/life/board';
import { JOBS } from '../core/life/jobs';
import {
  CHILD_BONUS,
  childrenOf,
  familyBadge,
  heartPool,
  partnerOf,
  ROMANCE_GLYPHS,
  ROMANCE_STAGES,
  type RomanceEvent,
  romanceMoment,
  romancePool,
} from '../core/life/romance';
import { applyEffects, START_STATS, score } from '../core/life/stats';

const allEvents: RomanceEvent[] = ROMANCE_STAGES.flatMap((stage) =>
  TIERS.flatMap((tier) => stage[tier]),
);

const worth = (event: RomanceEvent): number =>
  score(applyEffects(START_STATS, event.effects)) - score(START_STATS) + event.babies * CHILD_BONUS;

describe('ROMANCE_STAGES', () => {
  it('walks in step with STAGES — one entry per stage', () => {
    expect(ROMANCE_STAGES).toHaveLength(STAGES.length);
  });

  it('labels every event and has it change something', () => {
    for (const event of allEvents) {
      expect(event.label.length).toBeGreaterThan(0);
      expect(Object.keys(event.effects).length).toBeGreaterThan(0);
    }
  });

  it('keeps every event to three effects', () => {
    for (const event of allEvents) {
      expect(Object.keys(event.effects).length).toBeLessThanOrEqual(3);
    }
  });

  it('only helps on a great or good square, only hurts on a bad or terrible one', () => {
    for (const stage of ROMANCE_STAGES) {
      for (const event of [...stage.great, ...stage.good]) {
        expect(worth(event)).toBeGreaterThan(0);
      }
      for (const event of [...stage.bad, ...stage.terrible]) {
        expect(worth(event)).toBeLessThan(0);
      }
    }
  });

  it('moves the heart, delivers a baby, or at least needs one', () => {
    for (const event of allEvents) {
      const moves = event.sets !== event.requires || event.babies > 0;
      expect(moves || event.requires !== 'none').toBe(true);
    }
  });

  it('deals babies only to the married, and whole ones', () => {
    for (const event of allEvents) {
      expect(Number.isInteger(event.babies)).toBe(true);
      expect(event.babies).toBeGreaterThanOrEqual(0);
      if (event.babies > 0) expect(event.requires).toBe('married');
    }
  });

  it('offers the whole arc somewhere on the board', () => {
    const has = (test: (event: RomanceEvent) => boolean): boolean => allEvents.some(test);

    expect(has((e) => e.requires === 'none' && e.sets === 'dating')).toBe(true);
    expect(has((e) => e.requires === 'dating' && e.sets === 'married')).toBe(true);
    expect(has((e) => e.requires === 'married' && e.babies > 0)).toBe(true);
    expect(has((e) => e.requires === 'dating' && e.sets === 'none')).toBe(true);
  });

  it('never breaks a marriage', () => {
    for (const event of allEvents) {
      if (event.requires === 'married') expect(event.sets).toBe('married');
    }
  });

  it('keeps weddings and births out of school', () => {
    ROMANCE_STAGES.slice(0, -1).forEach((stage) => {
      for (const tier of TIERS) {
        for (const event of stage[tier]) {
          expect(event.sets).not.toBe('married');
          expect(event.babies).toBe(0);
        }
      }
    });
  });
});

it('owns its stories — no romance label doubles as a flat stage event', () => {
  const flat = STAGES.flatMap((stage) =>
    TIERS.flatMap((tier) => stage.events[tier].map((event) => event.label)),
  );
  const tracked = new Set(allEvents.map((event) => event.label));

  expect(flat.filter((label) => tracked.has(label))).toEqual([]);
});

describe('romancePool', () => {
  it('offers only what the player qualifies for', () => {
    for (let stage = 0; stage < ROMANCE_STAGES.length; stage++) {
      for (const tier of TIERS) {
        for (const partner of ['none', 'dating', 'married'] as const) {
          for (const event of romancePool(stage, tier, partner)) {
            expect(event.requires).toBe(partner);
          }
        }
      }
    }
  });

  it('lets a single player find love on 高校1年 but not marry', () => {
    const pools = TIERS.flatMap((tier) => romancePool(0, tier, 'none'));

    expect(pools.some((event) => event.sets === 'dating')).toBe(true);
    expect(pools.some((event) => event.sets === 'married')).toBe(false);
  });

  it('lets a dating 社会人 marry and a married one have a baby', () => {
    const last = ROMANCE_STAGES.length - 1;
    const dating = TIERS.flatMap((tier) => romancePool(last, tier, 'dating'));
    const married = TIERS.flatMap((tier) => romancePool(last, tier, 'married'));

    expect(dating.some((event) => event.sets === 'married')).toBe(true);
    expect(married.some((event) => event.babies > 0)).toBe(true);
  });
});

describe('partnerOf', () => {
  it('reads a written value through', () => {
    expect(partnerOf({ partner: 'dating' })).toBe('dating');
    expect(partnerOf({ partner: 'married' })).toBe('married');
  });

  it('reads an absent or garbage value as single', () => {
    expect(partnerOf({})).toBe('none');
    expect(partnerOf({ partner: 'sweetheart' })).toBe('none');
    expect(partnerOf({ partner: 7 })).toBe('none');
  });
});

describe('childrenOf', () => {
  it('reads a written count through', () => {
    expect(childrenOf({ children: 2 })).toBe(2);
  });

  it('reads absent or garbage as childless', () => {
    expect(childrenOf({})).toBe(0);
    expect(childrenOf({ children: -1 })).toBe(0);
    expect(childrenOf({ children: 1.5 })).toBe(0);
    expect(childrenOf({ children: 'twins' })).toBe(0);
  });
});

describe('familyBadge', () => {
  it('shows nothing for a single, childless life', () => {
    expect(familyBadge('none', 0)).toBe('');
  });

  it('shows the heart while dating and the ring once married', () => {
    expect(familyBadge('dating', 0)).toBe('💕');
    expect(familyBadge('married', 0)).toBe('💍');
  });

  it('adds one baby per child', () => {
    expect(familyBadge('married', 2)).toBe('💍👶👶');
  });

  it('caps the line a runaway count could draw', () => {
    expect(familyBadge('married', 9999).length).toBeLessThan(30);
  });
});

describe('romanceMoment', () => {
  it('names the wedding and the birth', () => {
    expect(romanceMoment('プロポーズ成功、結婚！')).toBe('wedding');
    expect(romanceMoment('赤ちゃんが生まれる')).toBe('baby');
  });

  it('leaves every other event to its tier', () => {
    expect(romanceMoment('初めての恋人')).toBe(null);
    expect(romanceMoment('大失恋')).toBe(null);
    expect(romanceMoment('')).toBe(null);
    expect(romanceMoment('会社でボーナス')).toBe(null);
  });

  it('claims no label the tiles or the jobs also use', () => {
    const milestones = new Set(
      allEvents
        .filter((event) => event.babies > 0 || event.sets === 'married')
        .map((event) => event.label),
    );
    const elsewhere = [
      ...STAGES.flatMap((stage) => stage.board.map((square) => square.label)),
      ...JOBS.map((job) => job.label),
    ];

    expect(elsewhere.filter((label) => milestones.has(label))).toEqual([]);
  });

  it('reads the pools, not a list of its own', () => {
    for (const event of allEvents) {
      if (event.babies > 0) expect(romanceMoment(event.label)).toBe('baby');
      else if (event.sets === 'married') expect(romanceMoment(event.label)).toBe('wedding');
      else expect(romanceMoment(event.label)).toBe(null);
    }
  });
});

describe('ROMANCE_GLYPHS', () => {
  it('covers every character of every romance label', () => {
    const labels = allEvents.map((event) => event.label).join('');
    const missing = [...new Set(labels)].filter((char) => !ROMANCE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
});

describe('heartPool', () => {
  it('offers only what the player qualifies for', () => {
    for (let stage = 0; stage < ROMANCE_STAGES.length; stage++) {
      for (const partner of ['none', 'dating', 'married'] as const) {
        for (const { event } of heartPool(stage, partner)) {
          expect(event.requires).toBe(partner);
        }
      }
    }
  });

  it('tags each event with the tier it came from', () => {
    for (let stage = 0; stage < ROMANCE_STAGES.length; stage++) {
      for (const partner of ['none', 'dating', 'married'] as const) {
        for (const { event, tier } of heartPool(stage, partner)) {
          expect(ROMANCE_STAGES[stage][tier]).toContain(event);
        }
      }
    }
  });

  it('deals a dating 社会人 both the wedding and the breakup', () => {
    const last = ROMANCE_STAGES.length - 1;
    const dating = heartPool(last, 'dating');

    expect(dating.some(({ event }) => event.sets === 'married')).toBe(true);
    expect(dating.some(({ event }) => event.sets === 'none')).toBe(true);
  });

  it('never deals a single player heartbreak', () => {
    for (let stage = 0; stage < ROMANCE_STAGES.length; stage++) {
      const single = heartPool(stage, 'none');

      expect(single.length).toBeGreaterThan(0);
      for (const { event } of single) expect(event.sets).toBe('dating');
    }
  });

  it('is a gamble, not a verdict, for a dating player on every stage', () => {
    for (let stage = 0; stage < ROMANCE_STAGES.length; stage++) {
      const dating = heartPool(stage, 'dating');

      expect(dating.length).toBeGreaterThan(1);
      expect(dating.some(({ event }) => worth(event) > 0)).toBe(true);
      expect(dating.some(({ event }) => worth(event) < 0)).toBe(true);
    }
  });

  it('lets the draw reach both the upside and the heartbreak', () => {
    const drawn = (pool: ReturnType<typeof heartPool>, draw: number): RomanceEvent =>
      pool[Math.min(pool.length - 1, Math.floor(draw * pool.length))].event;

    for (let stage = 0; stage < ROMANCE_STAGES.length; stage++) {
      const dating = heartPool(stage, 'dating');
      const reached = [0, 0.25, 0.5, 0.75, 0.999].map((draw) => worth(drawn(dating, draw)));

      expect(reached.some((value) => value > 0)).toBe(true);
      expect(reached.some((value) => value < 0)).toBe(true);
    }
  });

  it('answers a stage off the end with nothing', () => {
    expect(heartPool(ROMANCE_STAGES.length, 'none')).toEqual([]);
  });
});
