export interface StatusChange {
  connection: string;
  present: boolean;
}

export interface PresencePort {
  watchConnected(onChange: (up: boolean) => void): () => void;
  newConnectionId(): string;
  bumpSeq(): Promise<void>;
  armDisconnect(change: StatusChange): Promise<void>;
  cancelDisconnect(): Promise<void>;
  write(change: StatusChange): Promise<void>;
}

export function statusUpdate(change: StatusChange, bump: object): Record<string, unknown> {
  return { [`connections/${change.connection}`]: change.present ? true : null, seq: bump };
}

interface Tracker {
  port: PresencePort;
  held: Set<string>;
  stopped: boolean;
}

async function connect(tracker: Tracker, connection: string, live: () => boolean): Promise<void> {
  const { port, held } = tracker;
  await port.bumpSeq();
  if (!live()) return;
  held.add(connection);
  await port.armDisconnect({ connection, present: false });
  if (live()) await port.write({ connection, present: true });
  if (live() || tracker.stopped) return;
  held.delete(connection);
  await port.write({ connection, present: false });
}

async function releaseAll(tracker: Tracker, setups: Promise<void>[]): Promise<void> {
  await Promise.allSettled(setups);
  if (tracker.held.size === 0) return;
  await tracker.port.cancelDisconnect();
  for (const connection of tracker.held) {
    await tracker.port.write({ connection, present: false });
  }
  tracker.held.clear();
}

export function trackPresence(port: PresencePort): () => void {
  const tracker: Tracker = { port, held: new Set(), stopped: false };
  const setups = new Set<Promise<void>>();
  let session = 0;
  const unwatch = port.watchConnected((up) => {
    session += 1;
    if (!up || tracker.stopped) return;
    const mine = session;
    const setup = connect(
      tracker,
      port.newConnectionId(),
      () => !tracker.stopped && session === mine,
    );
    setups.add(setup);
    void setup.finally(() => setups.delete(setup));
  });
  return () => {
    tracker.stopped = true;
    unwatch();
    void releaseAll(tracker, [...setups]);
  };
}

export interface PresenceSession {
  enter(): void;
  leave(): void;
}

export function presenceSession(start: () => Promise<() => void>): PresenceSession {
  let running: Promise<(() => void) | null> | null = null;
  return {
    enter() {
      if (running !== null) return;
      const attempt: Promise<(() => void) | null> = start().catch(() => {
        if (running === attempt) running = null;
        return null;
      });
      running = attempt;
    },
    leave() {
      const current = running;
      running = null;
      void current?.then((stop) => stop?.());
    },
  };
}
