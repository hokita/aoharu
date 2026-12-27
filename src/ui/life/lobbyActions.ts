import { type HostedRoom, type RoomAction, seatOf } from '@aoharu/life-core';

export function seatTapAction(
  room: HostedRoom | null,
  uid: string,
  seat: number,
): RoomAction | 'prompt' {
  return room !== null && seatOf(room, uid) === seat ? { type: 'leave' } : 'prompt';
}

export function joinAction(room: HostedRoom | null, seat: number, name: string): RoomAction | null {
  return room === null ? null : { type: 'join', code: room.code, seat, name };
}

export class TableOpener {
  private creating = false;

  constructor(private readonly create: (restore: () => void) => void) {}

  seen(room: HostedRoom | null, uid: string): void {
    if (room !== null) this.creating = false;
    if (this.creating || room !== null || uid === '') return;
    this.creating = true;
    this.create(() => {
      this.creating = false;
    });
  }
}
