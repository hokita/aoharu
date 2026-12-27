import type { HostedRoom, RoomAction } from '@aoharu/life-core';

export const COMMIT_STALLED_MS = 6000;

export interface RoomBackend {
  subscribe(onRoom: (room: HostedRoom | null) => void, onError: (error: Error) => void): () => void;
  commit(action: RoomAction, expectedVersion: number): Promise<boolean>;
}

export interface SessionClock {
  now(): number;
  after(ms: number, run: () => void): () => void;
}

export interface RoomListener {
  onRoom(room: HostedRoom | null, moved: boolean): void;
  onError(): void;
  onResync(): void;
}

export interface RoomSession {
  commit(action: RoomAction, expectedVersion: number): void;
  commitOrRestore(action: RoomAction, expectedVersion: number, restore: () => void): void;
  quietFor(): number;
  dispose(): void;
}

export function createRoomSession(
  backend: RoomBackend,
  clock: SessionClock,
  listener: RoomListener,
): RoomSession {
  let seenVersion: number | null = null;
  let changedAt = clock.now();
  let attempt = 0;
  let disposed = false;

  const listen = () =>
    backend.subscribe(
      (room) => {
        const moved = room !== null && room.version !== seenVersion;
        if (room !== null && moved) {
          seenVersion = room.version;
          changedAt = clock.now();
        }
        listener.onRoom(room, moved);
      },
      () => listener.onError(),
    );
  let unsubscribe = listen();

  function relisten(): void {
    if (disposed) return;
    unsubscribe();
    listener.onResync();
    unsubscribe = listen();
  }

  const stale = (expectedVersion: number) =>
    seenVersion === null || seenVersion === expectedVersion;

  function commitOrRestore(action: RoomAction, expectedVersion: number, restore: () => void): void {
    const mine = ++attempt;
    const guarded = (): void => {
      if (mine === attempt && !disposed) restore();
    };
    const cancelStall = clock.after(COMMIT_STALLED_MS, () => {
      if (!stale(expectedVersion)) return;
      guarded();
      relisten();
    });

    void backend
      .commit(action, expectedVersion)
      .then((landed) => {
        if (landed) return;
        guarded();
        relisten();
      })
      .catch(guarded)
      .finally(cancelStall);
  }

  return {
    commit: (action, expectedVersion) => {
      void backend
        .commit(action, expectedVersion)
        .then((landed) => {
          if (!landed) relisten();
        })
        .catch(() => {});
    },
    commitOrRestore,
    quietFor: () => clock.now() - changedAt,
    dispose: () => {
      disposed = true;
      unsubscribe();
    },
  };
}
