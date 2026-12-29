import type { LifeEvent } from '@aoharu/life-core';
import { parseEvent } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { boardButtons, eventButton, othersLine, partnerLine, RETRY_LABEL } from '../ui/lifeEvent';

describe('partnerLine', () => {
  const romance = { label: '初めての恋人', effects: { beauty: 40 } };

  it('reads the romance event with the logged partner name', () => {
    expect(partnerLine({ event: romance, partnerName: 'みずき' })).toBe('みずき と つきあうことに');
  });

  it('is null when the log names no partner', () => {
    expect(partnerLine({ event: romance })).toBeNull();
  });

  it('is null for an event that is not romance', () => {
    expect(
      partnerLine({
        event: { label: 'おこづかい', effects: { money: 30 } },
        partnerName: 'みずき',
      }),
    ).toBeNull();
  });

  it('is null for a turn with no event', () => {
    expect(partnerLine({ event: null, partnerName: 'みずき' })).toBeNull();
  });
});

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

  it('only ever sees events the parser let through: junk shapes and values stop there', () => {
    const junk = [
      undefined,
      'nope',
      3,
      [],
      { label: 'x', effects: {}, others: 'nope' },
      { label: 'x', effects: {}, others: [] },
      { label: 'x', effects: {}, others: { money: 'no' } },
      { label: 'x', effects: {}, others: { money: Number.NaN, stress: 5 } },
    ];

    expect(parseEvent({ label: 'x', effects: {}, others: { stress: 5 } })).not.toBeNull();
    expect(junk.map(parseEvent)).toEqual(junk.map(() => null));
  });
});

describe('eventButton', () => {
  it('offers the thrower one tap to close the event', () => {
    expect(eventButton(0, true)).toEqual({ label: 'とじる', spinner: false });
  });

  it('gives a player who did not throw no button at all', () => {
    expect(eventButton(0, false)).toBeNull();
  });

  it('offers nothing once the popup is closed', () => {
    expect(eventButton(2, true)).toBeNull();
    expect(eventButton(2, false)).toBeNull();
  });

  it('turns the ring in the button while the write is in flight', () => {
    expect(eventButton(0, true, 'waiting')).toEqual({ label: null, spinner: true });
  });

  it('asks for the tap again when the last one never landed', () => {
    expect(eventButton(0, true, 'retry')).toEqual({ label: RETRY_LABEL, spinner: false });
  });

  it('offers nothing where there was no button', () => {
    expect(eventButton(0, false, 'retry')).toBeNull();
    expect(eventButton(0, false, 'waiting')).toBeNull();
    expect(eventButton(2, true, 'retry')).toBeNull();
    expect(eventButton(2, true, 'waiting')).toBeNull();
  });
});

describe('boardButtons', () => {
  it('leaves both live on an open board', () => {
    expect(
      boardButtons({
        event: false,
        result: false,
        status: false,
        job: false,
        exam: false,
        hand: false,
      }),
    ).toEqual({
      reset: true,
      status: true,
    });
  });

  it('keeps リセット live under the event popup', () => {
    expect(
      boardButtons({
        event: true,
        result: false,
        status: false,
        job: false,
        exam: false,
        hand: false,
      }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });

  it('disables both under the result panel', () => {
    expect(
      boardButtons({
        event: false,
        result: true,
        status: false,
        job: false,
        exam: false,
        hand: false,
      }),
    ).toEqual({
      reset: false,
      status: false,
    });
  });

  it('disables both under the status panel', () => {
    expect(
      boardButtons({
        event: false,
        result: false,
        status: true,
        job: false,
        exam: false,
        hand: false,
      }),
    ).toEqual({
      reset: false,
      status: false,
    });
  });

  it('disables both under the hand panel, like the status panel', () => {
    expect(
      boardButtons({
        event: false,
        result: false,
        status: false,
        job: false,
        exam: false,
        hand: true,
      }),
    ).toEqual({ reset: false, status: false });
  });

  it('keeps リセット live under the job modal', () => {
    expect(
      boardButtons({
        event: false,
        result: false,
        status: false,
        job: true,
        exam: false,
        hand: false,
      }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });

  it('keeps リセット live under the exam modal, and drops ステータス', () => {
    expect(
      boardButtons({
        event: false,
        result: false,
        status: false,
        job: false,
        exam: true,
        hand: false,
      }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });
});
