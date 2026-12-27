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

export function trackPresence(port: PresencePort): () => void {
  let connection: string | null = null;
  const unwatch = port.watchConnected((up) => {
    if (!up) return;
    const id = port.newConnectionId();
    connection = id;
    void port
      .bumpSeq()
      .then(() => port.armDisconnect({ connection: id, present: false }))
      .then(() => port.write({ connection: id, present: true }));
  });
  return () => {
    unwatch();
    if (connection === null) return;
    const id = connection;
    void port.cancelDisconnect().then(() => port.write({ connection: id, present: false }));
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
