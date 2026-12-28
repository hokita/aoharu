import { describe, expect, it } from 'vitest';
import { type PresencePort, type StatusChange, trackPresence } from '../net/presence';

function fakePort(hold: Partial<Record<'bump' | 'arm' | 'write', Promise<void>>> = {}) {
  const log: string[] = [];
  let listener: ((up: boolean) => void) | null = null;
  let made = 0;
  let listening = false;
  const show = (change: StatusChange) => JSON.stringify(change);
  const port: PresencePort = {
    watchConnected: (onChange) => {
      listener = onChange;
      listening = true;
      return () => {
        listening = false;
      };
    },
    newConnectionId: () => {
      made += 1;
      return `conn${made}`;
    },
    bumpSeq: async () => {
      log.push('bump');
      await hold.bump;
    },
    armDisconnect: async (change) => {
      log.push(`arm ${show(change)}`);
      await hold.arm;
    },
    write: async (change) => {
      log.push(`write ${show(change)}`);
      if (change.present) await hold.write;
    },
  };
  return {
    port,
    log,
    connected: (up: boolean) => listener?.(up),
    listening: () => listening,
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function onlineAfter(log: string[]): string[] {
  const online = new Set<string>();
  for (const line of log) {
    if (!line.startsWith('write ')) continue;
    const change: StatusChange = JSON.parse(line.slice('write '.length));
    if (change.present) online.add(change.connection);
    else online.delete(change.connection);
  }
  return [...online];
}

function gate() {
  let open = () => {};
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

describe('trackPresence', () => {
  it('makes sure the status exists, then arms the cleanup, then announces the connection', async () => {
    const fake = fakePort();
    trackPresence(fake.port);

    fake.connected(true);
    await settle();

    expect(fake.log).toEqual([
      'bump',
      'arm {"connection":"conn1","present":false}',
      'write {"connection":"conn1","present":true}',
    ]);
  });

  it('writes nothing while the connection is down', async () => {
    const fake = fakePort();
    trackPresence(fake.port);

    fake.connected(false);
    await settle();

    expect(fake.log).toEqual([]);
  });

  it('adds a fresh connection after a reconnect', async () => {
    const fake = fakePort();
    trackPresence(fake.port);

    fake.connected(true);
    await settle();
    fake.connected(false);
    fake.connected(true);
    await settle();

    expect(fake.log.filter((line) => line.startsWith('write'))).toEqual([
      'write {"connection":"conn1","present":true}',
      'write {"connection":"conn2","present":true}',
    ]);
  });

  it('removes its connection and stops listening when stopped', async () => {
    const fake = fakePort();
    const stop = trackPresence(fake.port);
    fake.connected(true);
    await settle();
    fake.log.length = 0;

    stop();
    await settle();

    expect(fake.listening()).toBe(false);
    expect(fake.log).toEqual(['write {"connection":"conn1","present":false}']);
  });

  it('never announces a connection when the player left while the seq bump was pending', async () => {
    const bump = gate();
    const fake = fakePort({ bump: bump.opened });
    const stop = trackPresence(fake.port);
    fake.connected(true);
    await settle();

    stop();
    bump.open();
    await settle();

    expect(fake.log).toEqual(['bump']);
  });

  it('cleans up, and never announces, when the player left while arming was pending', async () => {
    const arm = gate();
    const fake = fakePort({ arm: arm.opened });
    const stop = trackPresence(fake.port);
    fake.connected(true);
    await settle();

    stop();
    arm.open();
    await settle();

    expect(fake.log).toEqual([
      'bump',
      'arm {"connection":"conn1","present":false}',
      'write {"connection":"conn1","present":false}',
    ]);
  });

  it('leaves nothing online when the transport dropped during the seq bump and came back', async () => {
    const bump = gate();
    const fake = fakePort({ bump: bump.opened });
    const stop = trackPresence(fake.port);
    fake.connected(true);
    fake.connected(false);
    fake.connected(true);
    bump.open();
    await settle();
    expect(onlineAfter(fake.log)).toEqual(['conn2']);

    stop();
    await settle();

    expect(onlineAfter(fake.log)).toEqual([]);
  });

  it('takes back a connection announced by a transport session that has since ended', async () => {
    const write = gate();
    const fake = fakePort({ write: write.opened });
    const stop = trackPresence(fake.port);
    fake.connected(true);
    await settle();
    fake.connected(false);
    fake.connected(true);
    write.open();
    await settle();
    expect(onlineAfter(fake.log)).toEqual(['conn2']);

    stop();
    await settle();

    expect(onlineAfter(fake.log)).toEqual([]);
  });

  it('keeps the disconnect cleanup armed for good, so a tab closed mid-removal is still covered', async () => {
    const fake = fakePort();
    const stop = trackPresence(fake.port);
    fake.connected(true);
    await settle();

    stop();
    await settle();

    expect(fake.log).not.toContain('cancel');
    expect(onlineAfter(fake.log)).toEqual([]);
  });

  it('writes nothing on stop when it never connected', async () => {
    const fake = fakePort();
    const stop = trackPresence(fake.port);

    stop();
    await settle();

    expect(fake.log).toEqual([]);
  });
});

describe('statusUpdate', () => {
  it('turns a change into one atomic update that also bumps seq', async () => {
    const { statusUpdate } = await import('../net/presence');
    const bump = { increment: 1 };

    expect(statusUpdate({ connection: 'c1', present: true }, bump)).toEqual({
      'connections/c1': true,
      seq: bump,
    });
    expect(statusUpdate({ connection: 'c1', present: false }, bump)).toEqual({
      'connections/c1': null,
      seq: bump,
    });
  });
});
