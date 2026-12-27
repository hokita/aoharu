import { claimSeat, createRoom } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { identifiedBackend } from '../net/identifiedBackend';
import { createRoomSession } from '../net/roomSession';
import { fakeBackend, fakeClock, settle } from './support/fakeRoomBackend';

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

  it('refuses to commit before sign-in finishes', async () => {
    const inner = fakeBackend();
    const landed = await identifiedBackend(inner, deferredUid().identify, vi.fn()).commit(
      createRoom(),
      0,
    );

    expect(landed).toBe(false);
    expect(inner.commit).not.toHaveBeenCalled();
  });

  it('commits through the inner backend once signed in', async () => {
    const inner = fakeBackend();
    const uid = deferredUid();
    const backend = identifiedBackend(inner, uid.identify, vi.fn());
    backend.subscribe(vi.fn(), vi.fn());
    uid.resolve('uid-a');
    await settle();
    const room = createRoom();

    void backend.commit(room, 3);

    expect(inner.commit).toHaveBeenCalledWith(room, 3);
  });

  it('claims a seat only once sign-in gave the player a uid', async () => {
    const inner = fakeBackend();
    const uid = deferredUid();
    let clientId = '';
    const rooms = identifiedBackend(inner, uid.identify, (signedIn) => {
      clientId = signedIn;
    });
    const session = createRoomSession(rooms, fakeClock(), { onRoom: vi.fn(), onError: vi.fn() });
    const tapSeat = () => session.commit(claimSeat(createRoom(), 0, clientId, 'あお'), 0);

    tapSeat();
    expect(inner.commit).not.toHaveBeenCalled();

    uid.resolve('uid-a');
    await settle();
    tapSeat();
    expect(inner.commit).toHaveBeenCalledTimes(1);
    expect(inner.commit.mock.calls[0][0].seats[0]).toBe('uid-a');
  });
});
