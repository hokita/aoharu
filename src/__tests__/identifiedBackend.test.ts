import { describe, expect, it, vi } from 'vitest';
import { createRoom } from '../core/life/room';
import { identifiedBackend } from '../net/identifiedBackend';
import { fakeBackend, settle } from './support/fakeRoomBackend';

function deferredUid() {
  let resolve: (uid: string) => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<string>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { identify: () => promise, resolve, reject };
}

describe('identifiedBackend', () => {
  it('subscribes only after sign-in and hands the uid over first', async () => {
    const inner = fakeBackend();
    const uid = deferredUid();
    const onUid = vi.fn();
    const onRoom = vi.fn();
    identifiedBackend(inner, uid.identify, onUid).subscribe(onRoom, vi.fn());

    await settle();
    expect(inner.subscribe).not.toHaveBeenCalled();

    uid.resolve('uid-a');
    await settle();
    expect(onUid).toHaveBeenCalledWith('uid-a');
    inner.push(createRoom());
    expect(onRoom).toHaveBeenCalledWith(createRoom());
  });

  it('reports a failed sign-in as a backend error', async () => {
    const uid = deferredUid();
    const onError = vi.fn();
    identifiedBackend(fakeBackend(), uid.identify, vi.fn()).subscribe(vi.fn(), onError);

    uid.reject(new Error('auth/admin-restricted-operation'));
    await settle();

    expect(onError).toHaveBeenCalledWith(new Error('auth/admin-restricted-operation'));
  });

  it('never subscribes when unsubscribed before sign-in finishes', async () => {
    const inner = fakeBackend();
    const uid = deferredUid();
    const onUid = vi.fn();
    const unsubscribe = identifiedBackend(inner, uid.identify, onUid).subscribe(vi.fn(), vi.fn());

    unsubscribe();
    uid.resolve('uid-a');
    await settle();

    expect(onUid).not.toHaveBeenCalled();
    expect(inner.subscribe).not.toHaveBeenCalled();
  });

  it('stays quiet about a failed sign-in after unsubscribing', async () => {
    const uid = deferredUid();
    const onError = vi.fn();
    const unsubscribe = identifiedBackend(fakeBackend(), uid.identify, vi.fn()).subscribe(
      vi.fn(),
      onError,
    );

    unsubscribe();
    uid.reject(new Error('auth/network-request-failed'));
    await settle();

    expect(onError).not.toHaveBeenCalled();
  });

  it('stops the inner subscription on unsubscribe', async () => {
    const inner = fakeBackend();
    const uid = deferredUid();
    const unsubscribe = identifiedBackend(inner, uid.identify, vi.fn()).subscribe(vi.fn(), vi.fn());
    uid.resolve('uid-a');
    await settle();

    unsubscribe();

    expect(inner.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('commits through the inner backend', async () => {
    const inner = fakeBackend();
    const room = createRoom();
    identifiedBackend(inner, deferredUid().identify, vi.fn()).commit(room, 3);

    expect(inner.commit).toHaveBeenCalledWith(room, 3);
  });
});
