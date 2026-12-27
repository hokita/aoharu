import { describe, expect, it, vi } from 'vitest';
import { uidSource } from '../auth';

describe('uidSource', () => {
  it('signs in once across two calls and returns the uid', async () => {
    const signIn = vi.fn(async () => 'uid-1');
    const currentUid = uidSource(signIn);

    expect(await currentUid()).toBe('uid-1');
    expect(await currentUid()).toBe('uid-1');
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it('shares one sign-in between concurrent callers', async () => {
    const signIn = vi.fn(async () => 'uid-1');
    const currentUid = uidSource(signIn);

    await Promise.all([currentUid(), currentUid()]);

    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it('retries after a failed sign-in', async () => {
    const signIn = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('auth/network-request-failed'))
      .mockResolvedValueOnce('uid-2');
    const currentUid = uidSource(signIn);

    await expect(currentUid()).rejects.toThrow('auth/network-request-failed');
    expect(await currentUid()).toBe('uid-2');
  });
});
