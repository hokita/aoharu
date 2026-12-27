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
    pending: vi.fn(),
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

describe('LobbyFlow.createRoom while a create is pending', () => {
  it('makes one room however often へやをつくる is tapped before the first answers', async () => {
    const pending = deferred<string>();
    const createRoom = vi.fn(() => pending.promise);
    const { parts, flow } = setup({ createRoom });

    const first = flow.createRoom();
    for (let tap = 0; tap < 4; tap++) void flow.createRoom();
    pending.resolve('ONE234');
    await first;

    expect(createRoom).toHaveBeenCalledTimes(1);
    expect(parts.open).toHaveBeenCalledTimes(1);
  });

  it('lets the player try again after a create failed', async () => {
    const createRoom = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce('TWO234');
    const { parts, flow } = setup({ createRoom });

    await flow.createRoom();
    await flow.createRoom();

    expect(createRoom).toHaveBeenCalledTimes(2);
    expect(parts.open).toHaveBeenCalledWith('TWO234');
  });

  it('shows progress until the create answers', async () => {
    const pending = deferred<string>();
    const { parts, flow } = setup({ createRoom: () => pending.promise });

    const creating = flow.createRoom();
    expect(parts.pending).toHaveBeenLastCalledWith(true);
    pending.resolve('ONE234');
    await creating;

    expect(parts.pending).toHaveBeenLastCalledWith(false);
  });

  it('leaves a lobby the player already left alone when the create answers', async () => {
    const pending = deferred<string>();
    const { parts, visit, flow } = setup({ createRoom: () => pending.promise });

    const creating = flow.createRoom();
    visit.end();
    pending.resolve('OLD234');
    await creating;

    expect(parts.pending).toHaveBeenCalledTimes(1);
  });

  it('takes a new create once the player came back after leaving mid-create', async () => {
    const pending = deferred<string>();
    const createRoom = vi.fn(() => pending.promise);
    const { visit, flow } = setup({ createRoom });

    const first = flow.createRoom();
    visit.end();
    pending.resolve('OLD234');
    await first;
    visit.begin();
    await flow.createRoom();

    expect(createRoom).toHaveBeenCalledTimes(2);
  });

  it("takes a create on a new visit even while the old visit's create is still pending", async () => {
    const pending = deferred<string>();
    const createRoom = vi.fn(() => pending.promise);
    const { visit, flow } = setup({ createRoom });

    void flow.createRoom();
    visit.end();
    visit.begin();
    void flow.createRoom();

    expect(createRoom).toHaveBeenCalledTimes(2);
  });
});
