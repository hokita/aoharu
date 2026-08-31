import { describe, expect, it, vi } from 'vitest';

import type { Room } from '../core/life/room';
import type { LifeState, Player } from '../core/life/state';
import { START_STATS } from '../core/life/stats';

// LifeScene is scene glue, but which name the popup header carries — and what
// the status panel writes into its rows — is pure enough to exercise directly:
// call the prototype method against a stand-in scene.
vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ commitRoom: vi.fn(), subscribeRoom: vi.fn() }));
vi.mock('../core/highScore', () => ({ saveBest: (_key: string, total: number) => total }));

const { LifeScene } = await import('../scenes/LifeScene');

function player(name: string): Player {
  return { id: name, name, position: 0, stats: START_STATS, goal: false };
}

/** A room mid-match, with `owners` seated in the given seats. */
function room(seated: [number, string][]): Room {
  const seats: (string | null)[] = [null, null, null, null];
  for (const [seat, clientId] of seated) seats[seat] = clientId;

  return {
    phase: 'playing',
    seats,
    names: [null, null, null, null],
    owners: seated.map(([, clientId]) => clientId),
    state: null,
    version: 1,
  };
}

function stateOf(...players: Player[]): LifeState {
  return { players, turn: 0, last: null, finished: false };
}

/** A stand-in for the parts of LifeScene that eventOwnerText touches. */
function fakeScene(clientId: string) {
  return {
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    clientId,
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    eventOwnerText: LifeScene.prototype['eventOwnerText'],
  };
}

describe('eventOwnerText', () => {
  it('names the acting player for everyone else', () => {
    const scene = fakeScene('cid-a');

    expect(scene.eventOwnerText(stateOf(player('ひろ'), player('さくら')), 1)).toBe(
      'さくら のイベント',
    );
  });

  // The popup covers the turn banner, so this line is the only thing telling a
  // player the event is theirs.
  it('says あなた for your own event', () => {
    const scene = fakeScene('cid-a');

    expect(scene.eventOwnerText(stateOf(player('ひろ'), player('さくら')), 0)).toBe(
      'あなたのイベント',
    );
  });

  it('names every player for a spectator', () => {
    const scene = fakeScene('cid-watcher');

    expect(scene.eventOwnerText(stateOf(player('ひろ'), player('さくら')), 0)).toBe(
      'ひろ のイベント',
    );
  });
});
