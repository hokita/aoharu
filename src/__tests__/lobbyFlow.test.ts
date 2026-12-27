import { describe, expect, it, vi } from 'vitest';
import { LobbyFlow, type LobbyFlowParts } from '../ui/life/lobbyFlow';
import { SceneVisit } from '../ui/sceneVisit';

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function setup(over: Partial<LobbyFlowParts> = {}) {
  const parts: LobbyFlowParts = {
    createRoom: vi.fn(() => Promise.resolve('NEW234')),
    promptCode: vi.fn(() => Promise.resolve<string | null>('abc234')),
    open: vi.fn(),
    notice: vi.fn(),
    ...over,
  };
  const visit = new SceneVisit();
  visit.begin();
  return { parts, visit, flow: new LobbyFlow(visit, parts) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('LobbyFlow', () => {
  it('opens the room the server created', async () => {
    const { parts, flow } = setup();

    await flow.createRoom();

    expect(parts.open).toHaveBeenCalledWith('NEW234');
  });

  it('drops a create that finishes after the player left and came back', async () => {
    const pending = deferred<string>();
    const { parts, visit, flow } = setup({ createRoom: () => pending.promise });

    const creating = flow.createRoom();
    visit.end();
    visit.begin();
    pending.resolve('OLD234');
    await creating;

    expect(parts.open).not.toHaveBeenCalled();
    expect(parts.notice).not.toHaveBeenCalled();
  });

  it('drops the failure notice of a create from an earlier visit', async () => {
    const pending = deferred<string>();
    const { parts, visit, flow } = setup({ createRoom: () => pending.promise });

    const creating = flow.createRoom();
    visit.end();
    visit.begin();
    pending.reject(new Error('unavailable'));
    await creating;

    expect(parts.notice).not.toHaveBeenCalled();
  });

  it('says so when a create fails during this visit', async () => {
    const { parts, flow } = setup({ createRoom: () => Promise.reject(new Error('unavailable')) });

    await flow.createRoom();

    expect(parts.notice).toHaveBeenCalledWith('へやをつくれませんでした');
    expect(parts.open).not.toHaveBeenCalled();
  });

  it('opens a typed code, and rejects one that cannot be a room', async () => {
    const good = setup();
    const bad = setup({ promptCode: () => Promise.resolve('nope') });

    await good.flow.enterCode();
    await bad.flow.enterCode();

    expect(good.parts.open).toHaveBeenCalledWith('ABC234');
    expect(bad.parts.notice).toHaveBeenCalledWith('コードがちがいます');
    expect(bad.parts.open).not.toHaveBeenCalled();
  });

  it('drops a code typed into a prompt from an earlier visit', async () => {
    const pending = deferred<string | null>();
    const { parts, visit, flow } = setup({ promptCode: () => pending.promise });

    const entering = flow.enterCode();
    visit.end();
    visit.begin();
    pending.resolve('ABC234');
    await entering;

    expect(parts.open).not.toHaveBeenCalled();
  });

  it('aborts the open code prompt when the visit ends', () => {
    const signals: AbortSignal[] = [];
    const { visit, flow } = setup({
      promptCode: (signal) => {
        signals.push(signal);
        return new Promise(() => {});
      },
    });

    void flow.enterCode();
    visit.end();

    expect(signals[0]?.aborted).toBe(true);
  });

  it('hands over a result only while the visit that asked is still on screen', async () => {
    const pending = deferred<string>();
    const { visit, flow } = setup();
    const onValue = vi.fn();

    flow.whileHere(pending.promise, onValue, vi.fn());
    visit.end();
    visit.begin();
    pending.resolve('uid-a');
    await settle();

    expect(onValue).not.toHaveBeenCalled();
  });

  it('opens at most one room per visit', async () => {
    const { parts, flow } = setup();

    await Promise.all([flow.createRoom(), flow.enterCode()]);

    expect(parts.open).toHaveBeenCalledTimes(1);
  });
});
