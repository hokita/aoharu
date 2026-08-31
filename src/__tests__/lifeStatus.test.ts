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

/** The three methods renderStatus calls on a Phaser text object. */
function fakeText() {
  return {
    value: '',
    color: '',
    visible: false,
    setText(value: string) {
      this.value = value;
      return this;
    },
    setColor(color: string) {
      this.color = color;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  };
}

/** A stand-in for the parts of LifeScene that renderStatus touches. */
function fakeStatusScene(state: LifeState, clientId: string) {
  return {
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    state,
    clientId,
    statusRows: Array.from({ length: 4 }, () => ({
      name: fakeText(),
      lines: [fakeText(), fakeText()],
    })),
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    renderStatus: LifeScene.prototype['renderStatus'],
  };
}

describe('renderStatus', () => {
  it('fills one row per player and hides the rest', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-a');

    scene.renderStatus();

    expect(scene.statusRows.map((row) => row.name.visible)).toEqual([true, true, false, false]);
    expect(scene.statusRows[3].name.value).toBe('');
    expect(scene.statusRows[3].lines[0].visible).toBe(false);
  });

  it('draws all six stats, three to a line, in STAT_KEYS order', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ')), 'cid-a');

    scene.renderStatus();

    expect(scene.statusRows[0].lines[0].value).toBe('お金 100  賢さ 0  美容 0');
    expect(scene.statusRows[0].lines[1].value).toBe('芸術 0  運動 0  ストレス 0');
  });

  it('marks whose turn it is and which row is yours', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-c');

    scene.renderStatus();

    // cid-c owns player 1; player 0 holds the turn.
    expect(scene.statusRows[0].name.value).toBe('▶ ひろ');
    expect(scene.statusRows[1].name.value).toBe('さくら（あなた）');
  });

  // The whole reason colour is keyed by seat: player 1 sits in seat 2, so
  // their row is P3's blue, not the second colour in the list.
  it('colours each row by the seat its player claimed', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-a');

    scene.renderStatus();

    expect(scene.statusRows[0].name.color).toBe('#ffb347');
    expect(scene.statusRows[1].name.color).toBe('#8fc7ff');
  });

  it('marks nobody as あなた for a spectator', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-watcher');

    scene.renderStatus();

    expect(scene.statusRows.map((row) => row.name.value)).toEqual(['▶ ひろ', 'さくら', '', '']);
  });
});
