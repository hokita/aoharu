import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Room } from '../core/life/room';
import { createLife, type LifeState } from '../core/life/state';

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

function playingRoom(state: LifeState): Room {
  return {
    phase: 'playing',
    seats: ['cid-a', null, null, null],
    names: [null, null, null, null],
    owners: ['cid-a'],
    state,
    version: 1,
  };
}

function fakeRoomScene(halted: boolean) {
  return {
    leaving: false,
    halted,
    generation: 1,
    rendered: true,
    pending: [] as LifeState[],
    room: playingRoom(createLife(['ひろ'])),
    state: null as LifeState | null,
    drain: vi.fn(),
    syncBgm: vi.fn(),
    time: { now: 0 },
    seenVersion: -1,
    roomChangedAt: 0,
    stalled: false,
    onRoom: LifeScene.prototype['onRoom'],
  };
}

describe('onRoom, on the snapshot that clears the error latch', () => {
  let state: LifeState;

  beforeEach(() => {
    state = { ...createLife(['ひろ']), stage: 3 };
  });

  it('puts the tune back on, at the stage the recovered room is on', () => {
    const scene = fakeRoomScene(true);

    scene.onRoom(playingRoom(state));

    expect(scene.halted).toBe(false);
    expect(scene.syncBgm).toHaveBeenCalledWith(3);
  });

  it('leaves an ordinary snapshot to the stage repaint', () => {
    const scene = fakeRoomScene(false);

    scene.onRoom(playingRoom(state));

    expect(scene.syncBgm).not.toHaveBeenCalled();
  });

  it('still queues the snapshot it recovered on', () => {
    const scene = fakeRoomScene(true);

    scene.onRoom(playingRoom(state));

    expect(scene.pending).toHaveLength(1);
    expect(scene.drain).toHaveBeenCalled();
  });
});
