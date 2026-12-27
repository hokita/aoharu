import {
  applyBuy,
  applyChoose,
  applyExam,
  applyPlay,
  applyRest,
  canRestNow,
  canUseCards,
  createRoom,
  isMatchLive,
  isRenderable,
  mustChooseJob,
  mustExamNow,
  REST_STRESS_MIN,
  type Room,
  restRelief,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import {
  atJobStage,
  atUniversity,
  liveState,
  lobbyWith,
  parsedRoom,
  playing,
} from './support/roomFixtures';

describe('isMatchLive', () => {
  it('is true for a match still being played', () => {
    expect(isMatchLive(playing([0, 'cid-a'], [1, 'cid-b']))).toBe(true);
  });

  it('is false in the lobby', () => {
    expect(isMatchLive(lobbyWith([0, 'cid-a']))).toBe(false);
  });

  it('is false once every player has reached the goal', () => {
    const room = playing([0, 'cid-a']);
    const finished = {
      ...room,
      state: { ...liveState(room), finished: true },
    };

    expect(isMatchLive(finished)).toBe(false);
  });

  it('is true when the state carries no finished flag', () => {
    const room = playing([0, 'cid-a']);
    const legacy = parsedRoom({
      ...room,
      state: { ...liveState(room), finished: undefined },
    });

    expect(isMatchLive(legacy)).toBe(true);
  });

  it('is true for a playing room with no state at all', () => {
    expect(isMatchLive({ ...createRoom(), phase: 'playing' })).toBe(true);
  });

  it('is true for a playing room whose state field is missing', () => {
    const { state: _dropped, ...legacy } = { ...createRoom(), phase: 'playing' as const };

    expect(isMatchLive(parsedRoom(legacy))).toBe(true);
  });

  it('is true for a finished match the board could not draw', () => {
    const room = playing([0, 'cid-a']);
    const broken = parsedRoom({
      ...room,
      state: {
        ...liveState(room),
        finished: true,
        players: [{ ...liveState(room).players[0], stats: {} }],
      },
    });

    expect(isRenderable(broken)).toBe(false);
    expect(isMatchLive(broken)).toBe(true);
  });

  it('never throws on a state that is not an object', () => {
    for (const state of ['finished', 7, true, []]) {
      expect(() =>
        isMatchLive(parsedRoom({ ...createRoom(), phase: 'playing', state })),
      ).not.toThrow();
    }
  });
});

describe('applyChoose', () => {
  it('folds a choose for the turn player', () => {
    const chosen = applyChoose(atJobStage([0, 'cid-a'], [1, 'cid-b']), 'freeter');

    expect(chosen.state?.players[0].job).toBe('freeter');
    expect(chosen.state?.last?.job).toBe('freeter');
    expect(chosen.state?.turn).toBe(1);
  });

  it('does nothing in the lobby', () => {
    const lobby = lobbyWith([0, 'cid-a']);

    expect(applyChoose(lobby, 'freeter')).toBe(lobby);
  });
});

describe('mustChooseJob', () => {
  it('is true only for the turn owner while their choice is pending', () => {
    const room = atJobStage([0, 'cid-a'], [1, 'cid-b']);
    expect(mustChooseJob(room, 'cid-a')).toBe(true);
    expect(mustChooseJob(room, 'cid-b')).toBe(false);
    expect(mustChooseJob(room, 'cid-z')).toBe(false);

    const chosen = applyChoose(room, 'freeter');
    expect(mustChooseJob(chosen, 'cid-a')).toBe(false);
    expect(mustChooseJob(chosen, 'cid-b')).toBe(true);
  });

  it('is false in the lobby and through school', () => {
    expect(mustChooseJob(lobbyWith([0, 'cid-a']), 'cid-a')).toBe(false);
    expect(mustChooseJob(playing([0, 'cid-a']), 'cid-a')).toBe(false);
  });

  it('opens at 大学 for a player the exam failed, and for nobody else', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    const state = liveState(room);
    const withFlag = (graduated: boolean | null): Room => ({
      ...room,
      state: {
        ...state,
        players: state.players.map((p, i) => (i === 0 ? { ...p, graduated } : p)),
      },
    });

    expect(mustChooseJob(withFlag(false), 'cid-a')).toBe(true);
    expect(mustChooseJob(withFlag(false), 'cid-b')).toBe(false);
    expect(mustChooseJob(withFlag(true), 'cid-a')).toBe(false);
    expect(mustChooseJob(withFlag(null), 'cid-a')).toBe(false);
  });
});

describe('mustExamNow', () => {
  it('asks only the turn player', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    expect(mustExamNow(room, 'cid-a')).toBe(true);
    expect(mustExamNow(room, 'cid-b')).toBe(false);
    expect(mustExamNow(room, 'cid-z')).toBe(false);
  });

  it('stops asking once the throw lands', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    const thrown = applyExam(room, 6);
    expect(mustExamNow(thrown, 'cid-a')).toBe(false);
    expect(mustExamNow(thrown, 'cid-b')).toBe(true);
  });

  it('asks nobody in a lobby or in school', () => {
    expect(mustExamNow(lobbyWith([0, 'cid-a']), 'cid-a')).toBe(false);
    expect(mustExamNow(playing([0, 'cid-a']), 'cid-a')).toBe(false);
  });
});

describe('applyExam', () => {
  it('folds the throw into the state', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    const thrown = applyExam(room, 6);
    expect(thrown.state?.players[0].graduated).toBe(true);
    expect(thrown.state?.last?.exam?.roll).toBe(6);
  });

  it('changes nothing in a lobby', () => {
    const room = lobbyWith([0, 'cid-a']);
    expect(applyExam(room, 6)).toBe(room);
  });

  it('changes nothing outside 大学', () => {
    const room = playing([0, 'cid-a']);
    expect(applyExam(room, 6).state).toEqual(room.state);
  });
});

describe('card actions through the room', () => {
  it('applyBuy folds a buy for the turn player', () => {
    const room = applyBuy(playing([0, 'cid-a']), 0);

    expect(room.state?.players[0].cards).toHaveLength(1);
  });

  it('applyPlay folds a play', () => {
    const base = playing([0, 'cid-a']);
    const armed: Room = {
      ...base,
      state: base.state && {
        ...base.state,
        players: base.state.players.map((p) => ({ ...p, cards: ['charm'] })),
      },
    };
    const room = applyPlay(armed, { card: 'charm' });

    expect(room.state?.players[0].shield).toBe(true);
  });

  it('both no-op outside a live match', () => {
    const lobby = createRoom();
    expect(applyBuy(lobby, 0)).toBe(lobby);
    expect(applyPlay(lobby, { card: 'charm' })).toBe(lobby);
  });
});

describe('canUseCards', () => {
  it('is true for the turn player with a card or the price, in a closed window', () => {
    const base = playing([0, 'cid-a'], [1, 'cid-b']);
    expect(canUseCards(base, 'cid-a')).toBe(true);
    expect(canUseCards(base, 'cid-b')).toBe(false);
    expect(canUseCards(base, 'cid-nobody')).toBe(false);
  });

  it('is false while a popup is open', () => {
    const base = playing([0, 'cid-a']);
    const open: Room = {
      ...base,
      state: base.state && {
        ...base.state,
        last: {
          player: 0,
          roll: 1,
          from: 0,
          to: 1,
          event: { label: 'x', effects: { money: 1 } },
          advancedFrom: null,
          step: 0,
        },
      },
    };

    expect(canUseCards(open, 'cid-a')).toBe(false);
  });

  it('is false for a broke, cardless player', () => {
    const base = playing([0, 'cid-a']);
    const broke: Room = {
      ...base,
      state: base.state && {
        ...base.state,
        players: base.state.players.map((p) => ({ ...p, stats: { ...p.stats, money: 0 } })),
      },
    };

    expect(canUseCards(broke, 'cid-a')).toBe(false);
  });
});

describe('rest through the room', () => {
  const stressed = (stress: number): Room => {
    const room = playing([0, 'cid-a'], [1, 'cid-b']);
    return {
      ...room,
      state: room.state && {
        ...room.state,
        players: room.state.players.map((p, i) =>
          i === 0 ? { ...p, stats: { ...p.stats, stress } } : p,
        ),
      },
    };
  };

  it('sheds the turn player’s stress and passes the turn', () => {
    const rested = applyRest(stressed(90));

    expect(rested.state?.players[0].stats.stress).toBe(90 - restRelief(0));
    expect(rested.state?.turn).toBe(1);
  });

  it('leaves a lobby alone', () => {
    const lobby = lobbyWith([0, 'cid-a']);

    expect(applyRest(lobby)).toBe(lobby);
  });

  it('writes a room every client still accepts', () => {
    expect(isRenderable(applyRest(stressed(90)))).toBe(true);
  });

  it('offers やすむ to the turn player once stress reaches the threshold', () => {
    const room = stressed(REST_STRESS_MIN);

    expect(canRestNow(room, 'cid-a')).toBe(true);
    expect(canRestNow(room, 'cid-b')).toBe(false);
    expect(canRestNow(room, 'cid-nobody')).toBe(false);
  });

  it('holds やすむ back below the threshold', () => {
    expect(canRestNow(stressed(REST_STRESS_MIN - 1), 'cid-a')).toBe(false);
  });
});
