import { describe, expect, it, vi } from 'vitest';
import { RESYNC_TEXT } from '../ui/life/lobbySeat';
import { createTable, type LifeTable } from '../ui/life/table/lifeTable';
import { RoomFeed } from '../ui/life/table/roomFeed';
import { idleFeed } from './support/fakeTable';
import { player, room, stateOf } from './support/lifeBuilders';

vi.mock('../ui/fontReady', () => ({ ensureGlyphs: () => Promise.resolve() }));

function seated(): LifeTable {
  const state = stateOf(player('ひろ'), player('さくら'));
  return {
    ...createTable(),
    room: {
      ...room([
        [0, 'cid-a'],
        [2, 'cid-c'],
      ]),
      state,
    },
    clientId: 'cid-a',
    state,
    rendered: true,
  };
}

describe('RoomFeed while the room is read again', () => {
  it('says so in the banner and takes the dice away instead of leaving a dead button', () => {
    const parts = idleFeed();

    new RoomFeed(seated(), parts).onResync();

    expect(parts.header.notice).toHaveBeenCalledWith(RESYNC_TEXT);
    expect(parts.buttons.cancelTumble).toHaveBeenCalled();
    expect(parts.buttons.setSpinMode).toHaveBeenCalledWith('disabled');
  });

  it('puts the turn and the dice back with the first room that arrives, even an unchanged one', () => {
    const parts = idleFeed();
    const table = seated();
    const feed = new RoomFeed(table, parts);
    feed.onResync();

    feed.onRoom(table.room, false);

    expect(parts.screen.renderTurn).toHaveBeenCalled();
    expect(parts.buttons.refreshSpin).toHaveBeenCalled();
  });

  it('leaves the banner alone for an ordinary room', () => {
    const parts = idleFeed();
    const table = seated();

    new RoomFeed(table, parts).onRoom(table.room, false);

    expect(parts.screen.renderTurn).not.toHaveBeenCalled();
  });
});
