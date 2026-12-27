import { describe, expect, it } from 'vitest';
import { roomCodeLabel, roomRouteOf } from '../ui/life/roomRoute';

describe('roomRouteOf', () => {
  it('reads the room id a scene was started with', () => {
    expect(roomRouteOf({ roomId: 'ABC234' })).toEqual({ roomId: 'ABC234' });
  });

  it('falls back to no room when the scene data has none', () => {
    expect(roomRouteOf({})).toEqual({ roomId: '' });
    expect(roomRouteOf({ roomId: 7 })).toEqual({ roomId: '' });
  });
});

describe('roomCodeLabel', () => {
  it('shows the code so players can pass it on', () => {
    expect(roomCodeLabel('ABC234')).toBe('へやのコード  ABC234');
  });
});
