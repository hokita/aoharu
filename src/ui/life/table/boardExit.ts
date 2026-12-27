import type { HostedRoom, RoomAction } from '@aoharu/life-core';
import { boardExitAction } from '../lobbyActions';
import type { Seating } from './lifeTable';

interface ExitingTable extends Seating {
  leaving: boolean;
}

export function leaveBoard(
  table: ExitingTable,
  hosted: HostedRoom | null,
  session: { commit(action: RoomAction, expectedVersion: number): void },
  start: () => void,
): void {
  const exit = boardExitAction(hosted, table.clientId);
  if (exit !== null) session.commit(exit, table.room.version);
  table.leaving = true;
  start();
}
