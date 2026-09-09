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

/** What an event is worth, counting the children it delivers. */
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

  // The same balance guard board.ts's pools live under.
  it('keeps every event to three effects', () => {
    for (const event of allEvents) {
      expect(Object.keys(event.effects).length).toBeLessThanOrEqual(3);
    }
  });

  // The tier icon's promise must hold on the merged pool too: a romance event
  // dealt off a great square has to be good news, children counted.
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

  // Was "moves the heart or delivers a baby — never neither". That is what
  // made a school 恋人's ハートマス a guaranteed 失恋: paired with "no
  // weddings in school" it left `dating` exactly one legal destination —
  // 'none' — so every event a dating student could be dealt was a breakup.
  // A date that goes well is a real romance and belongs here; what does not
  // is an event the unattached are dealt that leaves them unattached and
  // childless, which is a flat stage event wearing romance's clothes and
  // belongs in board.ts's pools instead.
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

  // The arc the feature promises: meet someone, marry them, raise a family —
  // and a breakup that can knock the first step back.
  it('offers the whole arc somewhere on the board', () => {
    const has = (test: (event: RomanceEvent) => boolean): boolean => allEvents.some(test);

    expect(has((e) => e.requires === 'none' && e.sets === 'dating')).toBe(true);
    expect(has((e) => e.requires === 'dating' && e.sets === 'married')).toBe(true);
    expect(has((e) => e.requires === 'married' && e.babies > 0)).toBe(true);
    expect(has((e) => e.requires === 'dating' && e.sets === 'none')).toBe(true);
  });

  // 人生ゲーム's marriage is a milestone, not a phase: nothing undoes it.
  it('never breaks a marriage', () => {
    for (const event of allEvents) {
      if (event.requires === 'married') expect(event.sets).toBe('married');
    }
  });

  // Marriage and babies are 社会人's to deal: school romances stay romances.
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

// A romance the tracker owns must not also float free in board.ts's pools:
// the flat copy would marry nobody and break up no one, making the badge lie.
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

  // A document from before romance existed has no key at all.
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

  // The count comes off a network document; an absurd one must not build an
  // absurd string for every client to draw.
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

  // The join key is the bare label, because that is all a TurnLog carries —
  // and labels are already non-unique in this codebase (さいふを落とす and
  // バイト代が入る each appear twice in board.ts alone). The flat event pools
  // are covered above, by the test that keeps a tracked romance from doubling
  // as one; these are the two namespaces that test does not reach, and a tile
  // or a job named 赤ちゃんが生まれる would play the birth fanfare.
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

  // Read off the pools rather than a list of its own, so a wedding written
  // into a later chapter is recognised without touching this function.
  it('reads the pools, not a list of its own', () => {
    for (const event of allEvents) {
      if (event.babies > 0) expect(romanceMoment(event.label)).toBe('baby');
      else if (event.sets === 'married') expect(romanceMoment(event.label)).toBe('wedding');
      else expect(romanceMoment(event.label)).toBe(null);
    }
  });
});

describe('ROMANCE_GLYPHS', () => {
  // Canvas text never reflows, so a character missing from the preload sample
  // renders in the fallback font for the whole session.
  it('covers every character of every romance label', () => {
    const labels = allEvents.map((event) => event.label).join('');
    const missing = [...new Set(labels)].filter((char) => !ROMANCE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
});

// ハートマス draw from every tier at once: the whole of what the player's
// standing qualifies for, tagged with the tier each event came from so the
// popup can still colour a heartbreak as the disaster it is.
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

  // The gamble, and the whole point of the square: a dating player stands to
  // be proposed to or dumped by the same landing.
  it('deals a dating 社会人 both the wedding and the breakup', () => {
    const last = ROMANCE_STAGES.length - 1;
    const dating = heartPool(last, 'dating');

    expect(dating.some(({ event }) => event.sets === 'married')).toBe(true);
    expect(dating.some(({ event }) => event.sets === 'none')).toBe(true);
  });

  // A single player has nothing to lose — every 失恋 requires 'dating' — so
  // the square is pure upside for them, on every stage.
  it('never deals a single player heartbreak', () => {
    for (let stage = 0; stage < ROMANCE_STAGES.length; stage++) {
      const single = heartPool(stage, 'none');

      expect(single.length).toBeGreaterThan(0);
      for (const { event } of single) expect(event.sets).toBe('dating');
    }
  });

  // The bug this guards: ROMANCE_STAGES[0..3] each held exactly one great
  // (requires 'none') and one terrible (requires 'dating'), so `heartPool`
  // filtered by standing left a single entry and the draw could not matter.
  // A 恋人 walking onto the pink square in 高校1年/2年/3年/大学 was dumped —
  // every time, on four of the five stages, two squares per board.
  it('is a gamble, not a verdict, for a dating player on every stage', () => {
    for (let stage = 0; stage < ROMANCE_STAGES.length; stage++) {
      const dating = heartPool(stage, 'dating');

      expect(dating.length).toBeGreaterThan(1);
      expect(dating.some(({ event }) => worth(event) > 0)).toBe(true);
      expect(dating.some(({ event }) => worth(event) < 0)).toBe(true);
    }
  });

  // The draw has to be able to reach both halves. `heartPool` walks TIERS in
  // board order, and the reducer indexes it with floor(draw * length), so a
  // pool whose entries the draw range cannot separate is the same bug wearing
  // a longer pool.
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
