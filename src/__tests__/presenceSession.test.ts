import { describe, expect, it } from 'vitest';
import { presenceSession } from '../net/presence';

function deferredStart() {
  const log: string[] = [];
  const pending: Array<{ resolve(stop: () => void): void; reject(error: Error): void }> = [];
  const start = () =>
    new Promise<() => void>((resolve, reject) => {
      log.push('start');
      pending.push({ resolve, reject });
    });
  const finish = (index: number) => pending[index]?.resolve(() => log.push(`stop ${index}`));
  const fail = (index: number) => pending[index]?.reject(new Error('signed out'));
  return { start, log, finish, fail };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('presenceSession', () => {
  it('starts once however many Life scenes enter', async () => {
    const fake = deferredStart();
    const session = presenceSession(fake.start);

    session.enter();
    session.enter();
    fake.finish(0);
    session.enter();
    await settle();

    expect(fake.log).toEqual(['start']);
  });

  it('stops the running presence on leave', async () => {
    const fake = deferredStart();
    const session = presenceSession(fake.start);
    session.enter();
    fake.finish(0);
    await settle();

    session.leave();
    await settle();

    expect(fake.log).toEqual(['start', 'stop 0']);
  });

  it('stops a presence that finishes starting after the player already left', async () => {
    const fake = deferredStart();
    const session = presenceSession(fake.start);
    session.enter();

    session.leave();
    fake.finish(0);
    await settle();

    expect(fake.log).toEqual(['start', 'stop 0']);
  });

  it('starts afresh when the player comes back after leaving', async () => {
    const fake = deferredStart();
    const session = presenceSession(fake.start);
    session.enter();
    session.leave();
    session.enter();
    fake.finish(0);
    fake.finish(1);
    await settle();

    expect(fake.log).toEqual(['start', 'start', 'stop 0']);
  });

  it('retries on the next enter when starting failed', async () => {
    const fake = deferredStart();
    const session = presenceSession(fake.start);
    session.enter();
    fake.fail(0);
    await settle();

    session.enter();

    expect(fake.log).toEqual(['start', 'start']);
  });

  it('does nothing on leave when never entered', async () => {
    const fake = deferredStart();

    presenceSession(fake.start).leave();
    await settle();

    expect(fake.log).toEqual([]);
  });
});
