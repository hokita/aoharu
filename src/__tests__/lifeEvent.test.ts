import { describe, expect, it } from 'vitest';
import type { LifeEvent, Square } from '../core/life/board';
import type { TurnLog } from '../core/life/state';
import {
  boardButtons,
  dealtTier,
  eventPanel,
  luckDowngraded,
  othersLine,
  RETRY_LABEL,
  turnKind,
} from '../ui/lifeEvent';

describe('othersLine', () => {
  it('is null for no event, and for an event that touches nobody else', () => {
    expect(othersLine(null)).toBeNull();
    expect(othersLine({ label: 'x', effects: { money: 10 } })).toBeNull();
  });

  it('names what the crowd gains or loses, signed like the stat cells', () => {
    expect(othersLine({ label: 'x', effects: { money: 60 }, others: { money: -20 } })).toBe(
      'みんな お金 -20',
    );
    expect(othersLine({ label: 'x', effects: { money: -60 }, others: { money: 15 } })).toBe(
      'みんな お金 +15',
    );
  });

  it('lists several stats in STAT_KEYS order', () => {
    const event: LifeEvent = {
      label: 'x',
      effects: { money: -60 },
      others: { stress: -5, money: 15 },
    };

    expect(othersLine(event)).toBe('みんな お金 +15  ストレス -5');
  });

  // Read straight off a network snapshot via `last.event`, so it must answer
  // over garbage rather than throw — same contract as revealStep/turnKind.
  it('is total: skips junk values and answers null over garbage shapes', () => {
    for (const garbage of [undefined, 'nope', 3, [], { others: 'nope' }, { others: [] }]) {
      expect(othersLine(garbage as unknown as LifeEvent)).toBeNull();
    }
    expect(
      othersLine({ label: 'x', effects: {}, others: { money: 'no' } } as unknown as LifeEvent),
    ).toBeNull();
    expect(
      othersLine({
        label: 'x',
        effects: {},
        others: { money: Number.NaN, stress: 5 },
      } as LifeEvent),
    ).toBe('みんな ストレス +5');
  });
});

describe('eventPanel', () => {
  it('shows the card alone first, offering to go on', () => {
    expect(eventPanel(0, true)).toEqual({
      showStats: false,
      button: { label: 'つぎへ', spinner: false },
    });
  });

  it('adds the stat changes on the second step, offering to close', () => {
    expect(eventPanel(1, true)).toEqual({
      showStats: true,
      button: { label: 'とじる', spinner: false },
    });
  });

  // Everyone else is a spectator of this popup: no button, and nothing in
  // its place — the header already names whose event it is.
  it('gives a player who did not throw no button at all', () => {
    expect(eventPanel(0, false)).toEqual({ showStats: false, button: null });
    expect(eventPanel(1, false)).toEqual({ showStats: true, button: null });
  });

  // Step 2 is the closed state; the scene hides the panel rather than
  // drawing it, but the shape stays total.
  it('offers nothing once the popup is closed', () => {
    expect(eventPanel(2, true).button).toBeNull();
    expect(eventPanel(2, false).button).toBeNull();
  });

  // The popup cannot move until the room does, so the tap needs to show for
  // itself that it is working — otherwise a slow write looks exactly like a
  // swallowed one.
  it('turns the ring in the button while the write is in flight', () => {
    expect(eventPanel(0, true, 'waiting')).toEqual({
      showStats: false,
      button: { label: null, spinner: true },
    });
    // The stats stay where the step put them: waiting is about the button.
    expect(eventPanel(1, true, 'waiting')).toEqual({
      showStats: true,
      button: { label: null, spinner: true },
    });
  });

  // A tap that never reached the room leaves the popup exactly where it was,
  // so an unchanged label would read as the same dead button that swallowed
  // the first tap.
  it('asks for the tap again when the last one never landed', () => {
    expect(eventPanel(0, true, 'retry')).toEqual({
      showStats: false,
      button: { label: RETRY_LABEL, spinner: false },
    });
    expect(eventPanel(1, true, 'retry')).toEqual({
      showStats: true,
      button: { label: RETRY_LABEL, spinner: false },
    });
  });

  // Nothing about a write in flight, or one that failed, gives a spectator a
  // button — or reopens a popup the room has already closed.
  it('offers nothing where there was no button', () => {
    expect(eventPanel(0, false, 'retry').button).toBeNull();
    expect(eventPanel(0, false, 'waiting').button).toBeNull();
    expect(eventPanel(2, true, 'retry').button).toBeNull();
    expect(eventPanel(2, true, 'waiting').button).toBeNull();
  });
});

describe('boardButtons', () => {
  it('leaves both live on an open board', () => {
    expect(
      boardButtons({ event: false, result: false, status: false, job: false, exam: false }),
    ).toEqual({
      reset: true,
      status: true,
    });
  });

  // The event popup is the exception: only its thrower can close it, so
  // リセット has to stay reachable or a vanished thrower strands the table.
  it('keeps リセット live under the event popup', () => {
    expect(
      boardButtons({ event: true, result: false, status: false, job: false, exam: false }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });

  it('disables both under the result panel', () => {
    expect(
      boardButtons({ event: false, result: true, status: false, job: false, exam: false }),
    ).toEqual({
      reset: false,
      status: false,
    });
  });

  it('disables both under the status panel', () => {
    expect(
      boardButtons({ event: false, result: false, status: true, job: false, exam: false }),
    ).toEqual({
      reset: false,
      status: false,
    });
  });

  // Same stranding argument as the event popup: only the choosing player can
  // act, and if they close the tab the other three need a way out.
  it('keeps リセット live under the job modal', () => {
    expect(
      boardButtons({ event: false, result: false, status: false, job: true, exam: false }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });

  // Same stranding argument again: only the examinee can act, and if they
  // close the tab the other three need a way out. Distinct from the job
  // modal's own case only in which flag drives it — the rule is identical.
  it('keeps リセット live under the exam modal, and drops ステータス', () => {
    expect(
      boardButtons({ event: false, result: false, status: false, job: false, exam: true }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });
});

describe('turnKind', () => {
  /** A log with the movement fields every kind shares. */
  const base: TurnLog = {
    player: 0,
    roll: 0,
    from: 0,
    to: 0,
    event: null,
    advancedFrom: null,
    step: 2,
  };

  // The reason this exists. A solo player who fails 大学受験 mints an exam
  // log, then a choose log — same player, same square, roll 0 on both — and
  // the scene's isSameTurn compares only stage, player, from, to and roll.
  // Without a kind, the choice reads as a redelivery of the exam and its
  // splash never plays.
  it('separates the exam from the choice it opens', () => {
    const exam: TurnLog = { ...base, exam: { roll: 3, required: 4, passed: false } };
    const choose: TurnLog = { ...base, job: 'freeter' };

    expect(turnKind(exam)).not.toBe(turnKind(choose));
  });

  it('is the same for two snapshots of one turn', () => {
    const log: TurnLog = { ...base, roll: 4, to: 4, step: 0 };

    expect(turnKind(log)).toBe(turnKind({ ...log, step: 1 }));
    expect(turnKind({ ...base, job: 'model' })).toBe(turnKind({ ...base, job: 'model' }));
  });

  // Two different careers are two different beats, each with its own splash.
  it('separates one job from another', () => {
    expect(turnKind({ ...base, job: 'model' })).not.toBe(turnKind({ ...base, job: 'artist' }));
  });

  it('reads an ordinary spin as neither', () => {
    expect(turnKind({ ...base, roll: 4, to: 4 })).toBe(turnKind({ ...base, roll: 2, to: 2 }));
  });

  // It is handed whatever the network held, exactly as revealStep is.
  it('answers for garbage rather than throwing', () => {
    for (const log of [null, undefined, 42, 'exam', {}, { job: 7 }, { exam: 'yes' }]) {
      expect(() => turnKind(log as unknown as TurnLog)).not.toThrow();
    }
    expect(turnKind({} as TurnLog)).toBe(turnKind({ ...base }));
  });
});

describe('dealtTier / luckDowngraded', () => {
  const log = (tier?: 'great' | 'good' | 'bad' | 'terrible'): TurnLog => ({
    player: 0,
    roll: 2,
    from: 0,
    to: 2,
    event: { label: 'x', effects: {} },
    ...(tier ? { tier } : {}),
    advancedFrom: null,
    step: 0,
  });
  const square = (tier: Square['tier']): Square => ({ label: '', tier });

  it('colors the popup by the tier that was dealt, not the one promised', () => {
    expect(dealtTier(log('bad'), square('good'))).toBe('bad');
  });

  // A log written before tiers were stored has no tier key at all; the
  // square is the only witness left, and before the downgrade existed it
  // was always right.
  it('falls back to the square on a legacy log', () => {
    expect(dealtTier(log(), square('good'))).toBe('good');
    expect(dealtTier(log(), square(null))).toBeNull();
  });

  it('knows when stress took the luck, and when nothing moved', () => {
    expect(luckDowngraded(log('bad'), square('good'))).toBe(true);
    expect(luckDowngraded(log('good'), square('good'))).toBe(false);
    expect(luckDowngraded(log(), square('good'))).toBe(false);
  });
});
