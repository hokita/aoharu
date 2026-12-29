import {
  canUseCards,
  isRenderable,
  mustChoose,
  mustExam,
  revealStep,
  STAGES,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import {
  isRoomScenario,
  parseScenarioName,
  ROOM_SCENARIOS,
} from '../../tools/harness/scenarioNames';
import {
  HARNESS_CLIENT_ID,
  HARNESS_FRIENDS,
  lobbyRooms,
  scenarioRoom,
} from '../../tools/harness/scenarios';
import { lobbyView } from '../core/lobbyView';
import { LIST_ROWS } from '../ui/life/lobbyLayout';
import { luckDowngraded, partnerLine } from '../ui/lifeEvent';

describe('lobbyRooms', () => {
  it("fills every lobby section: the harness player's room, a friend's and an open one", () => {
    const now = 5_000_000;
    const view = lobbyView(lobbyRooms(now, false), HARNESS_FRIENDS, HARNESS_CLIENT_ID, now);

    expect(view.myRooms.map((room) => room.id)).toEqual(['HARNES']);
    expect(view.friendRooms).toHaveLength(1);
    expect(view.openRooms.length).toBeGreaterThanOrEqual(2);
  });

  it('crowds the open tab past one screen for the scroll scenario', () => {
    const now = 5_000_000;
    const view = lobbyView(lobbyRooms(now, true), HARNESS_FRIENDS, HARNESS_CLIENT_ID, now);

    expect(view.openRooms.length).toBeGreaterThan(LIST_ROWS);
  });
});

describe('scenarioRoom', () => {
  it('hosts every scenario with the harness player, every seated player a member', () => {
    for (const name of ROOM_SCENARIOS) {
      const room = scenarioRoom(name);
      expect(room.hostUid).toBe(HARNESS_CLIENT_ID);
      expect(room.members).toEqual(room.seats.filter((uid) => uid !== null));
    }
  });

  it('seats three players in the room scenario', () => {
    const room = scenarioRoom('room');
    expect(room.phase).toBe('lobby');
    expect(room.seats.filter(Boolean)).toHaveLength(3);
  });

  it('builds a renderable game mid-match with no reveal pending', () => {
    const room = scenarioRoom('game');
    expect(isRenderable(room)).toBe(true);
    expect(room.state?.finished).toBe(false);
    expect(room.state?.players.some((player) => player.position > 0)).toBe(true);
    expect(room.state?.last && revealStep(room.state.last)).toBe(2);
  });

  it('reveals my first romance with a named partner', () => {
    const last = scenarioRoom('romance').state?.last;
    expect(last).toMatchObject({ player: 0, partnerName: 'みずき', step: 0 });
    expect(last?.event?.label).toBe('初めての恋人');
  });

  it("reveals another player's first romance to the harness player", () => {
    const last = scenarioRoom('romance-watch').state?.last;
    if (last == null) throw new Error('no turn revealed');
    expect(last).toMatchObject({ player: 1, partnerName: 'みずき', step: 0 });
    expect(last.event?.label).toBe('初めての恋人');
    expect(partnerLine(last)).toBe('みずき と つきあうことに');
  });

  it('reveals a romance that stress downgraded, with the line and the stress note', () => {
    const state = scenarioRoom('romance-stressed').state;
    const last = state?.last;
    if (state == null || last == null) throw new Error('no turn revealed');
    expect(last).toMatchObject({ player: 0, step: 0 });
    expect(partnerLine(last)).toMatch(/^みずき /);
    expect(luckDowngraded(last, STAGES[state.stage].board[last.to])).toBe(true);
  });

  it('reveals a break-up that still names who left', () => {
    const state = scenarioRoom('breakup').state;
    expect(state?.last).toMatchObject({ player: 0, partnerName: 'みずき', step: 0 });
    expect(state?.last?.event?.label).toBe('初恋やぶれる');
    expect(state?.players[0].partnerName).toBeNull();
  });

  it('stops on an event card that is still being revealed', () => {
    const last = scenarioRoom('event').state?.last;
    expect(last?.event).not.toBeNull();
    expect(last && revealStep(last)).toBe(0);
  });

  it('plays a match to the end', () => {
    const room = scenarioRoom('result');
    expect(isRenderable(room)).toBe(true);
    expect(room.state?.finished).toBe(true);
  });

  it('stops where the harness player must choose a job', () => {
    const state = scenarioRoom('job').state;
    expect(state?.turn).toBe(0);
    expect(state && mustChoose(state)).toBe(true);
  });

  it('stops where the harness player must sit the exam', () => {
    const state = scenarioRoom('exam').state;
    expect(state?.turn).toBe(0);
    expect(state && mustExam(state)).toBe(true);
  });

  it.each(['hand', 'hand-target'] as const)(
    'lets the harness player use a self card and an attack card in %s',
    (name) => {
      const room = scenarioRoom(name);
      expect(room.state?.turn).toBe(0);
      expect(room.state?.players[0].cards).toEqual(['boots', 'mischief']);
      expect(canUseCards(room, HARNESS_CLIENT_ID)).toBe(true);
    },
  );

  it('gives the status scenario every kind of family, mid-match', () => {
    const players = scenarioRoom('status').state?.players ?? [];
    const families = players.map((player) => [player.partner ?? 'none', player.children ?? 0]);

    expect(families).toContainEqual(['dating', 0]);
    expect(families).toContainEqual(['married', 0]);
    expect(
      families.some(([partner, children]) => partner === 'married' && Number(children) > 1),
    ).toBe(true);
    expect(families).toContainEqual(['none', 0]);
  });

  it('gives the status scenario a job with a family and a job without one', () => {
    const players = scenarioRoom('status').state?.players ?? [];
    const jobs = players.map((player) => [player.partner ?? 'none', player.job]);

    expect(jobs).toContainEqual(['married', 'doctor']);
    expect(jobs).toContainEqual(['none', 'artist']);
  });

  it.each(['status', 'status-long'] as const)('names every partner in %s', (name) => {
    const players = scenarioRoom(name).state?.players ?? [];

    expect(players.map((player) => [player.partner ?? 'none', player.partnerName ?? null])).toEqual(
      [
        ['married', 'ひなた'],
        ['dating', 'なぎさ'],
        ['married', 'そら'],
        ['none', null],
      ],
    );
  });

  it('gives every scenario a positive version so the scene treats it as live', () => {
    for (const name of ROOM_SCENARIOS) {
      expect(scenarioRoom(name).version).toBeGreaterThan(0);
    }
  });
});

describe('screen scenarios', () => {
  it('parses the sheet kit scenario', () => {
    expect(parseScenarioName('kit')).toBe('kit');
  });

  it('parses the top page and ranking scenarios, which build no room', () => {
    for (const name of ['menu', 'ranking'] as const) {
      expect(parseScenarioName(name)).toBe(name);
      expect(isRoomScenario(name)).toBe(false);
    }
  });

  it('builds no room for a screen that has none', () => {
    expect(isRoomScenario('kit')).toBe(false);
    expect(isRoomScenario('lobby')).toBe(true);
  });
});
