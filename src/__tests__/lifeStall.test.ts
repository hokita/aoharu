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

/** A board waiting on somebody else, long past the threshold. */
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

  // A walk, a die throw or a splash is the board working, not the board
  // stuck — and none of them writes, so the room is quiet throughout.
  it('never calls a beat that is still playing a stall', () => {
    expect(tableStalled(stalled({ animating: true }))).toBe(false);
  });

  // Same reason one step on: `pending` is snapshots waiting their turn to
  // animate, so the board has work in hand even while nothing writes.
  it('never calls a queued replay a stall', () => {
    expect(tableStalled(stalled({ queued: 2 }))).toBe(false);
  });

  // showRoomError and onError put their own line on the banner and mean it;
  // a stall notice over the top would replace a true explanation with a
  // vaguer one.
  it('leaves a halted board to its own error banner', () => {
    expect(tableStalled(stalled({ halted: true }))).toBe(false);
  });

  // The turn player is not waiting on anyone — they are the one everybody
  // else is waiting on, and telling them the table is stalled says nothing
  // they can act on.
  it('says nothing to the player whose turn it is', () => {
    expect(tableStalled(stalled({ waitingOnOther: false }))).toBe(false);
  });
});

/** A stand-in for the parts of LifeScene that refreshStall reads. */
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

  // Regression pin. showRoomError and onError write the banner themselves
  // (エラー / せつぞくできません) and latch `halted` with no snapshot coming
  // to clear it. renderTurn has no halted case, so a stall flag clearing
  // underneath a latched error used to repaint an ordinary turn line over
  // it — leaving a board whose controls are all dead looking, once again,
  // like nothing was wrong.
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
