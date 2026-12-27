export interface RoomRoute {
  roomId: string;
}

export function roomRouteOf(data: unknown): RoomRoute {
  const roomId =
    typeof data === 'object' && data !== null && 'roomId' in data && typeof data.roomId === 'string'
      ? data.roomId
      : '';
  return { roomId };
}

export function roomCodeLabel(roomId: string): string {
  return `へやのコード  ${roomId}`;
}
