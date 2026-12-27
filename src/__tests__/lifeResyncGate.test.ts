import type { TurnMove } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { mayPlay } from '../ui/life/table/lifeTable';
import { RoomFeed } from '../ui/life/table/roomFeed';
import { fakeControlsScene } from './support/fakeControlsScene';
import { idleFeed } from './support/fakeTable';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../ui/fontReady', () => ({ ensureGlyphs: () => Promise.resolve() }));

const MOVES: TurnMove[] = ['spin', 'advance', 'choose', 'exam', 'rest', 'buy', 'play'];

function resyncingBoard() {
  const scene = fakeControlsScene();
  const feed = new RoomFeed(scene, { ...idleFeed(), buttons: scene.buttons });
  feed.onResync();
  return { scene, feed };
}

describe('the board while the room is read again', () => {
  it('keeps the dice off when a panel opens or closes over it', () => {
    const { scene } = resyncingBoard();

    scene.pause.panel.visible = true;
    scene.buttons.refreshSpin();
    scene.pause.panel.visible = false;
    scene.buttons.refreshSpin();

    expect(scene.spin.mode).toBe('disabled');
  });

  it('keeps カード and やすむ off', () => {
    const { scene } = resyncingBoard();

    scene.buttons.refreshCards();
    scene.buttons.refreshRest();

    expect([scene.cardsButton.interactive, scene.restButton.interactive]).toEqual([false, false]);
  });

  it('gives the dice back once a room arrives', () => {
    const { scene, feed } = resyncingBoard();

    feed.onRoom(scene.room, false);

    expect(scene.spin.mode).toBe('roll');
  });
});

describe('mayPlay', () => {
  it('turns down every move while the room is read again', () => {
    const scene = fakeControlsScene();
    scene.resyncing = true;

    expect(MOVES.filter((move) => mayPlay(scene, move))).toEqual([]);
  });

  it('follows the rules once the room is fresh', () => {
    const scene = fakeControlsScene();

    expect(mayPlay(scene, 'spin')).toBe(true);
  });
});
