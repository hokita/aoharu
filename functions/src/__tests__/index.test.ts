import { describe, expect, it, vi } from 'vitest';

const info = vi.hoisted(() => vi.fn());

vi.mock('firebase-functions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase-functions')>();
  return { ...actual, logger: { ...actual.logger, info } };
});

describe('function startup', () => {
  it('logs the running Node version once, so production can prove it', async () => {
    await import('../index');
    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith('runtime', { node: process.version });
  });
});
