import { describe, expect, it } from 'vitest';
import { scenarioRoom } from '../../tools/harness/scenarios';
import { isRenderable } from '../core/life/room';
import { revealStep } from '../core/life/state';

describe('scenarioRoom', () => {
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

  it('gives every scenario a positive version so the scene treats it as live', () => {
    for (const name of ['lobby', 'game', 'event', 'result'] as const) {
      expect(scenarioRoom(name).version).toBeGreaterThan(0);
    }
  });
});
