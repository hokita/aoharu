import { describe, expect, it } from 'vitest';
import { LIFE_GLYPHS } from '../core/life/board';
import { lobbyStatus, SIGNING_IN_TEXT, seatTappable } from '../ui/life/lobbySeat';

const ready = { identified: true, offline: false, stale: false, holder: null, mine: false };

describe('seatTappable', () => {
  it('keeps an empty seat closed until sign-in gives the player a uid', () => {
    expect(seatTappable({ ...ready, identified: false })).toBe(false);
  });

  it('opens an empty seat once signed in', () => {
    expect(seatTappable(ready)).toBe(true);
  });

  it('lets the player release their own seat', () => {
    expect(seatTappable({ ...ready, holder: 'uid-a', mine: true })).toBe(true);
  });

  it('closes a seat someone else holds', () => {
    expect(seatTappable({ ...ready, holder: 'uid-b' })).toBe(false);
  });

  it('closes every seat while offline or while a finished game is still in the room', () => {
    expect(seatTappable({ ...ready, offline: true })).toBe(false);
    expect(seatTappable({ ...ready, stale: true })).toBe(false);
  });
});

describe('lobbyStatus', () => {
  const online = { identified: true, offline: false, stale: false };

  it('says it is connecting while sign-in is pending', () => {
    expect(lobbyStatus({ ...online, identified: false })).toBe('せつぞく中…');
  });

  it('says the connection failed even before a uid arrived', () => {
    expect(lobbyStatus({ ...online, identified: false, offline: true })).toBe('せつぞくできません');
  });

  it('asks for a reset while a finished game is still in the room', () => {
    expect(lobbyStatus({ ...online, stale: true })).toBe('まえのゲームをリセットしてください');
  });

  it('is blank once signed in and the lobby is fresh', () => {
    expect(lobbyStatus(online)).toBe('');
  });

  it('has every glyph of the connecting text preloaded', () => {
    expect([...SIGNING_IN_TEXT].filter((char) => !LIFE_GLYPHS.includes(char))).toEqual([]);
  });
});
