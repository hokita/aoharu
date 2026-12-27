import { describe, expect, it, vi } from 'vitest';
import { leaveBoard } from '../ui/life/table/boardExit';
import { hostedRoom } from './support/fakeRoomBackend';
import { playing } from './support/roomFixtures';

function board(seats: [number, string, string?][]) {
  const room = hostedRoom(playing(...seats), { version: 7 });
  const table = { room, clientId: 'a', leaving: false };
  const session = { commit: vi.fn() };
  const start = vi.fn();
  return { table, session, start, exit: () => leaveBoard(table, room, session, start) };
}

describe('leaveBoard', () => {
  it('sends leave at the room version, then opens the menu', () => {
    const solo = board([[0, 'a', 'あか']]);

    solo.exit();

    expect(solo.session.commit).toHaveBeenCalledWith({ type: 'leave' }, 7);
    expect(solo.start).toHaveBeenCalled();
    expect(solo.table.leaving).toBe(true);
  });

  it('opens the menu without leaving a game others are still playing', () => {
    const duo = board([
      [0, 'a', 'あか'],
      [1, 'b', 'あお'],
    ]);

    duo.exit();

    expect(duo.session.commit).not.toHaveBeenCalled();
    expect(duo.start).toHaveBeenCalled();
  });
});
