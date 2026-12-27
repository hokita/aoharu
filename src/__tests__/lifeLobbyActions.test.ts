import type { HostedRoom } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { joinAction, seatTapAction, TableOpener } from '../ui/life/lobbyActions';
import { hostedRoom } from './support/fakeRoomBackend';
import { lobbyWith } from './support/roomFixtures';

const lobby = (): HostedRoom => hostedRoom(lobbyWith([0, 'a', 'あか']), { updatedAt: 1000 });

describe('seatTapAction', () => {
  it('leaves when the player taps their own seat', () => {
    expect(seatTapAction(lobby(), 'a', 0)).toEqual({ type: 'leave' });
  });

  it('asks for a name before taking another seat', () => {
    expect(seatTapAction(lobby(), 'a', 1)).toBe('prompt');
    expect(seatTapAction(lobby(), 'b', 1)).toBe('prompt');
  });
});

describe('joinAction', () => {
  it('joins with the table code', () => {
    expect(joinAction(lobby(), 2, 'みどり')).toEqual({
      type: 'join',
      code: 'ABC234',
      seat: 2,
      name: 'みどり',
    });
  });

  it('has nothing to join before the table exists', () => {
    expect(joinAction(null, 2, 'みどり')).toBeNull();
  });
});

describe('TableOpener', () => {
  function opener() {
    const restores: (() => void)[] = [];
    const table = new TableOpener((restore) => restores.push(restore));
    return { table, restores };
  }

  it('creates the table once a signed-in player finds none, and only once', () => {
    const { table, restores } = opener();

    table.seen(null, 'a');
    table.seen(null, 'a');

    expect(restores).toHaveLength(1);
  });

  it('tries again after a create that did not land', () => {
    const { table, restores } = opener();

    table.seen(null, 'a');
    restores[0]();
    table.seen(null, 'a');

    expect(restores).toHaveLength(2);
  });

  it('waits for sign-in, and leaves an existing table alone', () => {
    const { table, restores } = opener();

    table.seen(null, '');
    table.seen(lobby(), 'a');

    expect(restores).toHaveLength(0);
  });

  it('creates again when a table it saw is deleted', () => {
    const { table, restores } = opener();

    table.seen(null, 'a');
    table.seen(lobby(), 'a');
    table.seen(null, 'a');

    expect(restores).toHaveLength(2);
  });
});
