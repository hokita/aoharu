import type { LifeState, TurnLog } from '@aoharu/life-core';
import { GOAL_INDEX, STAGE_NAMES } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import type { CounterConfig, TweenConfig } from '../ui/life/fxScene';
import { TurnSplash } from '../ui/life/playback/turnSplash';
import { eventOwnerText } from '../ui/life/table/eventReveal';
import { myIndex } from '../ui/life/table/lifeTable';
import { tileAngle, tileCenter, tokenCenter } from '../ui/lifeLayout';
import { fakeBoard } from './support/fakeBoard';
import { asHost, played } from './support/fakePlayback';
import { player, room, stateOf } from './support/lifeBuilders';
import { seatOf } from './support/lifeStatusFixtures';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ roomBackend: { subscribe: vi.fn(), commit: vi.fn() } }));
vi.mock('../core/highScore', () => ({ saveBest: (_key: string, total: number) => total }));
vi.mock('../audio/player', () => ({
  playSfx: vi.fn(),
  startBgm: vi.fn(),
  stopBgm: vi.fn(),
  stopSfx: vi.fn(),
  unlockAudio: vi.fn(),
  audioReady: () => true,
}));

function fakeWalkScene(clientId: string) {
  const counters: CounterConfig[] = [];
  return {
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    clientId,
    counters,
    board: fakeBoard(seatOf),
    cue: vi.fn(),
    tweens: {
      addCounter: vi.fn((config: CounterConfig) => {
        counters.push(config);
        return { remove: () => {} };
      }),
      add: vi.fn((config: TweenConfig) => {
        config.onComplete?.();
        return { remove: () => {} };
      }),
      killTweensOf: vi.fn(),
    },
    myPlayerIndex() {
      return myIndex(this);
    },
    showYouRing(square: number | null) {
      this.board.showYouRing(square, myIndex(this));
    },
    hopLands(this: { counters: CounterConfig[] }) {
      const hop = this.counters.shift();
      if (hop?.onComplete === undefined) throw new Error('no hop is in the air');
      hop.onComplete();
    },
  };
}

function fakeAdvanceHomeScene(clientId: string) {
  const glides: Record<string, unknown>[] = [];
  const splash = {
    setOrigin: () => splash,
    setAlpha: () => splash,
    setDepth: () => splash,
    destroy: () => {},
  };
  return {
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    clientId,
    halted: false,
    glides,
    board: fakeBoard(seatOf),
    cue: vi.fn(),
    add: { text: () => splash },
    time: {
      now: 0,
      addEvent: vi.fn(() => ({ remove: () => {} })),
      delayedCall: vi.fn((_delay: number, fire: () => void) => {
        fire();
        return { remove: () => {} };
      }),
    },
    tweens: {
      add: vi.fn((config: Record<string, unknown>) => {
        glides.push(config);
        (config.onComplete as (() => void) | undefined)?.();
        return { remove: () => {} };
      }),
      addCounter: vi.fn(() => ({ remove: () => {} })),
      killTweensOf: vi.fn(),
    },
    renderStage: vi.fn(),
    syncTokens: vi.fn(),
    finishTurn: vi.fn(),
    myPlayerIndex() {
      return myIndex(this);
    },
    showYouRing(square: number | null) {
      this.board.showYouRing(square, myIndex(this));
    },
  };
}

function fakePlayWalkScene() {
  const board = fakeBoard(seatOf);
  board.paint(0);
  return {
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    clientId: 'cid-a',
    board,
    header: { showStage: vi.fn() },
    setSpinMode: vi.fn(),
    throwDie: vi.fn(),
    myPlayerIndex() {
      return myIndex(this);
    },
    showYouRing(square: number | null) {
      this.board.showYouRing(square, myIndex(this));
    },
    syncTokens(state: LifeState) {
      this.board.placeTokens(state, myIndex(this));
    },
  };
}

describe('eventOwnerText', () => {
  it('names the acting player for everyone else', () => {
    expect(eventOwnerText(stateOf(player('ひろ'), player('さくら')), 1, 0)).toBe(
      'さくら のイベント',
    );
  });

  it('says あなた for your own event', () => {
    expect(eventOwnerText(stateOf(player('ひろ'), player('さくら')), 0, 0)).toBe(
      'あなたのイベント',
    );
  });

  it('names every player for a spectator', () => {
    expect(eventOwnerText(stateOf(player('ひろ'), player('さくら')), 0, null)).toBe(
      'ひろ のイベント',
    );
  });
});

describe('walk', () => {
  it('carries the ring through every square of your own walk', () => {
    const scene = fakeWalkScene('cid-a');
    const done = vi.fn();

    played(scene, { tweens: scene.tweens }).walk(0, 3, 6, done);
    scene.hopLands();
    expect({ x: scene.board.ring.x, y: scene.board.ring.y }).toEqual(tileCenter(4));

    scene.hopLands();
    expect({ x: scene.board.ring.x, y: scene.board.ring.y }).toEqual(tileCenter(5));

    scene.hopLands();
    expect({ x: scene.board.ring.x, y: scene.board.ring.y }).toEqual(tileCenter(6));
    expect(done).toHaveBeenCalled();
  });

  it('leaves the ring where it was while somebody else walks', () => {
    const scene = fakeWalkScene('cid-a');

    scene.showYouRing(2);
    played(scene, { tweens: scene.tweens }).walk(1, 3, 5, vi.fn());
    scene.hopLands();
    scene.hopLands();

    expect({ x: scene.board.ring.x, y: scene.board.ring.y }).toEqual(tileCenter(2));
  });
});

describe('playWalk', () => {
  const walkOf = (advancedFrom: number | null): TurnLog => ({
    player: 1,
    roll: 2,
    from: 3,
    to: 5,
    event: null,
    advancedFrom,
    step: 0,
  });

  it('redraws the stage the walk happened on, titled, when the board shows another', () => {
    const scene = fakePlayWalkScene();
    const state = { ...stateOf(player('ひろ'), player('さくら')), stage: 2 };

    played(scene).playWalk(walkOf(1), state, vi.fn());

    expect(scene.board.stage).toBe(1);
    expect(scene.header.showStage).toHaveBeenCalledWith(STAGE_NAMES[1]);
    expect(scene.board.tokens[0].x).toBe(tokenCenter(GOAL_INDEX, 0).x);
    expect(scene.board.tokens[1].x).toBe(tokenCenter(3, 1).x);
  });

  it('leaves the title alone when the board already shows the stage', () => {
    const scene = fakePlayWalkScene();

    played(scene).playWalk(walkOf(null), stateOf(player('ひろ'), player('さくら')), vi.fn());

    expect(scene.header.showStage).not.toHaveBeenCalled();
    expect(scene.throwDie).toHaveBeenCalledWith(2, {
      landed: expect.any(Function),
      done: expect.any(Function),
    });
  });
});

describe('playStageAdvance', () => {
  it('brings the ring home with the tokens', () => {
    const scene = fakeAdvanceHomeScene('cid-a');
    const state = { ...stateOf(player('ひろ'), player('さくら')), stage: 1 };

    const splash = new TurnSplash(scene, asHost(scene), () => ({ destroy() {} }));

    const log = {
      player: 0,
      roll: 2,
      from: 22,
      to: 24,
      event: null,
      advancedFrom: 0,
      step: 0,
    } as const;
    played(scene, { tweens: scene.tweens, splash }).playStageAdvance(log, state, vi.fn());

    const home = tileCenter(0);
    const glide = scene.glides.find((config) => config.targets === scene.board.ring);
    expect(glide).toMatchObject({ x: home.x, y: home.y });
    expect(scene.board.ring.rotation).toBe(tileAngle(0));
  });
});
