import { createLife, type LifeState, PARTNER_NAMES, type Player } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { spin } from './support/lifeStateFixtures';
import { parsedPlayer } from './support/roomFixtures';

const FIRST_LOVE = { roll: 2, draw: 0.99 };
const FIRST_DATE = { roll: 3, draw: 0.99 };
const FIRST_BREAK = { roll: 4, draw: 0.99 };
const HEART_DATE = { roll: 5, draw: 0 };

const inLove = (state: LifeState, nameDraw = 0): LifeState =>
  spin(state, FIRST_LOVE.roll, FIRST_LOVE.draw, nameDraw);

describe('partner names on a spin', () => {
  it('names a new partner from the name draw', () => {
    const state = inLove(createLife(['あなた']), 0.5);

    expect(state.last?.event?.label).toBe('初めての恋人');
    expect(state.players[0].partnerName).toBe(PARTNER_NAMES[16]);
    expect(state.last?.partnerName).toBe(PARTNER_NAMES[16]);
  });

  it('starts every player without a partner name', () => {
    expect(createLife(['あなた']).players[0].partnerName).toBeNull();
  });

  it('keeps the name on a date', () => {
    const state = spin(inLove(createLife(['あなた'])), FIRST_DATE.roll, FIRST_DATE.draw, 0.9);

    expect(state.last?.event?.label).toBe('はじめてのデート');
    expect(state.players[0].partnerName).toBe(PARTNER_NAMES[0]);
    expect(state.last?.partnerName).toBe(PARTNER_NAMES[0]);
  });

  it('clears the name on a break-up and logs who left', () => {
    const state = spin(inLove(createLife(['あなた'])), FIRST_BREAK.roll, FIRST_BREAK.draw, 0.9);

    expect(state.last?.event?.label).toBe('初恋やぶれる');
    expect(state.players[0].partnerName).toBeNull();
    expect(state.last?.partnerName).toBe(PARTNER_NAMES[0]);
  });

  it('logs no partner name on an event that is not romance', () => {
    const state = spin(inLove(createLife(['あなた'])), 3, 0);

    expect(state.last?.event?.label).toBe('おこづかい');
    expect(state.last?.partnerName).toBeUndefined();
  });

  it('never gives two players the same partner name', () => {
    const first = inLove(createLife(['あなた', 'きみ']));
    const second = inLove(first);

    expect(second.last?.player).toBe(1);
    expect(second.players[0].partnerName).toBe(PARTNER_NAMES[0]);
    expect(second.players[1].partnerName).toBe(PARTNER_NAMES[1]);
  });

  it('never names a partner after a player in the room', () => {
    const state = inLove(createLife([PARTNER_NAMES[0]]));

    expect(state.players[0].partnerName).toBe(PARTNER_NAMES[1]);
  });

  it('names a partner who was dating before names existed', () => {
    const base = createLife(['あなた']);
    const legacy: Player = parsedPlayer({
      ...withoutName(base.players[0]),
      partner: 'dating',
      position: FIRST_LOVE.roll,
    });
    const state = spin({ ...base, players: [legacy] }, HEART_DATE.roll, HEART_DATE.draw);

    expect(state.players[0].partner).toBe('dating');
    expect(state.last?.event?.label).toBe('はじめてのデート');
    expect(state.players[0].partnerName).toBe(PARTNER_NAMES[0]);
  });
});

function withoutName({ partnerName: _partnerName, ...rest }: Player) {
  return rest;
}
