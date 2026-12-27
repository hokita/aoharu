import { describe, expect, it, vi } from 'vitest';

import { createTable } from '../ui/life/table/lifeTable';
import { RoomFeed } from '../ui/life/table/roomFeed';
import { TableScreen } from '../ui/life/table/tableScreen';
import { STALL_MS, type TableState, tableStalled } from '../ui/lifeStall';
import { idleFeed, idleScreen } from './support/fakeTable';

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

const { createLife } = await import('../core/life/state');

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
  const table = {
    ...createTable(),
    clientId: 'cid-a',
    state: createLife(['ひろ', 'さくら']),
    halted: over.halted ?? false,
  };
  const header = { showStage: vi.fn(), showTurn: vi.fn() };
  const screen = new TableScreen(table, {
    ...idleScreen(),
    header,
    session: { quietFor: () => over.quietFor ?? STALL_MS + 1 },
  });
  return { table, header, screen };
}

describe('refreshStall', () => {
  it('repaints the banner when the answer changes', () => {
    const scene = fakeStallScene();

    scene.screen.refreshStall();

    expect(scene.table.stalled).toBe(true);
    expect(scene.header.showTurn).toHaveBeenCalled();
  });

  it('repaints only on a change, not once a second forever', () => {
    const scene = fakeStallScene();

    scene.screen.refreshStall();
    scene.screen.refreshStall();

    expect(scene.header.showTurn).toHaveBeenCalledTimes(1);
  });

  it('leaves a latched error banner alone when the stall clears under it', () => {
    const scene = fakeStallScene();
    scene.screen.refreshStall();
    expect(scene.table.stalled).toBe(true);

    scene.table.halted = true;
    scene.screen.refreshStall();

    expect(scene.table.stalled).toBe(false);
    expect(scene.header.showTurn).toHaveBeenCalledTimes(1);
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
  const table = {
    ...createTable(),
    rendered: true,
    clientId: 'cid-a',
    room,
    state: createLife(['ひろ', 'さくら']),
    stalled,
  };
  const parts = idleFeed();
  return { table, room, renderTurn: parts.screen.renderTurn, feed: new RoomFeed(table, parts) };
}

describe('onRoom, when the room moves again under a stall', () => {
  it('repaints the banner itself rather than trusting the render paths', () => {
    const scene = fakeRoomScene(true);

    scene.feed.onRoom({ ...scene.room, version: 8 }, true);

    expect(scene.table.stalled).toBe(false);
    expect(scene.renderTurn).toHaveBeenCalled();
  });

  it('keeps the banner on a redelivery of the same version', () => {
    const scene = fakeRoomScene(true);

    scene.feed.onRoom({ ...scene.room }, false);

    expect(scene.table.stalled).toBe(true);
    expect(scene.renderTurn).not.toHaveBeenCalled();
  });
});
