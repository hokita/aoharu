import { GOAL_INDEX, JOB_STAGE, STAGES } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { Board } from '../ui/life/board/board';
import { tileAngle, tileCenter, tokenCenter } from '../ui/lifeLayout';
import {
  badgeTexture,
  PAWN_TEXTURES,
  tileTexture,
  YOU_RING_ENDPOINT_SCALE,
  YOU_RING_TEXTURES,
} from '../ui/lifeTextures';
import { CARD_THEME, HEART_THEME, PAYDAY_THEME } from '../ui/lifeTheme';
import { FakeSprite } from './support/fakeFxScene';
import { player, stateOf } from './support/lifeBuilders';

const seatOf = (index: number) => index * 2;

function fakeLayer() {
  return { removeAll: vi.fn(), add: vi.fn() };
}

function boardRig() {
  const drawnKeys: string[] = [];
  const chip = () => {
    const made = { setDisplaySize: () => made, setTint: () => made, setRotation: () => made };
    return made;
  };
  const add = {
    image: vi.fn((_x: number, _y: number, key: string) => {
      drawnKeys.push(key);
      return chip();
    }),
    text: vi.fn(() => ({ setOrigin: () => ({}) })),
  };
  const backdrop = vi.fn((stage: number) => ({ stage }));
  const layers = { backdrop: fakeLayer(), tiles: fakeLayer() };
  const tokens = Array.from({ length: 4 }, () => new FakeSprite());
  const ambience = { show: vi.fn() };
  const board = new Board(
    { ...layers, tokens, ring: new FakeSprite(), ambience },
    { add, backdrop },
    seatOf,
  );
  return { board, add, backdrop, layers, tokens, drawnKeys, ambience };
}

function ringRig(me: number | null) {
  const rig = boardRig();
  const ring = rig.board.ring;
  ring.setVisible(false);
  return { ...rig, ring, me };
}

describe('Board.paint', () => {
  it('draws a stage once, however often it is asked', () => {
    const { board, backdrop, layers } = boardRig();

    board.paint(1);
    board.paint(1);

    expect(backdrop).toHaveBeenCalledTimes(1);
    expect(layers.backdrop.add).toHaveBeenCalledWith({ stage: 1 });
    expect(layers.tiles.removeAll).toHaveBeenCalledWith(true);
  });

  it('knows which stage it has drawn, none at first', () => {
    const { board } = boardRig();
    expect(board.stage).toBe(-1);

    board.paint(2);

    expect(board.stage).toBe(2);
  });

  it('sets the ambient drift for each stage it draws', () => {
    const { board, ambience } = boardRig();

    board.paint(0);
    board.paint(0);
    board.paint(2);

    expect(ambience.show.mock.calls).toEqual([[0], [2]]);
  });

  it('redraws when the stage changes', () => {
    const { board, backdrop } = boardRig();

    board.paint(0);
    board.paint(1);

    expect(backdrop.mock.calls).toEqual([[0], [1]]);
  });
});

describe('Board.placeTokens', () => {
  it('stands each player’s pawn on their square in their seat colour and hides the empty seats', () => {
    const { board, tokens } = boardRig();
    const walker = { ...player('さくら'), position: 6 };

    board.placeTokens(stateOf(player('ひろ'), walker), 0);

    expect([tokens[1].x, tokens[1].y]).toEqual([tokenCenter(6, 1).x, tokenCenter(6, 1).y]);
    expect(tokens[1].texture).toBe(PAWN_TEXTURES[2]);
    expect(tokens.map((token) => token.visible)).toEqual([true, true, false, false]);
  });
});

describe('showYouRing', () => {
  it('rings the square, turned the way the path runs through it', () => {
    const scene = ringRig(0);

    scene.board.showYouRing(7, scene.me);

    expect(scene.ring.visible).toBe(true);
    expect({ x: scene.ring.x, y: scene.ring.y }).toEqual(tileCenter(7));
    expect(scene.ring.rotation).toBe(tileAngle(7));
  });

  it('wears the seat colour of the player it belongs to', () => {
    const scene = ringRig(1);

    scene.board.showYouRing(3, scene.me);

    expect(scene.ring.texture).toBe(YOU_RING_TEXTURES[2]);
  });

  it('grows on the two endpoints, whose chips are bigger', () => {
    const scene = ringRig(0);

    scene.board.showYouRing(0, scene.me);
    expect(scene.ring.scale).toBe(YOU_RING_ENDPOINT_SCALE);

    scene.board.showYouRing(GOAL_INDEX, scene.me);
    expect(scene.ring.scale).toBe(YOU_RING_ENDPOINT_SCALE);

    scene.board.showYouRing(1, scene.me);
    expect(scene.ring.scale).toBe(1);
  });

  it('takes the ring away for a spectator, who owns no square', () => {
    const scene = ringRig(null);

    scene.board.showYouRing(4, scene.me);

    expect(scene.ring.visible).toBe(false);
  });

  it('takes the ring away when asked for no square at all', () => {
    const scene = ringRig(0);

    scene.board.showYouRing(4, scene.me);
    scene.board.showYouRing(null, scene.me);

    expect(scene.ring.visible).toBe(false);
  });
});

describe('syncTokens', () => {
  it('rings the square this device’s own player stands on', () => {
    const scene = ringRig(1);
    const others = { ...player('ひろ'), position: 5 };
    const mine = { ...player('さくら'), position: 12 };

    scene.board.placeTokens(stateOf(others, mine), scene.me);

    expect(scene.ring.visible).toBe(true);
    expect({ x: scene.ring.x, y: scene.ring.y }).toEqual(tileCenter(12));
  });

  it('draws no ring for a spectator', () => {
    const scene = ringRig(null);

    scene.board.placeTokens(stateOf(player('ひろ'), player('さくら')), scene.me);

    expect(scene.ring.visible).toBe(false);
  });

  it('draws no ring for a seat the state has no player for', () => {
    const scene = ringRig(1);

    scene.board.placeTokens(stateOf(player('ひろ')), scene.me);

    expect(scene.ring.visible).toBe(false);
  });
});

describe('Board.paint, tiles', () => {
  it('paints カードマス with its own chip, not the ゴール fallback', () => {
    const scene = boardRig();

    scene.board.paint(0);

    const chipKeys = scene.drawnKeys.filter((key) => key.startsWith('life-tile-'));
    const cardIndices = STAGES[0].board
      .map((square, index) => (square.card ? index : -1))
      .filter((index) => index >= 0);
    expect(cardIndices.length).toBeGreaterThan(0);
    for (const index of cardIndices) {
      expect(chipKeys[index]).toBe(tileTexture('card'));
      expect(chipKeys[index]).not.toBe(tileTexture('goal'));
    }
    expect(scene.drawnKeys.filter((key) => key === badgeTexture('card'))).toHaveLength(
      cardIndices.length,
    );
    expect(scene.drawnKeys.filter((key) => key === CARD_THEME.icon)).toHaveLength(
      cardIndices.length,
    );
  });

  it('paints 給料マス with its own chip and icon', () => {
    const scene = boardRig();

    scene.board.paint(JOB_STAGE);

    const chipKeys = scene.drawnKeys.filter((key) => key.startsWith('life-tile-'));
    const paydayIndices = STAGES[JOB_STAGE].board
      .map((square, index) => (square.payday ? index : -1))
      .filter((index) => index >= 0);

    expect(paydayIndices.length).toBeGreaterThan(0);
    for (const index of paydayIndices) {
      expect(chipKeys[index]).toBe(tileTexture('payday'));
      expect(chipKeys[index]).not.toBe(tileTexture('goal'));
    }
    expect(scene.drawnKeys.filter((key) => key === badgeTexture('payday'))).toHaveLength(
      paydayIndices.length,
    );
    expect(scene.drawnKeys.filter((key) => key === PAYDAY_THEME.icon)).toHaveLength(
      paydayIndices.length,
    );
  });

  it('paints ハートマス with its own chip and icon, on every stage', () => {
    for (let stage = 0; stage < STAGES.length; stage++) {
      const scene = boardRig();

      scene.board.paint(stage);

      const chipKeys = scene.drawnKeys.filter((key) => key.startsWith('life-tile-'));
      const heartIndices = STAGES[stage].board
        .map((square, index) => (square.heart ? index : -1))
        .filter((index) => index >= 0);

      expect(heartIndices.length).toBeGreaterThan(0);
      for (const index of heartIndices) {
        expect(chipKeys[index]).toBe(tileTexture('heart'));
      }
      expect(scene.drawnKeys.filter((key) => key === badgeTexture('heart'))).toHaveLength(
        heartIndices.length,
      );
      expect(scene.drawnKeys.filter((key) => key === HEART_THEME.icon)).toHaveLength(
        heartIndices.length,
      );
      const undressedCount = STAGES[stage].board.filter(
        (square) => !square.tier && !square.heart && !square.payday && !square.card,
      ).length;
      expect(scene.add.text).toHaveBeenCalledTimes(undressedCount);
    }
  });

  it('leaves the endpoints on their own textures', () => {
    const scene = boardRig();

    scene.board.paint(0);

    const chipKeys = scene.drawnKeys.filter((key) => key.startsWith('life-tile-'));
    expect(chipKeys[0]).toBe(tileTexture('start'));
    expect(chipKeys[chipKeys.length - 1]).toBe(tileTexture('goal'));
  });
});
