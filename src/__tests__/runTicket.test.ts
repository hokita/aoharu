import { describe, expect, it, vi } from 'vitest';

import { runTicket } from '../core/runTicket';

describe('runTicket', () => {
  it('requests a token as soon as the run is readied, before anyone asks for it', () => {
    const start = vi.fn(() => new Promise<string>(() => {}));
    const ticket = runTicket(start);

    ticket.next();

    expect(start).toHaveBeenCalledTimes(1);
  });

  it('hands out the token of the latest readied run, even when it arrives late', async () => {
    let resolveSecond: (id: string) => void = () => {};
    const start = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce('first')
      .mockImplementationOnce(() => new Promise((resolve) => (resolveSecond = resolve)));
    const ticket = runTicket(start);

    ticket.next();
    ticket.next();
    const pending = ticket.current();
    resolveSecond('second');

    expect(await pending).toBe('second');
  });

  it('keeps a failed request from surfacing until the run asks for its token', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const ticket = runTicket(() => Promise.reject(new Error('offline')));

    ticket.next();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(unhandled).not.toHaveBeenCalled();
    process.off('unhandledRejection', unhandled);
    await expect(ticket.current()).rejects.toThrow('offline');
  });

  it('refuses a token for a run that was never readied', async () => {
    const ticket = runTicket(() => Promise.resolve('never'));

    await expect(ticket.current()).rejects.toThrow('no run readied');
  });
});
