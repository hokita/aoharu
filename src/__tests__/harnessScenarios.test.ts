import { canUseCards, isRenderable, mustChoose, mustExam, revealStep } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { SCENARIO_NAMES } from '../../tools/harness/scenarioNames';
import { HARNESS_CLIENT_ID, scenarioRoom } from '../../tools/harness/scenarios';

describe('scenarioRoom', () => {
  it('hosts every scenario with the harness player, every seated player a member', () => {
    for (const name of SCENARIO_NAMES) {
      const room = scenarioRoom(name);
      expect(room.hostUid).toBe(HARNESS_CLIENT_ID);
      expect(room.members).toEqual(room.seats.filter((uid) => uid !== null));
    }
  });

  it('seats three players in the lobby', () => {
    const room = scenarioRoom('lobby');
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

  it('stops on an event card that is still being revealed', () => {
    const last = scenarioRoom('event').state?.last;
    expect(last?.event).not.toBeNull();
    expect(last && revealStep(last)).toBe(1);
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

  it('gives every scenario a positive version so the scene treats it as live', () => {
    for (const name of SCENARIO_NAMES) {
      expect(scenarioRoom(name).version).toBeGreaterThan(0);
    }
  });
});
