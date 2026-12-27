import { createRoom, type Room, type RoomAction } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { COMMIT_STALLED_MS, createRoomSession } from '../net/roomSession';
import { tableStalled } from '../ui/lifeStall';
import { fakeBackend, fakeClock, settle } from './support/fakeRoomBackend';

const at = (version: number): Room => ({ ...createRoom(), version });
const SPIN: RoomAction = { type: 'spin' };

function setup() {
  const backend = fakeBackend();
  const clock = fakeClock(1000);
  const listener = { onRoom: vi.fn(), onError: vi.fn(), onResync: vi.fn() };
  const session = createRoomSession(backend, clock, listener);
  return { backend, clock, listener, session };
}

describe('createRoomSession, on the subscription', () => {
  it('forwards each room and whether its version moved', () => {
    const { backend, listener } = setup();

    backend.push(at(3));
    backend.push(at(3));
    backend.push(at(4));

    expect(listener.onRoom.mock.calls.map(([room, moved]) => [room.version, moved])).toEqual([
      [3, true],
      [3, false],
      [4, true],
    ]);
  });

  it('forwards a missing room as not moved', () => {
    const { backend, listener } = setup();

    backend.push(null);

    expect(listener.onRoom).toHaveBeenCalledWith(null, false);
  });

  it('forwards errors', () => {
    const { backend, listener } = setup();

    backend.fail(new Error('denied'));

    expect(listener.onError).toHaveBeenCalledTimes(1);
  });

  it('unsubscribes on dispose', () => {
    const { backend, session } = setup();

    session.dispose();

    expect(backend.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe('createRoomSession, quietFor', () => {
  it('counts from creation before any room arrives', () => {
    const { clock, session } = setup();

    clock.advance(2500);

    expect(session.quietFor()).toBe(2500);
  });

  it('restarts when the version moves, not on a repeat of the same version', () => {
    const { backend, clock, session } = setup();
    backend.push(at(3));
    clock.advance(4000);
    backend.push(at(3));
    clock.advance(1000);

    expect(session.quietFor()).toBe(5000);

    backend.push(at(4));
    expect(session.quietFor()).toBe(0);
  });

  it('reaches the stall threshold after ten quiet seconds', () => {
    const { backend, clock, session } = setup();
    backend.push(at(3));
    const table = { animating: false, queued: 0, halted: false, waitingOnOther: true };

    clock.advance(9999);
    expect(tableStalled({ ...table, quietFor: session.quietFor() })).toBe(false);
    clock.advance(1);
    expect(tableStalled({ ...table, quietFor: session.quietFor() })).toBe(true);
  });
});

describe('createRoomSession, commitOrRestore', () => {
  it('writes against the expected version', () => {
    const { backend, session } = setup();
    const next = SPIN;

    session.commitOrRestore(next, 4, vi.fn());

    expect(backend.commit).toHaveBeenCalledWith(next, 4);
  });

  it('restores once when the version guard refuses the write', async () => {
    const { backend, session } = setup();
    backend.commit.mockResolvedValue(false);
    const restore = vi.fn();

    session.commitOrRestore(SPIN, 4, restore);
    await settle();

    expect(restore).toHaveBeenCalledTimes(1);
  });

  it('restores when the write is rejected', async () => {
    const { backend, session } = setup();
    backend.commit.mockRejectedValue(new Error('offline'));
    const restore = vi.fn();

    session.commitOrRestore(SPIN, 4, restore);
    await settle();

    expect(restore).toHaveBeenCalledTimes(1);
  });

  it('leaves a landed write alone and cancels its stall timer', async () => {
    const { backend, clock, session } = setup();
    backend.commit.mockResolvedValue(true);
    const restore = vi.fn();

    session.commitOrRestore(SPIN, 4, restore);
    await settle();

    expect(clock.pending()).toBe(0);
    clock.advance(COMMIT_STALLED_MS);
    expect(restore).not.toHaveBeenCalled();
  });

  it('restores at the stall when the write is still in flight and the room has not moved', () => {
    const { backend, clock, session } = setup();
    backend.push(at(4));
    const restore = vi.fn();

    session.commitOrRestore(SPIN, 4, restore);
    clock.advance(COMMIT_STALLED_MS - 1);
    expect(restore).not.toHaveBeenCalled();
    clock.advance(1);

    expect(restore).toHaveBeenCalledTimes(1);
  });

  it('restores at the stall before any room has arrived', () => {
    const { clock, session } = setup();
    const restore = vi.fn();

    session.commitOrRestore(SPIN, 0, restore);
    clock.advance(COMMIT_STALLED_MS);

    expect(restore).toHaveBeenCalledTimes(1);
  });

  it('does not restore at the stall when a newer version arrived first', () => {
    const { backend, clock, session } = setup();
    backend.push(at(4));
    const restore = vi.fn();

    session.commitOrRestore(SPIN, 4, restore);
    backend.push(at(5));
    clock.advance(COMMIT_STALLED_MS);

    expect(restore).not.toHaveBeenCalled();
  });

  it('ignores a superseded attempt answering while the retry is in flight', async () => {
    const { backend, session } = setup();
    let refuseFirst = (_landed: boolean) => {};
    backend.commit.mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        refuseFirst = resolve;
      }),
    );
    const first = vi.fn();

    session.commitOrRestore(SPIN, 4, first);
    session.commitOrRestore(SPIN, 4, vi.fn());
    refuseFirst(false);
    await settle();

    expect(first).not.toHaveBeenCalled();
  });

  it('does not restore after dispose', async () => {
    const { backend, clock, session } = setup();
    backend.commit.mockResolvedValueOnce(false);
    const refused = vi.fn();
    const stalled = vi.fn();

    session.commitOrRestore(SPIN, 4, refused);
    session.dispose();
    await settle();
    expect(refused).not.toHaveBeenCalled();

    const late = createRoomSession(backend, clock, {
      onRoom: vi.fn(),
      onError: vi.fn(),
      onResync: vi.fn(),
    });
    late.commitOrRestore(SPIN, 4, stalled);
    late.dispose();
    clock.advance(COMMIT_STALLED_MS);
    expect(stalled).not.toHaveBeenCalled();
  });
});

describe('createRoomSession, commit', () => {
  it('writes against the expected version', () => {
    const { backend, session } = setup();
    const next = SPIN;

    session.commit(next, 1);

    expect(backend.commit).toHaveBeenCalledWith(next, 1);
  });

  it('absorbs a rejected write', async () => {
    const { backend, session } = setup();
    backend.commit.mockRejectedValue(new Error('offline'));

    session.commit(SPIN, 1);

    await expect(settle()).resolves.toBeUndefined();
  });
});

describe('createRoomSession, after a refusal for a stale sequence', () => {
  it('listens afresh, so a listener that went silent cannot lock the board', async () => {
    const { backend, listener, session } = setup();
    backend.push(at(3));
    backend.commit.mockResolvedValue(false);

    session.commitOrRestore(SPIN, 3, () => {});
    await settle();
    backend.push(at(5));

    expect(backend.unsubscribe).toHaveBeenCalledTimes(1);
    expect(backend.subscribe).toHaveBeenCalledTimes(2);
    expect(listener.onRoom).toHaveBeenLastCalledWith(expect.objectContaining({ version: 5 }), true);
  });

  it('listens afresh after a refused plain commit too', async () => {
    const { backend, session } = setup();
    backend.push(at(3));
    backend.commit.mockResolvedValue(false);

    session.commit({ type: 'reset' }, 3);
    await settle();

    expect(backend.subscribe).toHaveBeenCalledTimes(2);
  });

  it('keeps the listener when the write landed or failed for another reason', async () => {
    const { backend, session } = setup();
    backend.push(at(3));
    backend.commit
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce(new Error('permission-denied'));

    session.commitOrRestore(SPIN, 3, () => {});
    session.commitOrRestore(SPIN, 3, () => {});
    await settle();

    expect(backend.subscribe).toHaveBeenCalledTimes(1);
    expect(backend.unsubscribe).not.toHaveBeenCalled();
  });

  it('stays closed when the refusal arrives after dispose', async () => {
    const { backend, session } = setup();
    backend.push(at(3));
    let refuse: (landed: boolean) => void = () => {};
    backend.commit.mockReturnValue(
      new Promise<boolean>((resolve) => {
        refuse = resolve;
      }),
    );

    session.commitOrRestore(SPIN, 3, () => {});
    session.dispose();
    refuse(false);
    await settle();

    expect(backend.subscribe).toHaveBeenCalledTimes(1);
  });
});

describe('createRoomSession, when the listener goes quiet', () => {
  it('listens afresh at the stall when no newer room has arrived', () => {
    const { backend, clock, session } = setup();
    backend.push(at(3));

    session.commitOrRestore(SPIN, 3, () => {});
    clock.advance(COMMIT_STALLED_MS);

    expect(backend.subscribe).toHaveBeenCalledTimes(2);
  });

  it('keeps the listener at the stall when the room has moved on', () => {
    const { backend, clock, session } = setup();
    backend.push(at(3));

    session.commitOrRestore(SPIN, 3, () => {});
    backend.push(at(4));
    clock.advance(COMMIT_STALLED_MS);

    expect(backend.subscribe).toHaveBeenCalledTimes(1);
  });

  it('tells the listener a resync started, so the board can say so', async () => {
    const { backend, listener, session } = setup();
    backend.push(at(3));
    backend.commit.mockResolvedValue(false);

    session.commitOrRestore(SPIN, 3, () => {});
    await settle();

    expect(listener.onResync).toHaveBeenCalledTimes(1);
  });
});
