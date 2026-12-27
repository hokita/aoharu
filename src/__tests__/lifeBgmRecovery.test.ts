import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Room } from '../core/life/room';
import { createLife, type LifeState } from '../core/life/state';
import { createTable } from '../ui/life/table/lifeTable';
import { RoomFeed } from '../ui/life/table/roomFeed';
import { idleFeed } from './support/fakeTable';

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
vi.mock('../ui/fontReady', () => ({
  ensureGlyphs: () => new Promise(() => {}),
  repaintText: vi.fn(),
}));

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
  const table = {
    ...createTable(),
    halted,
    rendered: true,
    room: playingRoom(createLife(['ひろ'])),
  };
  const parts = idleFeed();
  return { table, ...parts, feed: new RoomFeed(table, parts) };
}

describe('onRoom, on the snapshot that clears the error latch', () => {
  let state: LifeState;

  beforeEach(() => {
    state = { ...createLife(['ひろ']), stage: 3 };
  });

  it('puts the tune back on, at the stage the recovered room is on', () => {
    const scene = fakeRoomScene(true);

    scene.feed.onRoom(playingRoom(state), true);

    expect(scene.table.halted).toBe(false);
    expect(scene.audio.sync).toHaveBeenCalledWith(3);
  });

  it('leaves an ordinary snapshot to the stage repaint', () => {
    const scene = fakeRoomScene(false);

    scene.feed.onRoom(playingRoom(state), true);

    expect(scene.audio.sync).not.toHaveBeenCalled();
  });

  it('still queues the snapshot it recovered on', () => {
    const scene = fakeRoomScene(true);

    scene.feed.onRoom(playingRoom(state), true);

    expect(scene.playback.playTurn).toHaveBeenCalledWith(state, expect.any(Function));
  });
});
