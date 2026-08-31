import { describe, expect, it, vi } from 'vitest';

import type { Room } from '../core/life/room';
import type { LifeState } from '../core/life/state';

// Which snapshot pulls the lobby onto the board is glue, not rules: the
// predicate lives in room.ts and is tested there. What is worth exercising
// here is that onRoom obeys it — call the prototype method against a stand-in.
vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ commitRoom: vi.fn(), subscribeRoom: vi.fn() }));
vi.mock('../ui/fontReady', () => ({
  ensureGlyphs: () => Promise.resolve(),
  repaintText: vi.fn(),
}));

const { LifeLobbyScene } = await import('../scenes/LifeLobbyScene');
const { claimSeat, createRoom, startMatch } = await import('../core/life/room');

/** A stand-in for the parts of LifeLobbyScene that onRoom touches. */
function fakeScene() {
  return {
    room: createRoom(),
    clientId: 'cid-a',
    generation: 1,
    leaving: false,
    offline: true,
    render: vi.fn(),
    scene: { start: vi.fn() },
    onRoom: LifeLobbyScene.prototype['onRoom'],
  };
}

/** A match under way, opened from a single claimed seat. */
function playing(): Room {
  return startMatch(claimSeat(createRoom(), 0, 'cid-b', 'ボブ'));
}

describe('the lobby following the room', () => {
  it('opens the board while a match is being played', () => {
    const scene = fakeScene();

    scene.onRoom(playing());

    expect(scene.scene.start).toHaveBeenCalledWith('Life');
    expect(scene.leaving).toBe(true);
  });

  // A finished match sits in the document until someone presses リセット.
  // Following it would make the seat rows unreachable for everyone: every
  // visit to 人生ゲーム lands on somebody else's result panel instead of the
  // lobby, with no way to pick a player.
  it('stays put when the match in the document has finished', () => {
    const room = playing();
    const scene = fakeScene();

    scene.onRoom({ ...room, state: { ...(room.state as LifeState), finished: true } });

    expect(scene.scene.start).not.toHaveBeenCalled();
    expect(scene.leaving).toBe(false);
    // The seat rows and リセット are drawn by render, and they are the whole
    // point of staying: without this the lobby would sit on stale rows.
    expect(scene.render).toHaveBeenCalled();
  });

  it('stays put in the lobby', () => {
    const scene = fakeScene();

    scene.onRoom(createRoom());

    expect(scene.scene.start).not.toHaveBeenCalled();
    expect(scene.render).toHaveBeenCalled();
  });

  // A snapshot landing in the frame after スタート already queued the board.
  it('ignores a snapshot once the scene is leaving', () => {
    const scene = fakeScene();
    scene.leaving = true;

    scene.onRoom(playing());

    expect(scene.scene.start).not.toHaveBeenCalled();
    expect(scene.render).not.toHaveBeenCalled();
  });
});
