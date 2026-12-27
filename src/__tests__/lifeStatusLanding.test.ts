import type { LifeState, TurnLog } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { played, splashSpy } from './support/fakePlayback';
import { fakeErrorScene, fakeRevealScene, stateAt, turnAt } from './support/lifeStatusFixtures';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ roomBackend: { subscribe: vi.fn(), commit: vi.fn() } }));
vi.mock('../core/highScore', () => ({ saveBest: (_key: string, total: number) => total }));
vi.mock('../audio/player', () => ({
  playSfx: vi.fn(),
  startBgm: vi.fn(),
  stopBgm: vi.fn(),
  stopSfx: vi.fn(),
  unlockAudio: vi.fn(),
  audioReady: () => true,
}));

describe('reveal, on a カードマス landing', () => {
  it('plays the draw splash naming the card, instead of finishing silently', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    const log: TurnLog = { ...turnAt(0), event: null, bought: 'boots' };
    const state: LifeState = { ...stateAt(0), last: log };

    played(scene, { splash }).reveal(log, state, vi.fn());

    expect(splash.play).toHaveBeenCalledWith('カードをひいた\nスピードくつ', expect.any(Function));
    expect(scene.finishTurn).not.toHaveBeenCalled();
  });

  it('closes the カード panel and ステータス before playing the draw splash', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    scene.handUi.setVisible(true);
    scene.statusUi.setVisible(true);
    const log: TurnLog = { ...turnAt(0), event: null, bought: 'boots' };
    const state: LifeState = { ...stateAt(0), last: log };

    played(scene, { splash }).reveal(log, state, vi.fn());

    expect(scene.handUi.visible).toBe(false);
    expect(scene.statusUi.visible).toBe(false);
  });

  it('finishes silently, without an empty splash, when bought names no known card', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    const log: TurnLog = { ...turnAt(0), event: null, bought: 'ninja' };
    const state: LifeState = { ...stateAt(0), last: log };
    const done = vi.fn();

    expect(() => played(scene, { splash }).reveal(log, state, done)).not.toThrow();

    expect(splash.play).not.toHaveBeenCalled();
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });
});

describe('reveal, on a walk that collected a salary', () => {
  const paidTurn = (over: Partial<TurnLog> = {}): TurnLog => ({
    ...turnAt(0),
    paid: 120,
    ...over,
  });

  it('holds the salary splash before opening the landing popup', () => {
    const order: string[] = [];
    const splash = splashSpy({
      hold: vi.fn((text: string, resume: (halted: boolean) => void) => {
        order.push(`splash:${text}`);
        resume(false);
      }),
    });
    const scene = fakeRevealScene('cid-a');
    scene.renderEventContent.mockImplementation(() => order.push('popup'));
    const log = paidTurn();

    played(scene, { splash }).reveal(log, { ...stateAt(0), last: log }, vi.fn());

    expect(order).toEqual(['splash:ひろに\nきゅうりょう\nお金 +120', 'popup']);
    expect(scene.eventUi.visible).toBe(true);
  });

  it('plays the salary even when the landing itself deals nothing', () => {
    const splash = splashSpy({
      hold: vi.fn((_text: string, resume: (halted: boolean) => void) => resume(false)),
    });
    const scene = fakeRevealScene('cid-a');
    const log = paidTurn({ event: null, step: 2 });
    const done = vi.fn();

    played(scene, { splash }).reveal(log, { ...stateAt(2), last: log }, done);

    expect(splash.hold).toHaveBeenCalled();
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('closes the カード panel and ステータス before the salary splash', () => {
    const splash = splashSpy({ hold: vi.fn() });
    const scene = fakeRevealScene('cid-a');
    scene.handUi.setVisible(true);
    scene.statusUi.setVisible(true);
    const log = paidTurn();

    played(scene, { splash }).reveal(log, { ...stateAt(0), last: log }, vi.fn());

    expect(scene.handUi.visible).toBe(false);
    expect(scene.statusUi.visible).toBe(false);
  });

  it('drains the queue without opening the popup when halted mid-splash', () => {
    const splash = splashSpy({
      hold: vi.fn((_text: string, resume: (halted: boolean) => void) => resume(true)),
    });
    const scene = fakeRevealScene('cid-a');
    const log = paidTurn();
    const done = vi.fn();

    played(scene, { splash }).reveal(log, { ...stateAt(0), last: log }, done);

    expect(scene.renderEventContent).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('leaves a walk that collected nothing untouched', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    const log = turnAt(0);

    played(scene, { splash }).reveal(log, stateAt(0), vi.fn());

    expect(splash.hold).not.toHaveBeenCalled();
    expect(scene.eventUi.visible).toBe(true);
  });
});

describe('onError, with an event popup open', () => {
  it('hides an open event popup', () => {
    const scene = fakeErrorScene('cid-c');
    scene.eventUi.visible = true;

    scene.feed.onError();

    expect(scene.eventUi.visible).toBe(false);
  });

  it('takes とじる away from the thrower', () => {
    const scene = fakeErrorScene('cid-a');
    scene.eventUi.visible = true;
    scene.nextButton.setVisible(true).setInteractive();

    scene.feed.onError();

    expect(scene.nextButton.interactive).toBe(false);
  });

  it('brings ステータス back for a player frozen under the popup', () => {
    const scene = fakeErrorScene('cid-c');
    scene.eventUi.visible = true;
    scene.statusButton.disableInteractive();

    scene.feed.onError();

    expect(scene.statusButton.interactive).toBe(true);
  });

  it('still latches halted and disables ルーレット', () => {
    const scene = fakeErrorScene('cid-a');
    scene.eventUi.visible = true;

    scene.feed.onError();

    expect(scene.halted).toBe(true);
    expect(scene.spin.mode).toBe('disabled');
  });
});

describe('advanceEvent, under a latched error', () => {
  it('refuses to write against a room this device has latched as untrusted', () => {
    const scene = fakeErrorScene('cid-a');
    scene.halted = true;

    scene.actions.advanceEvent();

    expect(scene.backend.commit).not.toHaveBeenCalled();
  });

  it('still writes the advance on the ordinary path', () => {
    const scene = fakeErrorScene('cid-a');

    scene.actions.advanceEvent();

    expect(scene.backend.commit).toHaveBeenCalledTimes(1);
    expect(scene.nextButton.interactive).toBe(false);
  });
});
