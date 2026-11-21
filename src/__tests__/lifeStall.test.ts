import { describe, expect, it, vi } from 'vitest';

import { STALL_MS, type TableState, tableStalled } from '../ui/lifeStall';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ commitRoom: vi.fn(), subscribeRoom: vi.fn() }));
vi.mock('../core/highScore', () => ({ saveBest: (_key: string, total: number) => total }));
vi.mock('../audio/player', () => ({
  playSfx: vi.fn(),
  startBgm: vi.fn(),
  stopBgm: vi.fn(),
  stopSfx: vi.fn(),
  unlockAudio: vi.fn(),
  audioReady: () => true,
}));
vi.mock('../ui/fontReady', () => ({
  ensureGlyphs: () => new Promise(() => {}),
  repaintText: vi.fn(),
}));

const { LifeScene } = await import('../scenes/LifeScene');
const { createLife } = await import('../core/life/state');
const { createRoom } = await import('../core/life/room');

function stalled(over: Partial<TableState> = {}): TableState {
  return {
    quietFor: STALL_MS + 1,
    animating: false,
    queued: 0,
    halted: false,
    waitingOnOther: true,
    ...over,
  };
}

describe('tableStalled', () => {
  it('reports a board that has been quiet past the threshold', () => {
    expect(tableStalled(stalled())).toBe(true);
  });

  it('holds its tongue until the threshold', () => {
    expect(tableStalled(stalled({ quietFor: 0 }))).toBe(false);
    expect(tableStalled(stalled({ quietFor: STALL_MS - 1 }))).toBe(false);
    expect(tableStalled(stalled({ quietFor: STALL_MS }))).toBe(true);
  });

  it('never calls a beat that is still playing a stall', () => {
    expect(tableStalled(stalled({ animating: true }))).toBe(false);
  });

  it('never calls a queued replay a stall', () => {
    expect(tableStalled(stalled({ queued: 2 }))).toBe(false);
  });

  it('leaves a halted board to its own error banner', () => {
    expect(tableStalled(stalled({ halted: true }))).toBe(false);
  });

  it('says nothing to the player whose turn it is', () => {
    expect(tableStalled(stalled({ waitingOnOther: false }))).toBe(false);
  });
});

function fakeStallScene(over: { halted?: boolean; quietFor?: number } = {}) {
  return {
    room: createRoom(),
    clientId: 'cid-a',
    state: createLife(['ひろ', 'さくら']),
    time: { now: over.quietFor ?? STALL_MS + 1 },
    roomChangedAt: 0,
    animating: false,
    pending: [],
    halted: over.halted ?? false,
    stalled: false,
    eventUi: { visible: false },
    renderTurn: vi.fn(),
    waitingOn: LifeScene.prototype['waitingOn'],
    refreshStall: LifeScene.prototype['refreshStall'],
  };
}

describe('refreshStall', () => {
  it('repaints the banner when the answer changes', () => {
    const scene = fakeStallScene();

    scene.refreshStall();

    expect(scene.stalled).toBe(true);
    expect(scene.renderTurn).toHaveBeenCalled();
  });

  it('repaints only on a change, not once a second forever', () => {
    const scene = fakeStallScene();

    scene.refreshStall();
    scene.refreshStall();

    expect(scene.renderTurn).toHaveBeenCalledTimes(1);
  });

  it('leaves a latched error banner alone when the stall clears under it', () => {
    const scene = fakeStallScene();
    scene.refreshStall();
    expect(scene.stalled).toBe(true);

    scene.halted = true;
    scene.refreshStall();

    expect(scene.stalled).toBe(false);
    expect(scene.renderTurn).toHaveBeenCalledTimes(1);
  });
});

function fakeRoomScene(stalled: boolean) {
  const room = {
    phase: 'playing' as const,
    seats: ['cid-a', 'cid-b', null, null],
    names: [null, null, null, null],
    owners: ['cid-a', 'cid-b'],
    state: createLife(['ひろ', 'さくら']),
    version: 7,
  };
  return {
    leaving: false,
    halted: false,
    generation: 1,
    rendered: true,
    clientId: 'cid-a',
    pending: [] as unknown[],
    room,
    state: createLife(['ひろ', 'さくら']),
    time: { now: 5000 },
    seenVersion: 7,
    roomChangedAt: 0,
    stalled,
    drain: vi.fn(),
    syncBgm: vi.fn(),
    renderTurn: vi.fn(),
    onRoom: LifeScene.prototype['onRoom'],
  };
}

describe('onRoom, when the room moves again under a stall', () => {
  it('repaints the banner itself rather than trusting the render paths', () => {
    const scene = fakeRoomScene(true);

    scene.onRoom({ ...scene.room, version: 8 });

    expect(scene.stalled).toBe(false);
    expect(scene.renderTurn).toHaveBeenCalled();
  });

  it('restarts the silence clock on a version that really moved', () => {
    const scene = fakeRoomScene(false);
    scene.time.now = 9000;

    scene.onRoom({ ...scene.room, version: 8 });

    expect(scene.seenVersion).toBe(8);
    expect(scene.roomChangedAt).toBe(9000);
  });

  it('leaves the clock alone on a redelivery of the same version', () => {
    const scene = fakeRoomScene(false);
    scene.time.now = 9000;

    scene.onRoom({ ...scene.room });

    expect(scene.roomChangedAt).toBe(0);
  });
});
