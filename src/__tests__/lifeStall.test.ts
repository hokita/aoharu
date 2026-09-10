import { describe, expect, it } from 'vitest';

import { STALL_MS, type TableState, tableStalled } from '../ui/lifeStall';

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
