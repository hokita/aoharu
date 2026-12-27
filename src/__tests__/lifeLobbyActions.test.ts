import type { HostedRoom } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import {
  CREATE_RETRY_MS,
  joinAction,
  seatAllowed,
  seatTapAction,
  TableOpener,
} from '../ui/life/lobbyActions';
import { fakeClock, hostedRoom } from './support/fakeRoomBackend';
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

describe('seatAllowed', () => {
  it("offers a free seat and the player's own seat, not one someone else holds", () => {
    expect(seatAllowed(lobby(), 'b', 1, 1000)).toBe(true);
    expect(seatAllowed(lobby(), 'a', 0, 1000)).toBe(true);
    expect(seatAllowed(lobby(), 'b', 0, 1000)).toBe(false);
  });

  it('offers nothing before the table exists', () => {
    expect(seatAllowed(null, 'a', 0, 1000)).toBe(false);
  });
});

describe('TableOpener', () => {
  function opener() {
    const clock = fakeClock();
    const restores: (() => void)[] = [];
    const retrying: boolean[] = [];
    const table = new TableOpener({
      create: (restore) => restores.push(restore),
      clock,
      onRetrying: (value) => retrying.push(value),
    });
    return { table, restores, retrying, clock };
  }

  it('creates the table once a signed-in player finds none, and only once', () => {
    const { table, restores } = opener();

    table.seen(null, 'a');
    table.seen(null, 'a');

    expect(restores).toHaveLength(1);
  });

  it('retries a failed create after a backoff until the table appears', () => {
    const { table, restores, retrying, clock } = opener();

    table.seen(null, 'a');
    restores[0]();
    table.seen(null, 'a');
    clock.advance(CREATE_RETRY_MS[0] - 1);
    expect(restores).toHaveLength(1);
    clock.advance(1);
    expect(restores).toHaveLength(2);

    table.seen(lobby(), 'a');
    expect(retrying).toEqual([true, false]);
    expect(clock.pending()).toBe(0);
  });

  it('backs off 2, 4 and 8 seconds, then keeps trying every 15', () => {
    const { table, restores, clock } = opener();
    table.seen(null, 'a');

    const gaps: number[] = [];
    for (let attempt = 0; attempt < 5; attempt++) {
      restores[restores.length - 1]();
      let waited = 0;
      const before = restores.length;
      while (restores.length === before) {
        clock.advance(1000);
        waited += 1000;
      }
      gaps.push(waited);
    }

    expect(gaps).toEqual([2000, 4000, 8000, 15000, 15000]);
  });

  it('stops retrying once the lobby closes', () => {
    const { table, restores, clock } = opener();
    table.seen(null, 'a');
    restores[0]();

    table.dispose();
    clock.advance(60_000);

    expect(restores).toHaveLength(1);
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
