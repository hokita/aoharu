import { actOnRoom, type HostedRoom, type RoomAction, TURN_SECONDS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';

const TURN_MS = TURN_SECONDS * 1000;
const T0 = 5_000_000;

function act(room: HostedRoom | null, uid: string, action: RoomAction, now: number, draw = 0.01) {
  const result = actOnRoom(room, uid, action, {
    now,
    random: () => draw,
    drawCode: () => 'ABC234',
  });
  if (!result.ok || result.room === null) throw new Error(`refused ${action.type}`);
  return result.room;
}

function seatedPair(): HostedRoom {
  const created = act(null, 'a', { type: 'create' }, T0);
  const first = act(created, 'a', { type: 'join', code: 'ABC234', seat: 0, name: 'あか' }, T0);
  return act(first, 'b', { type: 'join', code: 'ABC234', seat: 1, name: 'あお' }, T0);
}

describe('turnDeadline written by actOnRoom', () => {
  it('stays empty in the lobby', () => {
    expect(seatedPair().turnDeadline).toBeNull();
  });

  it('gives the first player a full turn from the start, however long the lobby waited', () => {
    const started = act(seatedPair(), 'a', { type: 'start' }, T0 + 120_000);

    expect(started.turnDeadline).toBe(T0 + 120_000 + TURN_MS);
  });

  it('renews it when a turn ends and clears it on reset', () => {
    const started = act(seatedPair(), 'a', { type: 'start' }, T0);
    const spun = act(started, 'a', { type: 'spin' }, T0 + 10_000);
    const lobby = act(spun, 'a', { type: 'reset' }, T0 + 20_000);
    const again = act(lobby, 'a', { type: 'start' }, T0 + 30_000);

    expect(spun.turnDeadline).toBe(T0 + 10_000 + TURN_MS);
    expect(lobby.turnDeadline).toBeNull();
    expect(again.turnDeadline).toBe(T0 + 30_000 + TURN_MS);
    expect(again.state?.turnCount).toBe(0);
  });
});
