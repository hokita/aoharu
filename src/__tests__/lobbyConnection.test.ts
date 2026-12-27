import { describe, expect, it, vi } from 'vitest';
import type { RoomSummary } from '../core/lobbyView';
import { CONNECT_TIMEOUT_MS, LobbyConnection, type LobbySource } from '../ui/life/lobbyConnection';

function fakeSource() {
  const watches: {
    rooms: (rooms: RoomSummary[]) => void;
    error: (error: Error) => void;
    stop: ReturnType<typeof vi.fn>;
  }[] = [];
  const uids: { resolve: (uid: string) => void; reject: (error: Error) => void }[] = [];
  const timers: { ms: number; fire: () => void; cancel: ReturnType<typeof vi.fn> }[] = [];
  const source: LobbySource = {
    watchLobby: (rooms, error) => {
      const stop = vi.fn();
      watches.push({ rooms, error, stop });
      return stop;
    },
    currentUid: () =>
      new Promise<string>((resolve, reject) => {
        uids.push({ resolve, reject });
      }),
    now: () => 1000,
    later: (ms, fire) => {
      const cancel = vi.fn();
      timers.push({ ms, fire, cancel });
      return cancel;
    },
  };
  return { source, watches, uids, timers };
}

function setup() {
  const fake = fakeSource();
  const seen = { rooms: vi.fn(), uid: vi.fn(), phase: vi.fn() };
  const connection = new LobbyConnection(fake.source, seen);
  return { ...fake, seen, connection };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function goOffline(fake: ReturnType<typeof setup>) {
  fake.connection.connect();
  fake.watches[0].error(new Error('denied'));
  await settle();
}

describe('LobbyConnection', () => {
  it('is connecting until it has signed in and heard from the lobby, then online', async () => {
    const { connection, watches, uids, seen } = setup();

    connection.connect();
    expect(seen.phase).toHaveBeenLastCalledWith('connecting');
    watches[0].rooms([]);
    expect(seen.phase).toHaveBeenLastCalledWith('connecting');
    uids[0].resolve('uid-a');
    await settle();

    expect(seen.rooms).toHaveBeenCalledWith([]);
    expect(seen.uid).toHaveBeenCalledWith('uid-a');
    expect(seen.phase).toHaveBeenLastCalledWith('online');
  });

  it('goes offline when the watch fails, and stops that watch', async () => {
    const fake = setup();
    await goOffline(fake);

    expect(fake.seen.phase).toHaveBeenLastCalledWith('offline');
    expect(fake.watches[0].stop).toHaveBeenCalled();
  });

  it('goes offline when signing in fails', async () => {
    const { connection, uids, seen } = setup();
    connection.connect();

    uids[0].reject(new Error('blocked'));
    await settle();

    expect(seen.phase).toHaveBeenLastCalledWith('offline');
  });

  it('goes offline when an attempt takes too long', () => {
    const { connection, timers, watches, seen } = setup();
    connection.connect();

    expect(timers[0].ms).toBe(CONNECT_TIMEOUT_MS);
    timers[0].fire();

    expect(seen.phase).toHaveBeenLastCalledWith('offline');
    expect(watches[0].stop).toHaveBeenCalled();
  });

  it('stays reconnecting, not online, while a retry has not yet succeeded', async () => {
    const fake = setup();
    await goOffline(fake);

    fake.connection.connect();
    fake.watches[1].rooms([]);
    await settle();

    expect(fake.seen.phase).toHaveBeenLastCalledWith('reconnecting');
    expect(fake.seen.phase).not.toHaveBeenCalledWith('online');
  });

  it('comes back online once the retry has signed in and heard from the lobby', async () => {
    const fake = setup();
    await goOffline(fake);

    fake.connection.connect();
    fake.uids[1].resolve('uid-a');
    fake.watches[1].rooms([]);
    await settle();

    expect(fake.seen.phase).toHaveBeenLastCalledWith('online');
    expect(fake.timers[1].cancel).toHaveBeenCalled();
  });

  it('returns to offline when the retry fails too', async () => {
    const fake = setup();
    await goOffline(fake);

    fake.connection.connect();
    fake.uids[1].reject(new Error('still blocked'));
    await settle();

    expect(fake.seen.phase).toHaveBeenLastCalledWith('offline');
  });

  it('ignores a late failure from the attempt it has already replaced', async () => {
    const { connection, watches, uids, seen } = setup();
    connection.connect();
    connection.connect();

    watches[0].error(new Error('late'));
    uids[0].reject(new Error('late'));
    await settle();

    expect(seen.phase).not.toHaveBeenCalledWith('offline');
    expect(watches[0].stop).toHaveBeenCalled();
  });

  it('stops everything when the scene leaves, ignoring what arrives after', async () => {
    const { connection, watches, uids, timers, seen } = setup();
    connection.connect();

    connection.stop();
    watches[0].rooms([]);
    uids[0].resolve('uid-a');
    timers[0].fire();
    await settle();

    expect(watches[0].stop).toHaveBeenCalled();
    expect(timers[0].cancel).toHaveBeenCalled();
    expect(seen.rooms).not.toHaveBeenCalled();
    expect(seen.uid).not.toHaveBeenCalled();
    expect(seen.phase).not.toHaveBeenCalledWith('offline');
  });
});
