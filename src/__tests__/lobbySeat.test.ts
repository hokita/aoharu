import { LIFE_GLYPHS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { lobbyStatus, RESYNC_TEXT, SIGNING_IN_TEXT, seatTappable } from '../ui/life/lobbySeat';

const ready = { identified: true, offline: false, stale: false, permitted: true };

describe('seatTappable', () => {
  it('keeps an empty seat closed until sign-in gives the player a uid', () => {
    expect(seatTappable({ ...ready, identified: false })).toBe(false);
  });

  it('opens a seat the server would let the player take or leave', () => {
    expect(seatTappable(ready)).toBe(true);
  });

  it('closes a seat the server would refuse', () => {
    expect(seatTappable({ ...ready, permitted: false })).toBe(false);
  });

  it('closes every seat while offline or while a finished game is still in the room', () => {
    expect(seatTappable({ ...ready, offline: true })).toBe(false);
    expect(seatTappable({ ...ready, stale: true })).toBe(false);
  });
});

describe('lobbyStatus', () => {
  const online = {
    identified: true,
    offline: false,
    stale: false,
    missing: false,
    resyncing: false,
  };

  it('says it is connecting while sign-in is pending', () => {
    expect(lobbyStatus({ ...online, identified: false })).toBe('せつぞく中…');
  });

  it('says the connection failed even before a uid arrived', () => {
    expect(lobbyStatus({ ...online, identified: false, offline: true })).toBe('せつぞくできません');
  });

  it('asks for a reset while a finished game is still in the room', () => {
    expect(lobbyStatus({ ...online, stale: true })).toBe('まえのゲームをリセットしてください');
  });

  it('says the room is gone when no room has that code', () => {
    expect(lobbyStatus({ ...online, missing: true })).toBe('へやがみつかりません');
  });

  it('says the room is being read again after a refused tap', () => {
    expect(lobbyStatus({ ...online, resyncing: true })).toBe(RESYNC_TEXT);
  });

  it('is blank once signed in and the lobby is fresh', () => {
    expect(lobbyStatus(online)).toBe('');
  });

  it('has every glyph of the connecting text preloaded', () => {
    expect([...SIGNING_IN_TEXT].filter((char) => !LIFE_GLYPHS.includes(char))).toEqual([]);
  });
});
