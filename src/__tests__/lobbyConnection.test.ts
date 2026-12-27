import { describe, expect, it, vi } from 'vitest';
import type { RoomSummary } from '../core/lobbyView';
import { LobbyConnection, type LobbySource } from '../ui/life/lobbyConnection';

function fakeSource() {
  const watches: {
    rooms: (rooms: RoomSummary[]) => void;
    error: (error: Error) => void;
    stop: ReturnType<typeof vi.fn>;
  }[] = [];
  const uids: { resolve: (uid: string) => void; reject: (error: Error) => void }[] = [];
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
  };
  return { source, watches, uids };
}

function setup() {
  const fake = fakeSource();
  const seen = { rooms: vi.fn(), uid: vi.fn(), offline: vi.fn() };
  const connection = new LobbyConnection(fake.source, seen);
  return { ...fake, seen, connection };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('LobbyConnection', () => {
  it('watches the lobby and signs in when it connects', async () => {
    const { connection, watches, uids, seen } = setup();

    connection.connect();
    watches[0].rooms([]);
    uids[0].resolve('uid-a');
    await settle();

    expect(seen.rooms).toHaveBeenCalledWith([]);
    expect(seen.uid).toHaveBeenCalledWith('uid-a');
    expect(seen.offline).toHaveBeenLastCalledWith(false);
  });

  it('goes offline when the watch fails, and stops that watch', () => {
    const { connection, watches, seen } = setup();
    connection.connect();

    watches[0].error(new Error('denied'));

    expect(seen.offline).toHaveBeenLastCalledWith(true);
    expect(watches[0].stop).toHaveBeenCalled();
  });

  it('goes offline when signing in fails', async () => {
    const { connection, uids, seen } = setup();
    connection.connect();

    uids[0].reject(new Error('blocked'));
    await settle();

    expect(seen.offline).toHaveBeenLastCalledWith(true);
  });

  it('retries with a fresh watch and a fresh sign-in, back online', async () => {
    const { connection, watches, uids, seen } = setup();
    connection.connect();
    watches[0].error(new Error('denied'));

    connection.connect();
    watches[1].rooms([]);
    uids[1].resolve('uid-a');
    await settle();

    expect(watches).toHaveLength(2);
    expect(uids).toHaveLength(2);
    expect(seen.offline).toHaveBeenLastCalledWith(false);
    expect(seen.uid).toHaveBeenCalledWith('uid-a');
  });

  it('ignores a late failure from the attempt it has already replaced', async () => {
    const { connection, watches, uids, seen } = setup();
    connection.connect();
    connection.connect();

    watches[0].error(new Error('late'));
    uids[0].reject(new Error('late'));
    await settle();

    expect(seen.offline).not.toHaveBeenCalledWith(true);
    expect(watches[0].stop).toHaveBeenCalled();
  });

  it('stops everything when the scene leaves, ignoring what arrives after', async () => {
    const { connection, watches, uids, seen } = setup();
    connection.connect();

    connection.stop();
    watches[0].rooms([]);
    uids[0].resolve('uid-a');
    await settle();

    expect(watches[0].stop).toHaveBeenCalled();
    expect(seen.rooms).not.toHaveBeenCalled();
    expect(seen.uid).not.toHaveBeenCalled();
  });
});
