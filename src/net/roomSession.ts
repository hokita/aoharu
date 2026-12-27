import type { Room } from '../core/life/room';

export const COMMIT_STALLED_MS = 6000;

export interface RoomBackend {
  subscribe(onRoom: (room: Room | null) => void, onError: (error: Error) => void): () => void;
  commit(next: Room, expectedVersion: number): Promise<boolean>;
}

export interface SessionClock {
  now(): number;
  after(ms: number, run: () => void): () => void;
}

export interface RoomListener {
  onRoom(room: Room | null, moved: boolean): void;
  onError(): void;
}

export interface RoomSession {
  commit(next: Room, expectedVersion: number): void;
  commitOrRestore(next: Room, expectedVersion: number, restore: () => void): void;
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

  const unsubscribe = backend.subscribe(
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

  function commitOrRestore(next: Room, expectedVersion: number, restore: () => void): void {
    const mine = ++attempt;
    const guarded = (): void => {
      if (mine === attempt && !disposed) restore();
    };
    const cancelStall = clock.after(COMMIT_STALLED_MS, () => {
      if (seenVersion === null || seenVersion === expectedVersion) guarded();
    });

    void backend
      .commit(next, expectedVersion)
      .then((landed) => {
        if (!landed) guarded();
      })
      .catch(guarded)
      .finally(cancelStall);
  }

  return {
    commit: (next, expectedVersion) => {
      void backend.commit(next, expectedVersion).catch(() => {});
    },
    commitOrRestore,
    quietFor: () => clock.now() - changedAt,
    dispose: () => {
      disposed = true;
      unsubscribe();
    },
  };
}
