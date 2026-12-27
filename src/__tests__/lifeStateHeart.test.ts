import {
  applyEffects,
  createLife,
  drawEvent,
  heartPool,
  JOB_STAGE,
  type LifeState,
  type Player,
  STAGES,
  START_STATS,
  STRESS_LIMIT,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { spin } from './support/lifeStateFixtures';
import { parsedPlayer } from './support/roomFixtures';

describe('romance', () => {
  const inLove = (): LifeState => spin(createLife(['あなた']), 2, 0.99);

  it('deals the appended romance event and moves the heart', () => {
    const state = inLove();

    expect(state.last?.event?.label).toBe('初めての恋人');
    expect(state.players[0].partner).toBe('dating');
    expect(state.players[0].stats).toEqual(applyEffects(START_STATS, { beauty: 40, stress: -30 }));
  });

  it('logs a romance event as label and effects alone', () => {
    expect(inLove().last?.event).toEqual({
      label: '初めての恋人',
      effects: { beauty: 40, stress: -30 },
    });
  });

  it('offers no romance the player does not qualify for', () => {
    const state = spin(inLove(), 6, 0.99);

    expect(state.last?.event).toBe(drawEvent(0, 'great', 0.99));
    expect(state.players[0].partner).toBe('dating');
  });

  it('breaks a dating heart on a terrible square', () => {
    const state = spin(inLove(), 4, 0.99);

    expect(state.last?.event?.label).toBe('初恋やぶれる');
    expect(state.players[0].partner).toBe('none');
  });

  it('treats a document from before romance existed as single', () => {
    const base = createLife(['あなた']);
    const legacy: LifeState = {
      ...base,
      players: base.players.map(({ partner: _partner, children: _children, ...rest }) =>
        parsedPlayer(rest),
      ),
    };

    const state = spin(legacy, 2, 0.99);
    expect(state.last?.event?.label).toBe('初めての恋人');
    expect(state.players[0].partner).toBe('dating');
  });

  const socialite = (partner: Player['partner'], children = 0): LifeState => {
    const base = createLife(['あなた']);
    return {
      ...base,
      stage: JOB_STAGE,
      players: base.players.map((p) => ({
        ...p,
        job: 'freeter',
        graduated: true,
        partner,
        children,
      })),
    };
  };

  it('marries a dating 社会人 off a great square', () => {
    const state = spin(socialite('dating'), 2, 0.99);

    expect(state.last?.event?.label).toBe('プロポーズ成功、結婚！');
    expect(state.players[0].partner).toBe('married');
  });

  it('delivers a baby to a married 社会人, and counts it', () => {
    const state = spin(socialite('married', 1), 2, 0.99);

    expect(state.last?.event?.label).toBe('赤ちゃんが生まれる');
    expect(state.players[0].partner).toBe('married');
    expect(state.players[0].children).toBe(2);
  });

  it('keeps the merged pool inside the deterministic contract', () => {
    const start = socialite('dating');

    expect(spin(start, 2, 0.99)).toEqual(spin(start, 2, 0.99));
  });
});

describe('ハートマス', () => {
  const heartSquare = (stage = 0): number =>
    STAGES[stage].board.findIndex((square) => square.heart === true);

  const waitingAt = (state: LifeState, to: number, patch: Partial<Player> = {}): LifeState => ({
    ...state,
    players: state.players.map((p, i) => (i === 0 ? { ...p, position: to - 1, ...patch } : p)),
  });

  it('brings a single player a 恋人 and leaves them dating', () => {
    const square = heartSquare();
    const state = spin(createLife(['あなた']), square, 0);

    const [dealt] = heartPool(0, 'none');
    expect(state.last?.event?.label).toBe(dealt.event.label);
    expect(state.last?.tier).toBe(dealt.tier);
    expect(state.players[0].partner).toBe('dating');
    expect(state.last?.step).toBe(0);
  });

  it('lets the last stage both marry and dump a dating player', () => {
    const last = STAGES.length - 1;
    const square = heartSquare(last);
    const base: LifeState = {
      ...createLife(['あなた']),
      stage: last,
      players: createLife(['あなた']).players.map((p) => ({
        ...p,
        partner: 'dating' as const,
        job: 'office',
      })),
    };
    const pool = heartPool(last, 'dating');
    const wedding = pool.findIndex(({ event }) => event.sets === 'married');
    const breakup = pool.findIndex(({ event }) => event.sets === 'none');

    const married = spin(waitingAt(base, square), 1, wedding / pool.length);
    const dumped = spin(waitingAt(base, square), 1, breakup / pool.length);

    expect(married.players[0].partner).toBe('married');
    expect(dumped.players[0].partner).toBe('none');
    expect(dumped.last?.tier).toBe(pool[breakup].tier);
  });

  it('delivers a married player a baby', () => {
    const last = STAGES.length - 1;
    const square = heartSquare(last);
    const base: LifeState = {
      ...createLife(['あなた']),
      stage: last,
      players: createLife(['あなた']).players.map((p) => ({
        ...p,
        partner: 'married' as const,
        job: 'office',
      })),
    };

    const state = spin(waitingAt(base, square), 1, 0);

    expect(state.players[0].children).toBe(1);
    expect(state.players[0].partner).toBe('married');
  });

  it('deals nothing when the standing qualifies for no romance', () => {
    const base = createLife(['あなた']);
    const married: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, partner: 'married' as const })),
    };
    expect(heartPool(0, 'married')).toEqual([]);

    const state = spin(married, heartSquare(), 0.99);

    expect(state.last?.event).toBeNull();
    expect(state.last?.step).toBe(2);
    expect(state.players[0].stats).toEqual(START_STATS);
    expect(state.players[0].partner).toBe('married');
  });

  it('leaves おまもり armed and unfired, even on a heartbreak', () => {
    const last = STAGES.length - 1;
    const square = heartSquare(last);
    const pool = heartPool(last, 'dating');
    const breakup = pool.findIndex(({ event }) => event.sets === 'none');
    const base: LifeState = {
      ...createLife(['あなた']),
      stage: last,
      players: createLife(['あなた']).players.map((p) => ({
        ...p,
        partner: 'dating' as const,
        job: 'office',
        shield: true,
      })),
    };

    const state = spin(waitingAt(base, square), 1, breakup / pool.length);

    expect(state.players[0].partner).toBe('none');
    expect(state.players[0].shield).toBe(true);
    expect(state.last !== null && 'shielded' in state.last).toBe(false);
  });

  it('deals the same pool to a stressed player', () => {
    const square = heartSquare();
    const base = createLife(['あなた']);
    const calm = spin(base, square, 0);
    const stressed = spin(
      waitingAt(base, square, { stats: { ...START_STATS, stress: STRESS_LIMIT } }),
      1,
      0,
    );

    expect(stressed.last?.event?.label).toBe(calm.last?.event?.label);
    expect(stressed.last?.tier).toBe(calm.last?.tier);
  });

  it('never deals a card', () => {
    const state = spin(createLife(['あなた']), heartSquare(), 0.99);

    expect(state.players[0].cards).toEqual([]);
    expect(state.last !== null && 'bought' in state.last).toBe(false);
  });
});
