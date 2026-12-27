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

async function connect(
  port: PresencePort,
  connection: string,
  stopped: () => boolean,
): Promise<string | null> {
  await port.bumpSeq();
  if (stopped()) return null;
  await port.armDisconnect({ connection, present: false });
  if (stopped()) return connection;
  await port.write({ connection, present: true });
  return connection;
}

async function disconnect(port: PresencePort, setup: Promise<string | null>): Promise<void> {
  const connection = await setup;
  if (connection === null) return;
  await port.cancelDisconnect();
  await port.write({ connection, present: false });
}

export function trackPresence(port: PresencePort): () => void {
  let stopped = false;
  let setup: Promise<string | null> = Promise.resolve(null);
  const unwatch = port.watchConnected((up) => {
    if (!up || stopped) return;
    setup = connect(port, port.newConnectionId(), () => stopped);
  });
  return () => {
    stopped = true;
    unwatch();
    void disconnect(port, setup);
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
