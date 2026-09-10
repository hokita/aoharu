// A room that goes unreadable hushes the music; a room that comes back has to
// bring it. `onRoom` is where the error latch clears, and it is the only place
// that runs on *every* snapshot — the render paths below it do not: a snapshot
// carrying another step of the turn already on screen takes `playTurn`'s
// `isSameTurn` branch, which never reaches `renderStage`. Hanging the resume
// off the stage repaint would leave a recovered board silent until whoever
// holds the popup finally closes it.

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
// Never resolves, so the glyph callback — which touches half the scene — is
// out of the way. What it repaints is exercised where the text is.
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

/** A stand-in for the parts of LifeScene that onRoom's renderable path uses. */
function fakeRoomScene(halted: boolean) {
  return {
    leaving: false,
    halted,
    generation: 1,
    // Past the first snapshot, so onRoom queues rather than rendering all.
    rendered: true,
    pending: [] as LifeState[],
    room: playingRoom(createLife(['ひろ'])),
    state: null as LifeState | null,
    drain: vi.fn(),
    syncBgm: vi.fn(),
    // onRoom restarts the silence clock `ui/lifeStall` measures against on
    // every snapshot that really moves the room, so the stand-in needs the
    // scene clock it reads and the two fields it writes.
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

  // Only on the recovery. Left unconditional, this would swap the theme the
  // instant a stage-closing snapshot arrived — ahead of the fanfare and the
  // splash, rather than under the fade where renderStage puts it.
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
