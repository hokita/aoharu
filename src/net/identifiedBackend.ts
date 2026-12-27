import type { RoomBackend } from './roomSession';

function asError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error(String(reason));
}

export function identifiedBackend(
  backend: RoomBackend,
  identify: () => Promise<string>,
  onUid: (uid: string) => void,
): RoomBackend {
  let signedIn = false;
  return {
    subscribe(onRoom, onError) {
      let stopped = false;
      let stopInner: (() => void) | null = null;
      identify().then(
        (uid) => {
          if (stopped) return;
          signedIn = true;
          onUid(uid);
          stopInner = backend.subscribe(onRoom, onError);
        },
        (reason: unknown) => {
          if (!stopped) onError(asError(reason));
        },
      );
      return () => {
        stopped = true;
        stopInner?.();
      };
    },
    commit: async (action, expectedVersion) =>
      signedIn ? backend.commit(action, expectedVersion) : false,
  };
}
