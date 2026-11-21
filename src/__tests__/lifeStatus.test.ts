import { describe, expect, it, vi } from 'vitest';

import { GOAL_INDEX, REST_STRESS_MIN, STAGES } from '../core/life/board';
import { examBarText, UNIVERSITY_STAGE } from '../core/life/exam';
import { JOB_STAGE, JOBS } from '../core/life/jobs';
import type { Room } from '../core/life/room';
import type { LifeState, Player, RevealStep, TurnLog } from '../core/life/state';
import { applyEffects, START_STATS } from '../core/life/stats';
import { commitRoom } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { DIM_INK_CSS } from '../ui/lifeChrome';
import type { SpinMode } from '../ui/lifeDice';
import { RETRY_LABEL } from '../ui/lifeEvent';
import { tileAngle, tileCenter } from '../ui/lifeLayout';
import {
  badgeTexture,
  CHIP_PAD,
  CHIP_SIZE,
  tileTexture,
  YOU_RING_ENDPOINT_SCALE,
  YOU_RING_TEXTURES,
} from '../ui/lifeTextures';
import { CARD_THEME, HEART_THEME, PAYDAY_THEME } from '../ui/lifeTheme';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ commitRoom: vi.fn(), subscribeRoom: vi.fn() }));
vi.mock('../core/highScore', () => ({ saveBest: (_key: string, total: number) => total }));

vi.mock('../audio/player', () => ({
  playSfx: vi.fn(),
  startBgm: vi.fn(),
  stopBgm: vi.fn(),
  stopSfx: vi.fn(),
  unlockAudio: vi.fn(),
  audioReady: () => true,
}));

const {
  CARD_HEIGHT,
  CARD_Y,
  DIE_SHADOW_DROP,
  DIE_SIZE,
  DIE_X,
  DIE_Y,
  GAIN,
  LOSS,
  LifeScene,
  SPIN_BUTTON_Y,
  TURN_BUTTON_HEIGHT,
} = await import('../scenes/LifeScene');
const { playSfx, startBgm } = await import('../audio/player');
const { HOP } = await import('../audio/lifeSfx');
const { lifeBgmLoop } = await import('../audio/music');

function player(name: string): Player {
  return {
    id: name,
    name,
    position: 0,
    stats: START_STATS,
    goal: false,
    job: null,
    graduated: null,
    partner: 'none',
    children: 0,
    cards: [],
    rollDelta: 0,
    forcedRoll: null,
    shield: false,
  };
}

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
  return { players, turn: 0, last: null, finished: false, stage: 0, seq: 0 };
}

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

function fakeText() {
  return {
    text: '',
    color: '',
    visible: false,
    setText(value: string) {
      this.text = value;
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
    setFontSize(_size: number) {
      return this;
    },
  };
}

function fakePawn() {
  return {
    texture: '',
    visible: false,
    setTexture(key: string) {
      this.texture = key;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  };
}

function fakeSpinner() {
  return {
    visible: false,
    angle: 0,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
    setAngle(angle: number) {
      this.angle = angle;
      return this;
    },
  };
}

function fakeStatusScene(state: LifeState, clientId: string) {
  return {
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    state,
    clientId,
    statusRows: Array.from({ length: 4 }, () => ({
      pawn: fakePawn(),
      name: fakeText(),
      job: fakeText(),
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
    expect(scene.statusRows[3].name.text).toBe('');
    expect(scene.statusRows[3].lines[0].visible).toBe(false);
  });

  it('draws all six stats, three to a line, in STAT_KEYS order', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ')), 'cid-a');

    scene.renderStatus();

    expect(scene.statusRows[0].lines[0].text).toBe('お金 100  賢さ 0  美容 0');
    expect(scene.statusRows[0].lines[1].text).toBe('芸術 0  運動 0  ストレス 0');
  });

  it('marks whose turn it is and which row is yours', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-c');

    scene.renderStatus();

    expect(scene.statusRows[0].name.text).toBe('▶ ひろ');
    expect(scene.statusRows[1].name.text).toBe('さくら（あなた）');
  });

  it('colours each row by the seat its player claimed', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-a');

    scene.renderStatus();

    expect(scene.statusRows[0].name.color).toBe('#a56100');
    expect(scene.statusRows[1].name.color).toBe('#006edd');
    expect(scene.statusRows[0].pawn.texture).toBe('life-pawn-0');
    expect(scene.statusRows[1].pawn.texture).toBe('life-pawn-2');
  });

  it('hangs the family badge off the name', () => {
    const married = { ...player('さくら'), partner: 'married' as const, children: 2 };
    const dating = { ...player('ひろ'), partner: 'dating' as const };
    const scene = fakeStatusScene(stateOf(dating, married), 'cid-c');

    scene.renderStatus();

    expect(scene.statusRows[0].name.text).toBe('▶ ひろ💕');
    expect(scene.statusRows[1].name.text).toBe('さくら💍👶👶（あなた）');
  });

  it('marks nobody as あなた for a spectator', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-watcher');

    scene.renderStatus();

    expect(scene.statusRows.map((row) => row.name.text)).toEqual(['▶ ひろ', 'さくら', '', '']);
  });
});

function fakeRing() {
  return {
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
    texture: '',
    visible: false,
    setPosition(x: number, y: number) {
      this.x = x;
      this.y = y;
      return this;
    },
    setRotation(rotation: number) {
      this.rotation = rotation;
      return this;
    },
    setScale(scale: number) {
      this.scale = scale;
      return this;
    },
    setTexture(key: string) {
      this.texture = key;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  };
}

function fakeToken() {
  return {
    x: 0,
    y: 0,
    texture: '',
    visible: false,
    setTexture(key: string) {
      this.texture = key;
      return this;
    },
    setPosition(x: number, y: number) {
      this.x = x;
      this.y = y;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  };
}

function fakeRingScene(clientId: string) {
  return {
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    clientId,
    tokens: Array.from({ length: 4 }, () => fakeToken()),
    youRing: fakeRing(),
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    showYouRing: LifeScene.prototype['showYouRing'],
    syncTokens: LifeScene.prototype['syncTokens'],
  };
}

describe('showYouRing', () => {
  it('rings the square, turned the way the path runs through it', () => {
    const scene = fakeRingScene('cid-a');

    scene.showYouRing(7);

    expect(scene.youRing.visible).toBe(true);
    expect({ x: scene.youRing.x, y: scene.youRing.y }).toEqual(tileCenter(7));
    expect(scene.youRing.rotation).toBe(tileAngle(7));
  });

  it('wears the seat colour of the player it belongs to', () => {
    const scene = fakeRingScene('cid-c');

    scene.showYouRing(3);

    expect(scene.youRing.texture).toBe(YOU_RING_TEXTURES[2]);
  });

  it('grows on the two endpoints, whose chips are bigger', () => {
    const scene = fakeRingScene('cid-a');

    scene.showYouRing(0);
    expect(scene.youRing.scale).toBe(YOU_RING_ENDPOINT_SCALE);

    scene.showYouRing(GOAL_INDEX);
    expect(scene.youRing.scale).toBe(YOU_RING_ENDPOINT_SCALE);

    scene.showYouRing(1);
    expect(scene.youRing.scale).toBe(1);
  });

  it('takes the ring away for a spectator, who owns no square', () => {
    const scene = fakeRingScene('cid-watcher');

    scene.showYouRing(4);

    expect(scene.youRing.visible).toBe(false);
  });

  it('takes the ring away when asked for no square at all', () => {
    const scene = fakeRingScene('cid-a');

    scene.showYouRing(4);
    scene.showYouRing(null);

    expect(scene.youRing.visible).toBe(false);
  });
});

describe('syncTokens', () => {
  it('rings the square this device’s own player stands on', () => {
    const scene = fakeRingScene('cid-c');
    const others = { ...player('ひろ'), position: 5 };
    const mine = { ...player('さくら'), position: 12 };

    scene.syncTokens(stateOf(others, mine));

    expect(scene.youRing.visible).toBe(true);
    expect({ x: scene.youRing.x, y: scene.youRing.y }).toEqual(tileCenter(12));
  });

  it('draws no ring for a spectator', () => {
    const scene = fakeRingScene('cid-watcher');

    scene.syncTokens(stateOf(player('ひろ'), player('さくら')));

    expect(scene.youRing.visible).toBe(false);
  });

  it('draws no ring for a seat the state has no player for', () => {
    const scene = fakeRingScene('cid-c');

    scene.syncTokens(stateOf(player('ひろ')));

    expect(scene.youRing.visible).toBe(false);
  });
});

function fakeWalkScene(clientId: string) {
  const counters: Record<string, unknown>[] = [];
  return {
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    clientId,
    counters,
    tokens: Array.from({ length: 4 }, () => ({
      ...fakeToken(),
      setScale(_scale: number) {
        return this;
      },
    })),
    youRing: fakeRing(),
    cue: vi.fn(),
    tweens: {
      addCounter: vi.fn((config: Record<string, unknown>) => {
        counters.push(config);
        return { remove: () => {} };
      }),
      add: vi.fn((config: Record<string, unknown>) => {
        (config.onComplete as () => void)?.();
        return { remove: () => {} };
      }),
    },
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    showYouRing: LifeScene.prototype['showYouRing'],
    walk: LifeScene.prototype['walk'],
    hopLands(this: { counters: Record<string, unknown>[] }) {
      const hop = this.counters.shift();
      if (hop === undefined) throw new Error('no hop is in the air');
      (hop.onComplete as () => void)();
    },
  };
}

describe('walk', () => {
  it('carries the ring through every square of your own walk', () => {
    const scene = fakeWalkScene('cid-a');
    const done = vi.fn();

    scene.walk(0, 3, 6, done);
    scene.hopLands();
    expect({ x: scene.youRing.x, y: scene.youRing.y }).toEqual(tileCenter(4));

    scene.hopLands();
    expect({ x: scene.youRing.x, y: scene.youRing.y }).toEqual(tileCenter(5));

    scene.hopLands();
    expect({ x: scene.youRing.x, y: scene.youRing.y }).toEqual(tileCenter(6));
    expect(done).toHaveBeenCalled();
  });

  it('leaves the ring where it was while somebody else walks', () => {
    const scene = fakeWalkScene('cid-a');

    scene.showYouRing(2);
    scene.walk(1, 3, 5, vi.fn());
    scene.hopLands();
    scene.hopLands();

    expect({ x: scene.youRing.x, y: scene.youRing.y }).toEqual(tileCenter(2));
  });
});

function fakeAdvanceHomeScene(clientId: string) {
  const glides: Record<string, unknown>[] = [];
  const splash = {
    setOrigin: () => splash,
    setAlpha: () => splash,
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
    tokens: Array.from({ length: 4 }, () => fakeToken()),
    youRing: fakeRing(),
    cue: vi.fn(),
    add: { text: () => splash },
    time: {
      delayedCall: vi.fn((_delay: number, fire: () => void) => {
        fire();
        return {};
      }),
    },
    tweens: {
      add: vi.fn((config: Record<string, unknown>) => {
        glides.push(config);
        (config.onComplete as (() => void) | undefined)?.();
        return { remove: () => {} };
      }),
    },
    renderStage: vi.fn(),
    syncTokens: vi.fn(),
    finishTurn: vi.fn(),
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    showYouRing: LifeScene.prototype['showYouRing'],
    playStageAdvance: LifeScene.prototype['playStageAdvance'],
  };
}

describe('playStageAdvance', () => {
  it('brings the ring home with the tokens', () => {
    const scene = fakeAdvanceHomeScene('cid-a');
    const state = { ...stateOf(player('ひろ'), player('さくら')), stage: 1 };

    scene.playStageAdvance(state, vi.fn());

    const home = tileCenter(0);
    const glide = scene.glides.find((config) => config.targets === scene.youRing);
    expect(glide).toMatchObject({ x: home.x, y: home.y });
    expect(scene.youRing.rotation).toBe(tileAngle(0));
  });
});

function fakeBoardScene() {
  const drawnKeys: string[] = [];
  const graphics = new Proxy({}, { get: () => () => graphics });
  return {
    drawnStage: -1,
    backdropLayer: { removeAll: vi.fn(), add: vi.fn() },
    boardLayer: { removeAll: vi.fn(), add: vi.fn() },
    add: {
      image: vi.fn((_x: number, _y: number, key: string) => {
        drawnKeys.push(key);
        const chip = {
          setDisplaySize: () => chip,
          setTint: () => chip,
          setRotation: () => chip,
        };
        return chip;
      }),
      circle: vi.fn(() => ({})),
      text: vi.fn(() => ({ setOrigin: () => ({}) })),
      graphics: vi.fn(() => graphics),
    },
    drawnKeys,
    paintStage: LifeScene.prototype['paintStage'],
  };
}

describe('paintStage', () => {
  it('paints カードマス with its own chip, not the ゴール fallback', () => {
    const scene = fakeBoardScene();

    scene.paintStage(0);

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
    const scene = fakeBoardScene();

    scene.paintStage(JOB_STAGE);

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
      const scene = fakeBoardScene();

      scene.paintStage(stage);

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
    const scene = fakeBoardScene();

    scene.paintStage(0);

    const chipKeys = scene.drawnKeys.filter((key) => key.startsWith('life-tile-'));
    expect(chipKeys[0]).toBe(tileTexture('start'));
    expect(chipKeys[chipKeys.length - 1]).toBe(tileTexture('goal'));
  });
});

function fakeSpinScene(overlays: {
  event?: boolean;
  result?: boolean;
  status?: boolean;
  job?: boolean;
  exam?: boolean;
  hand?: boolean;
  pause?: boolean;
}) {
  const playing = room([
    [0, 'cid-a'],
    [2, 'cid-c'],
  ]);

  return {
    room: { ...playing, state: stateOf(player('ひろ'), player('さくら')) },
    clientId: 'cid-a',
    pending: [] as LifeState[],
    halted: false,
    animating: false,
    eventUi: { visible: overlays.event ?? false },
    resultUi: { visible: overlays.result ?? false },
    statusUi: { visible: overlays.status ?? false },
    jobUi: { visible: overlays.job ?? false },
    examUi: { visible: overlays.exam ?? false },
    handUi: { visible: overlays.hand ?? false },
    pauseUi: { visible: overlays.pause ?? false },
    tumbling: false,
    cancelled: false,
    mode: null as SpinMode | null,
    setSpinMode(mode: SpinMode) {
      this.mode = mode;
    },
    cancelTumble() {
      this.cancelled = true;
      this.tumbling = false;
    },
    refreshSpin: LifeScene.prototype['refreshSpin'],
  };
}

describe('refreshSpin', () => {
  it('arms ルーレット on your own turn with nothing in the way', () => {
    const scene = fakeSpinScene({});

    scene.refreshSpin();

    expect(scene.mode).toBe('roll');
  });

  it('offers なげる！ while the die is tumbling on your turn', () => {
    const scene = fakeSpinScene({});
    scene.tumbling = true;

    scene.refreshSpin();

    expect(scene.mode).toBe('throw');
    expect(scene.cancelled).toBe(false);
  });

  it('leaves it disabled while the status panel is open', () => {
    const scene = fakeSpinScene({ status: true });

    scene.refreshSpin();

    expect(scene.mode).toBe('disabled');
  });

  it('takes a tumbling die down when a panel opens over it', () => {
    const scene = fakeSpinScene({ status: true });
    scene.tumbling = true;

    scene.refreshSpin();

    expect(scene.cancelled).toBe(true);
    expect(scene.mode).toBe('disabled');
  });

  it('leaves it disabled and cancels a tumbling die under the exam modal', () => {
    const scene = fakeSpinScene({ exam: true });
    scene.tumbling = true;

    scene.refreshSpin();

    expect(scene.cancelled).toBe(true);
    expect(scene.mode).toBe('disabled');
  });

  it('leaves it disabled under the event popup and the result panel', () => {
    const underEvent = fakeSpinScene({ event: true });
    const underResult = fakeSpinScene({ result: true });

    underEvent.refreshSpin();
    underResult.refreshSpin();

    expect(underEvent.mode).toBe('disabled');
    expect(underResult.mode).toBe('disabled');
  });

  it('leaves it disabled while きゅうけい is open', () => {
    const scene = fakeSpinScene({ pause: true });

    scene.refreshSpin();

    expect(scene.mode).toBe('disabled');
  });

  it('leaves it disabled on a room this device can no longer trust', () => {
    const scene = fakeSpinScene({});
    scene.halted = true;

    scene.refreshSpin();

    expect(scene.mode).toBe('disabled');
  });

  it('leaves it disabled when it is not your turn', () => {
    const scene = fakeSpinScene({});
    scene.clientId = 'cid-c';

    scene.refreshSpin();

    expect(scene.mode).toBe('disabled');
  });

  it('leaves it disabled while a turn is animating, without touching the die', () => {
    const scene = fakeSpinScene({});
    scene.animating = true;

    scene.refreshSpin();

    expect(scene.mode).toBe('disabled');
    expect(scene.cancelled).toBe(false);
  });

  it('takes a tumbling die down when the turn is no longer yours', () => {
    const scene = fakeSpinScene({});
    scene.clientId = 'cid-c';
    scene.tumbling = true;

    scene.refreshSpin();

    expect(scene.cancelled).toBe(true);
    expect(scene.mode).toBe('disabled');
  });
});

function fakeTumbleScene(tumbling: boolean) {
  return {
    tumbling,
    stopTumbleTicker: vi.fn(),
    hideDie: vi.fn(),
    refreshRestButton() {},
    cancelTumble: LifeScene.prototype['cancelTumble'],
  };
}

describe('cancelTumble', () => {
  it('takes down a die tumbling in hand', () => {
    const scene = fakeTumbleScene(true);

    scene.cancelTumble();

    expect(scene.tumbling).toBe(false);
    expect(scene.hideDie).toHaveBeenCalled();
    expect(scene.stopTumbleTicker).toHaveBeenCalled();
  });

  it('leaves a die that is no longer in hand alone', () => {
    const scene = fakeTumbleScene(false);

    scene.cancelTumble();

    expect(scene.hideDie).not.toHaveBeenCalled();
  });
});

function fakePanelScene() {
  const button = () => ({
    interactive: false,
    setInteractive() {
      this.interactive = true;
      return this;
    },
    disableInteractive() {
      this.interactive = false;
      return this;
    },
  });
  const panel = () => ({
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  });

  const overlayPiece = () => ({
    setAlpha() {
      return this;
    },
    setScale() {
      return this;
    },
  });

  const dimPiece = () => ({
    ...overlayPiece(),
    ...button(),
  });

  return {
    cue: LifeScene.prototype['cue'],
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    clientId: 'cid-a',
    state: stateOf(player('ひろ'), player('さくら')),
    pending: [] as LifeState[],
    halted: false,
    animating: false,
    spinMode: null as SpinMode | null,
    tumbling: false,
    tweens: { killTweensOf: vi.fn(), add: vi.fn() },
    time: { delayedCall: vi.fn() },
    confetti: { start: vi.fn(), stop: vi.fn() },
    bgmWanted: true,
    bgmTheme: 0,
    silenceBgm: LifeScene.prototype['silenceBgm'],
    eventUi: panel(),
    resultUi: panel(),
    statusUi: panel(),
    jobUi: panel(),
    examUi: panel(),
    handUi: panel(),
    pauseUi: panel(),
    pauseDim: dimPiece(),
    pauseInner: overlayPiece(),
    eventDim: overlayPiece(),
    eventInner: overlayPiece(),
    resultDim: overlayPiece(),
    resultInner: overlayPiece(),
    statusDim: overlayPiece(),
    statusInner: overlayPiece(),
    jobDim: overlayPiece(),
    jobInner: overlayPiece(),
    jobRows: [] as { button: ReturnType<typeof button> }[],
    examDim: overlayPiece(),
    examInner: overlayPiece(),
    examButton: button(),
    handDim: overlayPiece(),
    handInner: overlayPiece(),
    handButtons: [] as ReturnType<typeof button>[],
    closeHandButton: button(),
    handMode: 'hand' as 'hand' | 'target' | 'shield',
    pendingCard: null as unknown,
    nextButton: button(),
    eventSpinner: fakeSpinner(),
    resetButton: button(),
    toMenuButton: button(),
    closeStatusButton: button(),
    boardResetButton: button(),
    pauseMenuButton: button(),
    closePauseButton: button(),
    statusButton: button(),
    cardsButton: button(),
    renderExam: vi.fn(),
    renderHandPanel: vi.fn(),
    setExamActive: LifeScene.prototype['setExamActive'],
    setHandActive: LifeScene.prototype['setHandActive'],
    renderStatus: vi.fn(),
    setSpinMode(mode: SpinMode) {
      this.spinMode = mode;
    },
    cancelTumble() {
      this.tumbling = false;
    },
    refreshSpin: LifeScene.prototype['refreshSpin'],
    refreshJobChoice: LifeScene.prototype['refreshJobChoice'],
    refreshExam() {},
    refreshBoardButtons: LifeScene.prototype['refreshBoardButtons'],
    refreshCardsButton() {},
    refreshRestButton() {},
    closeCoveredStatus: LifeScene.prototype['closeCoveredStatus'],
    closeCoveredHand: LifeScene.prototype['closeCoveredHand'],
    closeCoveredPause: LifeScene.prototype['closeCoveredPause'],
    setStatusActive: LifeScene.prototype['setStatusActive'],
    setEventActive: LifeScene.prototype['setEventActive'],
    setSpinnerActive: LifeScene.prototype['setSpinnerActive'],
    setResultActive: LifeScene.prototype['setResultActive'],
    setPauseActive: LifeScene.prototype['setPauseActive'],
    renderJobChoice: vi.fn(),
    setJobActive: LifeScene.prototype['setJobActive'],
  };
}

function fakeBgmScene(stage: number) {
  return {
    state: { ...stateOf(player('ひろ')), stage },
    halted: false,
    bgmWanted: true,
    bgmTheme: -1,
    onPointerDown: LifeScene.prototype['onPointerDown'],
    syncBgm: LifeScene.prototype['syncBgm'],
    hushAudio: LifeScene.prototype['hushAudio'],
    silenceBgm: LifeScene.prototype['silenceBgm'],
  };
}

describe('the board’s cues', () => {
  const cue = LifeScene.prototype['cue'];

  it('plays what the beat asks for', () => {
    vi.mocked(playSfx).mockClear();

    cue.call({ halted: false } as never, HOP);

    expect(playSfx).toHaveBeenCalledWith(HOP);
  });

  it('is mute while the board is halted', () => {
    vi.mocked(playSfx).mockClear();

    cue.call({ halted: true } as never, HOP);

    expect(playSfx).not.toHaveBeenCalled();
  });
});

describe('the board’s music', () => {
  it('starts on the first tap, at the stage the board is on', () => {
    const scene = fakeBgmScene(4);
    vi.mocked(startBgm).mockClear();

    scene.onPointerDown();

    expect(startBgm).toHaveBeenCalledTimes(1);
    expect(startBgm).toHaveBeenCalledWith(lifeBgmLoop(4));
  });

  it('leaves a tune alone while the stage keeps its theme', () => {
    const scene = fakeBgmScene(0);
    scene.onPointerDown();
    vi.mocked(startBgm).mockClear();

    scene.syncBgm(1);
    scene.syncBgm(2);

    expect(startBgm).not.toHaveBeenCalled();
  });

  it('swaps the tune where the stage turns the theme over', () => {
    const scene = fakeBgmScene(2);
    scene.onPointerDown();
    vi.mocked(startBgm).mockClear();

    scene.syncBgm(3);

    expect(startBgm).toHaveBeenCalledWith(lifeBgmLoop(3));
  });

  it('does not start over a board the room error has frozen', () => {
    const scene = fakeBgmScene(0);
    scene.halted = true;
    vi.mocked(startBgm).mockClear();

    scene.onPointerDown();

    expect(startBgm).not.toHaveBeenCalled();
  });

  it('takes the tune back when the room recovers', () => {
    const scene = fakeBgmScene(3);
    scene.onPointerDown();
    scene.halted = true;
    scene.hushAudio();
    vi.mocked(startBgm).mockClear();

    scene.halted = false;
    scene.syncBgm(3);

    expect(startBgm).toHaveBeenCalledWith(lifeBgmLoop(3));
  });

  it('stays down once the result has silenced it, however often the board is tapped', () => {
    const scene = fakeBgmScene(4);
    scene.onPointerDown();
    scene.silenceBgm();
    vi.mocked(startBgm).mockClear();

    scene.onPointerDown();
    scene.onPointerDown();
    scene.syncBgm(4);

    expect(startBgm).not.toHaveBeenCalled();
  });
});

describe('panels that cover each other', () => {
  it('closes the status panel when an event popup opens', () => {
    const scene = fakePanelScene();
    scene.setStatusActive(true);

    scene.setEventActive(true);

    expect(scene.statusUi.visible).toBe(false);
    expect(scene.closeStatusButton.interactive).toBe(false);
  });

  it('closes the status panel when the result panel opens', () => {
    const scene = fakePanelScene();
    scene.setStatusActive(true);

    scene.setResultActive(true);

    expect(scene.statusUi.visible).toBe(false);
    expect(scene.resetButton.interactive).toBe(true);
  });

  it('leaves ルーレット disabled through the handover', () => {
    const scene = fakePanelScene();
    scene.setStatusActive(true);

    scene.setEventActive(true);

    expect(scene.spinMode).toBe('disabled');
  });

  it('does not reopen the status panel when a popup closes', () => {
    const scene = fakePanelScene();
    scene.setStatusActive(true);
    scene.setEventActive(true);

    scene.setEventActive(false);

    expect(scene.statusUi.visible).toBe(false);
    expect(scene.statusButton.interactive).toBe(true);
  });

  it('closes the カード panel when an event popup opens', () => {
    const scene = fakePanelScene();
    scene.handUi.setVisible(true);

    scene.setEventActive(true);

    expect(scene.handUi.visible).toBe(false);
  });

  it('closes the カード panel when the result panel opens', () => {
    const scene = fakePanelScene();
    scene.handUi.setVisible(true);

    scene.setResultActive(true);

    expect(scene.handUi.visible).toBe(false);
    expect(scene.resetButton.interactive).toBe(true);
  });

  it('takes the music down when the result panel opens', () => {
    const scene = fakePanelScene();

    scene.setResultActive(true);

    expect(scene.bgmWanted).toBe(false);
  });

  it('opens the panel without spending the celebration on it', () => {
    const scene = fakePanelScene();
    vi.mocked(playSfx).mockClear();

    scene.setResultActive(true);

    expect(scene.resultUi.visible).toBe(true);
    expect(scene.confetti.start).not.toHaveBeenCalled();
    expect(playSfx).not.toHaveBeenCalled();
    expect(scene.bgmWanted).toBe(false);
  });

  it.each([
    ['event', 'setEventActive'],
    ['result', 'setResultActive'],
    ['status', 'setStatusActive'],
    ['job', 'setJobActive'],
    ['exam', 'setExamActive'],
    ['hand', 'setHandActive'],
  ] as const)('closes きゅうけい when the %s panel opens', (_name, method) => {
    const scene = fakePanelScene();
    scene.setPauseActive(true);

    scene[method](true);

    expect(scene.pauseUi.visible).toBe(false);
    expect(scene.pauseMenuButton.interactive).toBe(false);
    expect(scene.closePauseButton.interactive).toBe(false);
  });

  it('does not reopen きゅうけい when a popup closes', () => {
    const scene = fakePanelScene();
    scene.setPauseActive(true);
    scene.setEventActive(true);

    scene.setEventActive(false);

    expect(scene.pauseUi.visible).toBe(false);
  });

  it.each([
    ['event', 'eventUi'],
    ['status', 'statusUi'],
    ['hand', 'handUi'],
    ['job', 'jobUi'],
    ['exam', 'examUi'],
    ['result', 'resultUi'],
  ] as const)('opens きゅうけい over the %s panel, arming its dim', (_name, key) => {
    const scene = fakePanelScene();
    scene[key].setVisible(true);

    scene.setPauseActive(true);

    expect(scene.pauseUi.visible).toBe(true);
    expect(scene.pauseDim.interactive).toBe(true);
  });

  it('opens きゅうけい normally when nothing else is open', () => {
    const scene = fakePanelScene();

    scene.setPauseActive(true);

    expect(scene.pauseUi.visible).toBe(true);
  });

  it('disarms the dim when きゅうけい closes', () => {
    const scene = fakePanelScene();
    scene.setPauseActive(true);

    scene.setPauseActive(false);

    expect(scene.pauseDim.interactive).toBe(false);
  });
});

describe('きゅうけい keeps the recovery reset reachable', () => {
  it.each([
    ['event', 'eventUi'],
    ['job', 'jobUi'],
    ['exam', 'examUi'],
  ] as const)('arms リセット through きゅうけい while the %s modal is stuck open', (_name, key) => {
    const scene = fakePanelScene();
    scene[key].setVisible(true);

    scene.setPauseActive(true);

    expect(scene.pauseUi.visible).toBe(true);
    expect(scene.boardResetButton.interactive).toBe(true);
  });

  it.each([
    ['result', 'resultUi'],
    ['status', 'statusUi'],
    ['hand', 'handUi'],
  ] as const)(
    'leaves リセット dead through きゅうけい while the %s panel covers it',
    (_name, key) => {
      const scene = fakePanelScene();
      scene[key].setVisible(true);

      scene.setPauseActive(true);

      expect(scene.pauseUi.visible).toBe(true);
      expect(scene.boardResetButton.interactive).toBe(false);
    },
  );
});

function fakeEventScene() {
  return {
    statCells: Array.from({ length: 6 }, () => ({ value: fakeText(), delta: fakeText() })),
    eventOthers: fakeText(),
    renderEventStats: LifeScene.prototype['renderEventStats'],
  };
}

describe('renderEventStats', () => {
  it('draws all six stats, not only the ones the event touched', () => {
    const scene = fakeEventScene();

    scene.renderEventStats(applyEffects(START_STATS, { money: 300 }), {
      label: 'x',
      effects: { money: 300 },
    });

    expect(scene.statCells.map((cell) => cell.value.text)).toEqual([
      'お金 400',
      '賢さ 0',
      '美容 0',
      '芸術 0',
      '運動 0',
      'ストレス 0',
    ]);
  });

  it('hangs a signed delta off the stats the event moved, and nothing off the rest', () => {
    const scene = fakeEventScene();

    scene.renderEventStats(applyEffects(START_STATS, { money: 300, stress: -10 }), {
      label: 'x',
      effects: { money: 300, stress: -10 },
    });

    expect(scene.statCells[0].delta.text).toBe('+300');
    expect(scene.statCells[0].delta.visible).toBe(true);
    expect(scene.statCells[5].delta.text).toBe('-10');
    expect(scene.statCells[1].delta.text).toBe('');
    expect(scene.statCells[1].delta.visible).toBe(false);
  });

  it('colours a delta by whether it is good news, not by its sign', () => {
    const scene = fakeEventScene();

    scene.renderEventStats(applyEffects(START_STATS, { money: -40, stress: -10 }), {
      label: 'x',
      effects: { money: -40, stress: -10 },
    });

    expect(scene.statCells[0].delta.color).toBe(LOSS);
    expect(scene.statCells[5].delta.color).toBe(GAIN);
  });

  it('dims the stats the event left alone', () => {
    const scene = fakeEventScene();

    scene.renderEventStats(applyEffects(START_STATS, { money: 300 }), {
      label: 'x',
      effects: { money: 300 },
    });

    expect(scene.statCells[0].value.color).toBe('#22406b');
    expect(scene.statCells[1].value.color).toBe(DIM_INK_CSS);
  });

  it('rewrites every cell on a second event', () => {
    const scene = fakeEventScene();

    scene.renderEventStats(applyEffects(START_STATS, { money: 300 }), {
      label: 'x',
      effects: { money: 300 },
    });
    scene.renderEventStats(applyEffects(START_STATS, { smart: 25 }), {
      label: 'x',
      effects: { smart: 25 },
    });

    expect(scene.statCells[0].delta.visible).toBe(false);
    expect(scene.statCells[0].delta.text).toBe('');
    expect(scene.statCells[1].delta.text).toBe('+25');
  });

  it('writes the crowd line for an interaction event, and blanks it otherwise', () => {
    const scene = fakeEventScene();

    scene.renderEventStats(applyEffects(START_STATS, { money: 60 }), {
      label: 'x',
      effects: { money: 60 },
      others: { money: -20 },
    });
    expect(scene.eventOthers.text).toBe('みんな お金 -20');

    scene.renderEventStats(applyEffects(START_STATS, { smart: 25 }), {
      label: 'x',
      effects: { smart: 25 },
    });
    expect(scene.eventOthers.text).toBe('');
  });
});

const ADVANCE_EVENT = { label: 'たからくじが当たった', effects: { money: 300 } };

function turnAt(step: RevealStep): TurnLog {
  return { player: 0, roll: 3, from: 0, to: 3, event: ADVANCE_EVENT, advancedFrom: null, step };
}

function stateAt(step: RevealStep): LifeState {
  return {
    players: [player('ひろ'), player('さくら')],
    turn: 1,
    stage: 0,
    last: turnAt(step),
    finished: false,
    seq: 0,
  };
}

function fakeAdvanceScene(clientId: string) {
  const eventButton = () => ({
    visible: false,
    interactive: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
    setInteractive() {
      this.interactive = true;
      return this;
    },
    disableInteractive() {
      this.interactive = false;
      return this;
    },
  });
  const panel = () => ({
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  });
  const overlayPiece = () => ({
    setAlpha() {
      return this;
    },
    setScale() {
      return this;
    },
  });

  return {
    room: {
      ...room([
        [0, 'cid-a'],
        [2, 'cid-c'],
      ]),
      state: stateAt(0),
    },
    clientId,
    state: stateAt(0),
    pending: [] as LifeState[],
    halted: false,
    animating: false,
    tumbling: false,
    spinMode: null as SpinMode | null,
    tweens: { killTweensOf: vi.fn(), add: vi.fn() },
    statCells: Array.from({ length: 6 }, () => ({ value: fakeText(), delta: fakeText() })),
    eventOthers: fakeText(),
    nextButton: eventButton(),
    nextLabel: fakeText(),
    eventSpinner: fakeSpinner(),
    eventUi: panel(),
    resultUi: panel(),
    statusUi: panel(),
    jobUi: panel(),
    examUi: panel(),
    handUi: panel(),
    pauseUi: panel(),
    eventDim: overlayPiece(),
    eventInner: overlayPiece(),
    boardResetButton: eventButton(),
    statusButton: eventButton(),
    cardsButton: eventButton(),
    setHandActive(active: boolean) {
      this.handUi.setVisible(active);
    },
    finishTurn: vi.fn(),
    setSpinMode(mode: SpinMode) {
      this.spinMode = mode;
    },
    cancelTumble() {
      this.tumbling = false;
    },
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    isSameTurn: LifeScene.prototype['isSameTurn'],
    renderEventStats: LifeScene.prototype['renderEventStats'],
    renderEventPanel: LifeScene.prototype['renderEventPanel'],
    setSpinnerActive: LifeScene.prototype['setSpinnerActive'],
    refreshBoardButtons: LifeScene.prototype['refreshBoardButtons'],
    refreshCardsButton() {},
    refreshRestButton() {},
    closeCoveredStatus: LifeScene.prototype['closeCoveredStatus'],
    closeCoveredHand: LifeScene.prototype['closeCoveredHand'],
    closeCoveredPause: LifeScene.prototype['closeCoveredPause'],
    setEventActive: LifeScene.prototype['setEventActive'],
    refreshSpin: LifeScene.prototype['refreshSpin'],
    playTurn: LifeScene.prototype['playTurn'],
  };
}

describe('isSameTurn', () => {
  it('treats a same-tuple log at a different stage as a new turn, not a further step', () => {
    const scene = fakeAdvanceScene('cid-a');

    expect(scene.isSameTurn(turnAt(0), 0)).toBe(true);
    expect(scene.isSameTurn(turnAt(0), 1)).toBe(false);
  });

  it('treats a same-tuple log as a new turn when one side is a stage-closing spin', () => {
    const scene = fakeAdvanceScene('cid-a');
    const closingFrom = GOAL_INDEX - 5;
    scene.state = {
      ...stateAt(2),
      stage: 1,
      last: {
        player: 0,
        roll: 6,
        from: closingFrom,
        to: GOAL_INDEX,
        event: null,
        advancedFrom: 0,
        step: 2,
      },
    };
    const closingSpinTuple: TurnLog = {
      player: 0,
      roll: 6,
      from: closingFrom,
      to: GOAL_INDEX,
      event: null,
      advancedFrom: null,
      step: 0,
    };

    expect(scene.isSameTurn(closingSpinTuple, 1)).toBe(false);
  });
});

describe('playTurn, on a further step of the turn already drawn', () => {
  it('re-opens a popup that was closed underneath it', () => {
    const scene = fakeAdvanceScene('cid-a');
    const done = vi.fn();

    scene.playTurn(stateAt(1), done);

    expect(scene.eventUi.visible).toBe(true);
    expect(scene.nextButton.visible).toBe(true);
    expect(scene.nextButton.interactive).toBe(true);
    expect(done).toHaveBeenCalled();
  });

  it('leaves ルーレット disabled for the next player once the popup is back up', () => {
    const scene = fakeAdvanceScene('cid-c');

    scene.playTurn(stateAt(1), vi.fn());
    scene.refreshSpin();

    expect(scene.spinMode).toBe('disabled');
  });

  it('re-opens without a button for a player who did not throw', () => {
    const scene = fakeAdvanceScene('cid-c');

    scene.playTurn(stateAt(1), vi.fn());

    expect(scene.eventUi.visible).toBe(true);
    expect(scene.nextButton.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('reveals the stat cells at step 1', () => {
    const scene = fakeAdvanceScene('cid-a');

    scene.playTurn(stateAt(1), vi.fn());

    expect(scene.statCells.every((cell) => cell.value.visible)).toBe(true);
    expect(scene.statCells[0].delta.text).toBe('+300');
    expect(scene.statCells[0].delta.visible).toBe(true);
  });

  it('closes the popup at step 2', () => {
    const scene = fakeAdvanceScene('cid-a');
    scene.playTurn(stateAt(1), vi.fn());

    scene.playTurn(stateAt(2), vi.fn());

    expect(scene.eventUi.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
    expect(scene.finishTurn).toHaveBeenCalled();
  });
});

function fakeRevealScene(clientId: string) {
  return {
    cue: LifeScene.prototype['cue'],
    ...fakeAdvanceScene(clientId),
    syncTokens: vi.fn(),
    renderEventContent: vi.fn(),
    starBurst: { explode: vi.fn() },
    puffBurst: { explode: vi.fn() },
    reveal: LifeScene.prototype['reveal'],
    revealLanding: LifeScene.prototype['revealLanding'],
  };
}

describe('reveal, on a turn minted by a client that predates step', () => {
  it('does not open the event popup for a legacy log', () => {
    const scene = fakeRevealScene('cid-c');
    const legacyLog = turnAt(undefined as unknown as RevealStep);
    const legacyState = stateAt(undefined as unknown as RevealStep);
    const done = vi.fn();

    scene.reveal(legacyLog, legacyState, done);

    expect(scene.eventUi.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('leaves ルーレット armed for the next player instead of disabled', () => {
    const scene = fakeRevealScene('cid-c');
    const legacyLog = turnAt(undefined as unknown as RevealStep);
    const legacyState = stateAt(undefined as unknown as RevealStep);

    scene.reveal(legacyLog, legacyState, vi.fn());
    scene.refreshSpin();

    expect(scene.spinMode).toBe('roll');
  });
});

function turnB(event: TurnLog['event'], step: RevealStep): TurnLog {
  return { player: 1, roll: 2, from: 3, to: 5, event, advancedFrom: null, step };
}

function stateB(event: TurnLog['event'], step: RevealStep): LifeState {
  return {
    players: [player('ひろ'), player('さくら')],
    turn: 0,
    stage: 0,
    last: turnB(event, step),
    finished: false,
    seq: 0,
  };
}

describe('reveal, retiring a stale popup left by an earlier turn', () => {
  it('hides a stale popup when the new turn has no event', () => {
    const scene = fakeRevealScene('cid-c');
    scene.eventUi.visible = true;
    const log = turnB(null, 2);
    const done = vi.fn();

    scene.reveal(log, stateB(null, 2), done);

    expect(scene.eventUi.visible).toBe(false);
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('arms ルーレット for the next player once the eventless turn retires the stale popup', () => {
    const scene = fakeRevealScene('cid-c');
    scene.eventUi.visible = true;

    scene.reveal(turnB(null, 2), stateB(null, 2), vi.fn());
    scene.refreshSpin();

    expect(scene.spinMode).toBe('roll');
  });

  it('hides a stale popup when the new turn arrives already closed', () => {
    const scene = fakeRevealScene('cid-c');
    scene.eventUi.visible = true;
    const log = turnB(ADVANCE_EVENT, 2);
    const done = vi.fn();

    scene.reveal(log, stateB(ADVANCE_EVENT, 2), done);

    expect(scene.eventUi.visible).toBe(false);
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('arms ルーレット for the next player once the already-closed turn retires the stale popup', () => {
    const scene = fakeRevealScene('cid-c');
    scene.eventUi.visible = true;

    scene.reveal(turnB(ADVANCE_EVENT, 2), stateB(ADVANCE_EVENT, 2), vi.fn());
    scene.refreshSpin();

    expect(scene.spinMode).toBe('roll');
  });
});

describe('reveal, on a shielded landing', () => {
  it('closes the カード panel before playing the shield splash', () => {
    const scene = { ...fakeRevealScene('cid-a'), playSplash: vi.fn() };
    scene.handUi.setVisible(true);
    const log: TurnLog = { ...turnAt(0), event: null, shielded: true };
    const state: LifeState = { ...stateAt(0), last: log };

    scene.reveal(log, state, vi.fn());

    expect(scene.handUi.visible).toBe(false);
  });
});

describe('reveal, on a カードマス landing over a full hand', () => {
  it('plays the full-hand splash instead of finishing silently', () => {
    const scene = { ...fakeRevealScene('cid-a'), playSplash: vi.fn() };
    const log: TurnLog = { ...turnAt(0), event: null, handFull: true };
    const state: LifeState = { ...stateAt(0), last: log };

    scene.reveal(log, state, vi.fn());

    expect(scene.playSplash).toHaveBeenCalledWith('てもちがいっぱい', expect.any(Function));
    expect(scene.finishTurn).not.toHaveBeenCalled();
  });

  it('closes the カード panel and ステータス before playing the splash', () => {
    const scene = {
      ...fakeRevealScene('cid-a'),
      playSplash: vi.fn(),
      setStatusActive(active: boolean) {
        this.statusUi.setVisible(active);
      },
    };
    scene.handUi.setVisible(true);
    scene.statusUi.setVisible(true);
    const log: TurnLog = { ...turnAt(0), event: null, handFull: true };
    const state: LifeState = { ...stateAt(0), last: log };

    scene.reveal(log, state, vi.fn());

    expect(scene.handUi.visible).toBe(false);
    expect(scene.statusUi.visible).toBe(false);
  });

  it('plays the shield splash when a log carries both', () => {
    const scene = { ...fakeRevealScene('cid-a'), playSplash: vi.fn() };
    const log: TurnLog = { ...turnAt(0), event: null, shielded: true, handFull: true };
    const state: LifeState = { ...stateAt(0), last: log };

    scene.reveal(log, state, vi.fn());

    expect(scene.playSplash).toHaveBeenCalledWith('おまもりはつどう', expect.any(Function));
  });
});

describe('reveal, on a カードマス landing', () => {
  it('plays the draw splash naming the card, instead of finishing silently', () => {
    const scene = { ...fakeRevealScene('cid-a'), playSplash: vi.fn() };
    const log: TurnLog = { ...turnAt(0), event: null, bought: 'boots' };
    const state: LifeState = { ...stateAt(0), last: log };

    scene.reveal(log, state, vi.fn());

    expect(scene.playSplash).toHaveBeenCalledWith(
      'カードをひいた\nスピードくつ',
      expect.any(Function),
    );
    expect(scene.finishTurn).not.toHaveBeenCalled();
  });

  it('closes the カード panel and ステータス before playing the draw splash', () => {
    const scene = {
      ...fakeRevealScene('cid-a'),
      playSplash: vi.fn(),
      setStatusActive(active: boolean) {
        this.statusUi.setVisible(active);
      },
    };
    scene.handUi.setVisible(true);
    scene.statusUi.setVisible(true);
    const log: TurnLog = { ...turnAt(0), event: null, bought: 'boots' };
    const state: LifeState = { ...stateAt(0), last: log };

    scene.reveal(log, state, vi.fn());

    expect(scene.handUi.visible).toBe(false);
    expect(scene.statusUi.visible).toBe(false);
  });

  it('finishes silently, without an empty splash, when bought names no known card', () => {
    const scene = { ...fakeRevealScene('cid-a'), playSplash: vi.fn() };
    const log: TurnLog = { ...turnAt(0), event: null, bought: 'ninja' };
    const state: LifeState = { ...stateAt(0), last: log };
    const done = vi.fn();

    expect(() => scene.reveal(log, state, done)).not.toThrow();

    expect(scene.playSplash).not.toHaveBeenCalled();
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });
});

function fakeClock() {
  const timers: { fire: () => void; removed: boolean }[] = [];

  return {
    timers,
    delayedCall(_delay: number, fire: () => void) {
      const timer = {
        fire,
        removed: false,
        remove() {
          this.removed = true;
        },
      };
      timers.push(timer);
      return timer;
    },
  };
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function fakeErrorScene(clientId: string) {
  return {
    ...fakeAdvanceScene(clientId),
    generation: 1,
    leaving: false,
    commitAttempt: 0,
    restButton: {
      interactive: false,
      disableInteractive() {
        this.interactive = false;
        return this;
      },
    },
    turnText: fakeText(),
    time: fakeClock(),
    setJobActive(_active: boolean) {},
    setExamActive(_active: boolean) {},
    setHandActive(_active: boolean) {},
    bgmTheme: 0,
    hushAudio: LifeScene.prototype['hushAudio'],
    onError: LifeScene.prototype['onError'],
    advanceEvent: LifeScene.prototype['advanceEvent'],
    rearmNextButton: LifeScene.prototype['rearmNextButton'],
    commitOrRestore: LifeScene.prototype['commitOrRestore'],
    takeTurn: LifeScene.prototype['takeTurn'],
  };
}

function fakeSplashScene() {
  const tweens: { onComplete?: () => void }[] = [];
  const timers: (() => void)[] = [];
  const text = {
    setOrigin: () => text,
    setAlpha: () => text,
    setDepth: () => text,
    destroy: vi.fn(),
  };

  return {
    halted: false,
    text,
    add: { text: vi.fn(() => text) },
    tweens: {
      add: vi.fn((config: { onComplete?: () => void }) => {
        tweens.push(config);
        return config;
      }),
    },
    time: { delayedCall: vi.fn((_delay: number, fire: () => void) => timers.push(fire)) },
    run(this: { halted: boolean }, between: () => void) {
      tweens[0].onComplete?.();
      timers[0]();
      between();
      tweens[1].onComplete?.();
    },
    holdSplash: LifeScene.prototype['holdSplash'],
  };
}

describe('holdSplash', () => {
  it('reports the halt that landed during the fade-out, not the one before it', () => {
    const scene = fakeSplashScene();
    const resume = vi.fn();

    scene.holdSplash('きゅうりょう', resume);
    scene.run(() => {
      scene.halted = true;
    });

    expect(resume).toHaveBeenCalledWith(true);
  });

  it('reports a clean beat as clean', () => {
    const scene = fakeSplashScene();
    const resume = vi.fn();

    scene.holdSplash('きゅうりょう', resume);
    scene.run(() => {});

    expect(resume).toHaveBeenCalledWith(false);
    expect(scene.text.destroy).toHaveBeenCalled();
  });

  it('skips the fade-out when the halt landed during the hold', () => {
    const scene = fakeSplashScene();
    const resume = vi.fn();

    scene.holdSplash('きゅうりょう', resume);
    scene.halted = true;
    scene.tweens.add.mock.calls[0][0].onComplete?.();
    scene.time.delayedCall.mock.calls[0][1]();

    expect(resume).toHaveBeenCalledWith(true);
    expect(scene.tweens.add).toHaveBeenCalledTimes(1);
  });
});

describe('reveal, on a walk that collected a salary', () => {
  const paidTurn = (over: Partial<TurnLog> = {}): TurnLog => ({
    ...turnAt(0),
    paid: 120,
    ...over,
  });

  it('holds the salary splash before opening the landing popup', () => {
    const order: string[] = [];
    const scene = {
      ...fakeRevealScene('cid-a'),
      holdSplash: vi.fn((text: string, resume: (halted: boolean) => void) => {
        order.push(`splash:${text}`);
        resume(false);
      }),
      renderEventContent: vi.fn(() => order.push('popup')),
    };
    const log = paidTurn();

    scene.reveal(log, { ...stateAt(0), last: log }, vi.fn());

    expect(order).toEqual(['splash:ひろに\nきゅうりょう\nお金 +120', 'popup']);
    expect(scene.eventUi.visible).toBe(true);
  });

  it('plays the salary even when the landing itself deals nothing', () => {
    const scene = {
      ...fakeRevealScene('cid-a'),
      holdSplash: vi.fn((_text: string, resume: (halted: boolean) => void) => resume(false)),
    };
    const log = paidTurn({ event: null, step: 2 });
    const done = vi.fn();

    scene.reveal(log, { ...stateAt(2), last: log }, done);

    expect(scene.holdSplash).toHaveBeenCalled();
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('closes the カード panel and ステータス before the salary splash', () => {
    const scene = {
      ...fakeRevealScene('cid-a'),
      holdSplash: vi.fn(),
      setStatusActive(active: boolean) {
        this.statusUi.setVisible(active);
      },
    };
    scene.handUi.setVisible(true);
    scene.statusUi.setVisible(true);
    const log = paidTurn();

    scene.reveal(log, { ...stateAt(0), last: log }, vi.fn());

    expect(scene.handUi.visible).toBe(false);
    expect(scene.statusUi.visible).toBe(false);
  });

  it('drains the queue without opening the popup when halted mid-splash', () => {
    const scene = {
      ...fakeRevealScene('cid-a'),
      holdSplash: vi.fn((_text: string, resume: (halted: boolean) => void) => resume(true)),
    };
    const log = paidTurn();
    const done = vi.fn();

    scene.reveal(log, { ...stateAt(0), last: log }, done);

    expect(scene.renderEventContent).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('leaves a walk that collected nothing untouched', () => {
    const scene = { ...fakeRevealScene('cid-a'), holdSplash: vi.fn() };
    const log = turnAt(0);

    scene.reveal(log, stateAt(0), vi.fn());

    expect(scene.holdSplash).not.toHaveBeenCalled();
    expect(scene.eventUi.visible).toBe(true);
  });
});

describe('onError, with an event popup open', () => {
  it('hides an open event popup', () => {
    const scene = fakeErrorScene('cid-c');
    scene.eventUi.visible = true;

    scene.onError();

    expect(scene.eventUi.visible).toBe(false);
  });

  it('takes つぎへ away from the thrower', () => {
    const scene = fakeErrorScene('cid-a');
    scene.eventUi.visible = true;
    scene.nextButton.setVisible(true).setInteractive();

    scene.onError();

    expect(scene.nextButton.interactive).toBe(false);
  });

  it('brings ステータス back for a player frozen under the popup', () => {
    const scene = fakeErrorScene('cid-c');
    scene.eventUi.visible = true;
    scene.statusButton.disableInteractive();

    scene.onError();

    expect(scene.statusButton.interactive).toBe(true);
  });

  it('still latches halted and disables ルーレット', () => {
    const scene = fakeErrorScene('cid-a');
    scene.eventUi.visible = true;

    scene.onError();

    expect(scene.halted).toBe(true);
    expect(scene.spinMode).toBe('disabled');
  });
});

describe('advanceEvent, under a latched error', () => {
  it('refuses to write against a room this device has latched as untrusted', () => {
    const scene = fakeErrorScene('cid-a');
    vi.mocked(commitRoom).mockReset().mockResolvedValue(true);
    scene.halted = true;

    scene.advanceEvent();

    expect(commitRoom).not.toHaveBeenCalled();
  });

  it('still writes the advance on the ordinary path', () => {
    const scene = fakeErrorScene('cid-a');
    vi.mocked(commitRoom).mockReset().mockResolvedValue(true);

    scene.advanceEvent();

    expect(commitRoom).toHaveBeenCalledTimes(1);
    expect(scene.nextButton.interactive).toBe(false);
  });
});

describe('advanceEvent, when the write never lands', () => {
  function open(clientId: string) {
    const scene = fakeErrorScene(clientId);
    scene.eventUi.visible = true;
    scene.nextButton.setVisible(true).setInteractive();
    return scene;
  }

  it('turns the ring on つぎへ while the write is in flight', () => {
    const scene = open('cid-a');
    vi.mocked(commitRoom)
      .mockReset()
      .mockReturnValue(new Promise<boolean>(() => {}));

    scene.advanceEvent();

    expect(scene.eventSpinner.visible).toBe(true);
    expect(scene.nextLabel.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('takes the ring down once the step it was waiting for arrives', () => {
    const scene = open('cid-a');
    vi.mocked(commitRoom)
      .mockReset()
      .mockReturnValue(new Promise<boolean>(() => {}));
    scene.advanceEvent();

    scene.playTurn(stateAt(1), vi.fn());

    expect(scene.eventSpinner.visible).toBe(false);
    expect(scene.nextLabel.visible).toBe(true);
    expect(scene.nextButton.interactive).toBe(true);
  });

  it('takes the ring down when the popup is retired mid-write', () => {
    const scene = open('cid-a');
    vi.mocked(commitRoom)
      .mockReset()
      .mockReturnValue(new Promise<boolean>(() => {}));
    scene.advanceEvent();

    scene.setEventActive(false);

    expect(scene.eventSpinner.visible).toBe(false);
  });

  it('puts つぎへ back after a rejected write', async () => {
    const scene = open('cid-a');
    vi.mocked(commitRoom).mockReset().mockRejectedValue(new Error('offline'));

    scene.advanceEvent();
    await settle();

    expect(scene.nextButton.interactive).toBe(true);
    expect(scene.nextLabel.text).toBe(RETRY_LABEL);
    expect(scene.eventSpinner.visible).toBe(false);
  });

  it('puts つぎへ back after a write the version guard refused', async () => {
    const scene = open('cid-a');
    vi.mocked(commitRoom).mockReset().mockResolvedValue(false);

    scene.advanceEvent();
    await settle();

    expect(scene.nextButton.interactive).toBe(true);
    expect(scene.nextLabel.text).toBe(RETRY_LABEL);
    expect(scene.eventSpinner.visible).toBe(false);
  });

  it('puts つぎへ back when the write is still in flight at the stall', async () => {
    const scene = open('cid-a');
    vi.mocked(commitRoom)
      .mockReset()
      .mockReturnValue(new Promise<boolean>(() => {}));

    scene.advanceEvent();
    expect(scene.nextButton.interactive).toBe(false);
    scene.time.timers[0].fire();

    expect(scene.nextButton.interactive).toBe(true);
    expect(scene.nextLabel.text).toBe(RETRY_LABEL);
  });

  it('leaves the button alone when the stall finds a room that moved on', () => {
    const scene = open('cid-a');
    vi.mocked(commitRoom)
      .mockReset()
      .mockReturnValue(new Promise<boolean>(() => {}));

    scene.advanceEvent();
    scene.room = { ...scene.room, version: scene.room.version + 1 };
    scene.time.timers[0].fire();

    expect(scene.nextButton.interactive).toBe(false);
  });

  it('ignores a superseded attempt answering while the retry is in flight', async () => {
    const scene = open('cid-a');
    let refuseFirst = (_landed: boolean) => {};
    vi.mocked(commitRoom)
      .mockReset()
      .mockReturnValueOnce(new Promise<boolean>((resolve) => (refuseFirst = resolve)))
      .mockReturnValue(new Promise<boolean>(() => {}));

    scene.advanceEvent();
    scene.time.timers[0].fire();
    scene.advanceEvent();
    expect(scene.eventSpinner.visible).toBe(true);

    refuseFirst(false);
    await settle();

    expect(scene.eventSpinner.visible).toBe(true);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('cancels the stall watchdog once the write lands', async () => {
    const scene = open('cid-a');
    vi.mocked(commitRoom).mockReset().mockResolvedValue(true);

    scene.advanceEvent();
    await settle();

    expect(scene.time.timers[0].removed).toBe(true);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('re-arms ルーレット after a spin the version guard refused', async () => {
    const scene = fakeErrorScene('cid-a');
    scene.room = { ...scene.room, state: { ...stateAt(2), turn: 0 } };
    scene.state = { ...stateAt(2), turn: 0 };
    vi.mocked(commitRoom).mockReset().mockResolvedValue(false);

    scene.takeTurn();
    expect(scene.spinMode).toBe('disabled');
    await settle();

    expect(scene.spinMode).toBe('roll');
  });

  it('takes カード down with the die when a spin is minted', () => {
    const scene = fakeErrorScene('cid-a');
    scene.room = { ...scene.room, state: { ...stateAt(2), turn: 0 } };
    scene.state = { ...stateAt(2), turn: 0 };
    scene.cardsButton.interactive = true;
    vi.mocked(commitRoom).mockReset().mockResolvedValue(true);

    scene.takeTurn();

    expect(scene.cardsButton.interactive).toBe(false);
  });

  it('takes やすむ down with the die when a spin is minted', () => {
    const scene = fakeErrorScene('cid-a');
    scene.room = { ...scene.room, state: { ...stateAt(2), turn: 0 } };
    scene.state = { ...stateAt(2), turn: 0 };
    scene.restButton.interactive = true;
    vi.mocked(commitRoom).mockReset().mockResolvedValue(true);

    scene.takeTurn();

    expect(scene.restButton.interactive).toBe(false);
  });
});

function fakeJobChoiceScene(clientId: string, stage: number) {
  const base = room([
    [0, 'cid-a'],
    [2, 'cid-c'],
  ]);
  return {
    room: { ...base, state: { ...stateOf(player('ひろ'), player('さくら')), stage } },
    clientId,
    pending: [] as LifeState[],
    halted: false,
    animating: false,
    eventUi: { visible: false },
    resultUi: { visible: false },
    jobUi: { visible: false },
    examUi: { visible: false },
    handUi: { visible: false },
    activated: [] as boolean[],
    rendered: 0,
    setJobActive(active: boolean) {
      this.activated.push(active);
      this.jobUi.visible = active;
    },
    renderJobChoice() {
      this.rendered += 1;
    },
    refreshJobChoice: LifeScene.prototype['refreshJobChoice'],
  };
}

describe('refreshJobChoice', () => {
  it('opens for the turn owner with a pending choice', () => {
    const scene = fakeJobChoiceScene('cid-a', JOB_STAGE);

    scene.refreshJobChoice();

    expect(scene.activated).toEqual([true]);
  });

  it('repaints the rows when already open, without reopening', () => {
    const scene = fakeJobChoiceScene('cid-a', JOB_STAGE);
    scene.jobUi.visible = true;

    scene.refreshJobChoice();

    expect(scene.activated).toEqual([]);
    expect(scene.rendered).toBe(1);
  });

  it('does nothing when the modal is closed and nothing is pending', () => {
    const scene = fakeJobChoiceScene('cid-a', 0);

    scene.refreshJobChoice();

    expect(scene.activated).toEqual([]);
    expect(scene.rendered).toBe(0);
  });

  it('closes a modal the room has moved past', () => {
    const scene = fakeJobChoiceScene('cid-c', JOB_STAGE);
    scene.jobUi.visible = true;

    scene.refreshJobChoice();

    expect(scene.activated).toEqual([false]);
  });

  it('stays closed while the exam modal is up', () => {
    const scene = fakeJobChoiceScene('cid-a', JOB_STAGE);
    scene.examUi.visible = true;

    scene.refreshJobChoice();

    expect(scene.activated).toEqual([]);
  });
});

function fakeExamButton() {
  return {
    interactive: false,
    setInteractive() {
      this.interactive = true;
      return this;
    },
    disableInteractive() {
      this.interactive = false;
      return this;
    },
  };
}

function fakeExamScene(clientId: string, stage: number) {
  const base = room([
    [0, 'cid-a'],
    [2, 'cid-c'],
  ]);
  const roomState = { ...stateOf(player('ひろ'), player('さくら')), stage };
  return {
    room: { ...base, state: roomState },
    clientId,
    state: roomState as LifeState,
    pending: [] as LifeState[],
    halted: false,
    animating: false,
    eventUi: { visible: false },
    resultUi: { visible: false },
    jobUi: { visible: false },
    examUi: { visible: false },
    handUi: { visible: false },
    examBar: fakeText(),
    examButton: fakeExamButton(),
    activated: [] as boolean[],
    setExamActive(active: boolean) {
      this.activated.push(active);
      this.examUi.visible = active;
    },
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    renderExam: LifeScene.prototype['renderExam'],
    refreshExam: LifeScene.prototype['refreshExam'],
  };
}

describe('refreshExam', () => {
  it('opens for the turn owner with a pending exam', () => {
    const scene = fakeExamScene('cid-a', UNIVERSITY_STAGE);

    scene.refreshExam();

    expect(scene.activated).toEqual([true]);
  });

  it('repaints the bar when already open, without reopening', () => {
    const scene = fakeExamScene('cid-a', UNIVERSITY_STAGE);
    scene.examUi.visible = true;

    scene.refreshExam();

    expect(scene.activated).toEqual([]);
    expect(scene.examBar.text).toBe(examBarText(START_STATS.smart));
  });

  it('leaves the exam button interactive after a repaint-while-open', () => {
    const scene = fakeExamScene('cid-a', UNIVERSITY_STAGE);
    scene.examUi.visible = true;
    scene.examButton.disableInteractive();

    scene.refreshExam();

    expect(scene.examButton.interactive).toBe(true);
  });

  it('does nothing when the modal is closed and nothing is pending', () => {
    const scene = fakeExamScene('cid-a', 0);

    scene.refreshExam();

    expect(scene.activated).toEqual([]);
  });

  it('closes a modal the room has moved past', () => {
    const scene = fakeExamScene('cid-c', UNIVERSITY_STAGE);
    scene.examUi.visible = true;

    scene.refreshExam();

    expect(scene.activated).toEqual([false]);
  });

  it('stays closed under the job modal', () => {
    const scene = fakeExamScene('cid-a', UNIVERSITY_STAGE);
    scene.jobUi.visible = true;

    scene.refreshExam();

    expect(scene.activated).toEqual([]);
  });
});

function fakeJobRow() {
  return {
    button: {
      interactive: false,
      alpha: 1,
      setAlpha(alpha: number) {
        this.alpha = alpha;
        return this;
      },
      setInteractive() {
        this.interactive = true;
        return this;
      },
      disableInteractive() {
        this.interactive = false;
        return this;
      },
    },
    label: {
      alpha: 1,
      setAlpha(alpha: number) {
        this.alpha = alpha;
        return this;
      },
    },
  };
}

describe('onJobPressed', () => {
  it('a failed write does not re-arm rows under a modal the room closed', async () => {
    vi.mocked(commitRoom).mockReset().mockResolvedValue(false);
    const scene = {
      ...fakeErrorScene('cid-c'),
      jobUi: { visible: true },
      jobRows: Array.from({ length: JOBS.length }, fakeJobRow),
      activated: [] as boolean[],
      setJobActive(active: boolean) {
        this.activated.push(active);
        this.jobUi.visible = active;
      },
      onJobPressed: LifeScene.prototype['onJobPressed'],
      refreshJobChoice: LifeScene.prototype['refreshJobChoice'],
      renderJobChoice: LifeScene.prototype['renderJobChoice'],
      myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    };
    scene.room.state = { ...(scene.room.state as LifeState), stage: JOB_STAGE };

    scene.onJobPressed('freeter');
    expect(scene.jobRows.every((row) => !row.button.interactive)).toBe(true);

    scene.jobUi.visible = false;
    const moved = scene.room.state as LifeState;
    scene.room = {
      ...scene.room,
      state: { ...moved, players: moved.players.map((p) => ({ ...p, job: 'freeter' })) },
    };

    await settle();

    expect(scene.jobRows.every((row) => !row.button.interactive)).toBe(true);
    expect(scene.activated).toEqual([]);
  });
});

function fakeSplashRig() {
  const chainableText = () => {
    const t = {
      setOrigin() {
        return t;
      },
      setAlpha() {
        return t;
      },
      setDepth() {
        return t;
      },
    };
    return t;
  };
  return {
    cue: LifeScene.prototype['cue'],
    add: { text: () => chainableText() },
    tweens: { add: vi.fn() },
    time: { delayedCall: vi.fn() },
    halted: false,
  };
}

function fakeJobChosenScene(clientId: string) {
  const panel = () => ({
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  });
  return {
    ...fakeSplashRig(),
    clientId,
    eventUi: panel(),
    statusUi: panel(),
    handUi: panel(),
    jobUi: panel(),
    setEventActive(active: boolean) {
      this.eventUi.setVisible(active);
    },
    setJobActive(active: boolean) {
      this.jobUi.setVisible(active);
    },
    setStatusActive(active: boolean) {
      this.statusUi.setVisible(active);
    },
    setHandActive(active: boolean) {
      this.handUi.setVisible(active);
    },
    renderStage: vi.fn(),
    syncTokens: vi.fn(),
    finishTurn: vi.fn(),
    playJobChosen: LifeScene.prototype['playJobChosen'],
  };
}

describe('playJobChosen', () => {
  it('closes the カード panel before playing the job splash', () => {
    const scene = fakeJobChosenScene('cid-a');
    scene.handUi.setVisible(true);
    const log: TurnLog = {
      player: 0,
      roll: 0,
      from: 5,
      to: 5,
      event: null,
      job: 'freeter',
      advancedFrom: null,
      step: 0,
    };
    const state = stateOf(player('ひろ'));

    scene.playJobChosen(log, state, vi.fn());

    expect(scene.handUi.visible).toBe(false);
  });

  it('retires a stale event popup before playing the job splash', () => {
    const scene = fakeJobChosenScene('cid-a');
    scene.eventUi.setVisible(true);
    const log: TurnLog = {
      player: 0,
      roll: 0,
      from: 5,
      to: 5,
      event: null,
      job: 'freeter',
      advancedFrom: null,
      step: 0,
    };
    const state = stateOf(player('ひろ'));

    scene.playJobChosen(log, state, vi.fn());

    expect(scene.eventUi.visible).toBe(false);
  });
});

function fakeExamResultScene(clientId: string) {
  const panel = () => ({
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  });
  return {
    halted: false,
    cue: LifeScene.prototype['cue'],
    clientId,
    eventUi: panel(),
    statusUi: panel(),
    handUi: panel(),
    examUi: panel(),
    setEventActive(active: boolean) {
      this.eventUi.setVisible(active);
    },
    setExamActive(active: boolean) {
      this.examUi.setVisible(active);
    },
    setStatusActive(active: boolean) {
      this.statusUi.setVisible(active);
    },
    setHandActive(active: boolean) {
      this.handUi.setVisible(active);
    },
    renderStage: vi.fn(),
    syncTokens: vi.fn(),
    finishTurn: vi.fn(),
    throwDie: vi.fn(),
    playExamResult: LifeScene.prototype['playExamResult'],
  };
}

describe('playExamResult', () => {
  it('closes the カード panel before playing the exam splash', () => {
    const scene = fakeExamResultScene('cid-a');
    scene.handUi.setVisible(true);
    const log: TurnLog = {
      player: 0,
      roll: 3,
      from: 10,
      to: 10,
      event: null,
      exam: { roll: 3, required: 50, passed: true },
      advancedFrom: null,
      step: 0,
    };
    const state = stateOf(player('ひろ'));

    scene.playExamResult(log, state, vi.fn());

    expect(scene.handUi.visible).toBe(false);
  });

  it('retires a stale event popup before playing the exam splash', () => {
    const scene = fakeExamResultScene('cid-a');
    scene.eventUi.setVisible(true);
    const log: TurnLog = {
      player: 0,
      roll: 3,
      from: 10,
      to: 10,
      event: null,
      exam: { roll: 3, required: 50, passed: true },
      advancedFrom: null,
      step: 0,
    };
    const state = stateOf(player('ひろ'));

    scene.playExamResult(log, state, vi.fn());

    expect(scene.eventUi.visible).toBe(false);
  });
});

function fakeCardUsedScene(clientId: string) {
  const panel = () => ({
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  });
  return {
    halted: false,
    cue: LifeScene.prototype['cue'],
    clientId,
    eventUi: panel(),
    statusUi: panel(),
    handUi: panel(),
    setEventActive(active: boolean) {
      this.eventUi.setVisible(active);
    },
    setStatusActive(active: boolean) {
      this.statusUi.setVisible(active);
    },
    setHandActive(active: boolean) {
      this.handUi.setVisible(active);
    },
    renderStage: vi.fn(),
    syncTokens: vi.fn(),
    playSplash: vi.fn(),
    playCardUsed: LifeScene.prototype['playCardUsed'],
  };
}

describe('playCardUsed', () => {
  it('retires a stale event popup before playing the card-used splash', () => {
    const scene = fakeCardUsedScene('cid-a');
    scene.eventUi.setVisible(true);
    const log: TurnLog = {
      player: 0,
      roll: 0,
      from: 5,
      to: 5,
      event: null,
      card: { id: 'boots', left: 0 },
      advancedFrom: null,
      step: 0,
    };
    const state = stateOf(player('ひろ'), player('さくら'));

    scene.playCardUsed(log, state, vi.fn());

    expect(scene.eventUi.visible).toBe(false);
  });
});

function fakeCardBoughtScene(clientId: string, mine: number | null = 0) {
  const panel = () => ({
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  });
  return {
    halted: false,
    cue: LifeScene.prototype['cue'],
    clientId,
    eventUi: panel(),
    handUi: panel(),
    setEventActive(active: boolean) {
      this.eventUi.setVisible(active);
    },
    setHandActive(active: boolean) {
      this.handUi.setVisible(active);
    },
    renderStage: vi.fn(),
    syncTokens: vi.fn(),
    finishTurn: vi.fn(),
    myPlayerIndex: () => mine,
    playCardBought: LifeScene.prototype['playCardBought'],
  };
}

function buyLog(player: number): TurnLog {
  return {
    player,
    roll: 0,
    from: 3,
    to: 3,
    event: null,
    bought: 'omamori',
    advancedFrom: null,
    step: 2,
  };
}

describe('playCardBought', () => {
  it('retires a stale event popup before finishing the turn', () => {
    const scene = fakeCardBoughtScene('cid-a');
    scene.eventUi.setVisible(true);
    const state = stateOf(player('ひろ'), player('さくら'));

    scene.playCardBought(buyLog(0), state, vi.fn());

    expect(scene.eventUi.visible).toBe(false);
  });

  it('sounds the buy on the buyer’s device alone', () => {
    const state = stateOf(player('ひろ'), player('さくら'));

    vi.mocked(playSfx).mockClear();
    fakeCardBoughtScene('cid-a', 0).playCardBought(buyLog(0), state, vi.fn());
    expect(playSfx).toHaveBeenCalledTimes(1);

    vi.mocked(playSfx).mockClear();
    fakeCardBoughtScene('cid-b', 1).playCardBought(buyLog(0), state, vi.fn());
    expect(playSfx).not.toHaveBeenCalled();

    vi.mocked(playSfx).mockClear();
    fakeCardBoughtScene('cid-z', null).playCardBought(buyLog(0), state, vi.fn());
    expect(playSfx).not.toHaveBeenCalled();
  });
});

function fakeRestScene(options: {
  stress: number;
  clientId?: string;
  turn?: number;
  tumbling?: boolean;
  animating?: boolean;
  halted?: boolean;
}) {
  const control = () => ({
    visible: false,
    alpha: 1,
    interactive: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
    setAlpha(alpha: number) {
      this.alpha = alpha;
      return this;
    },
    setInteractive() {
      this.interactive = true;
      return this;
    },
    disableInteractive() {
      this.interactive = false;
      return this;
    },
  });
  const panel = () => ({
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  });

  const resting = player('ひろ');
  const state: LifeState = {
    ...stateOf({ ...resting, stats: { ...START_STATS, stress: options.stress } }, player('さくら')),
    turn: options.turn ?? 0,
  };
  const seated: Room = {
    phase: 'playing',
    seats: ['cid-a', 'cid-b', null, null],
    names: [null, null, null, null],
    owners: ['cid-a', 'cid-b'],
    state,
    version: 1,
  };

  return {
    room: seated,
    clientId: options.clientId ?? 'cid-a',
    state,
    pending: [] as LifeState[],
    halted: options.halted ?? false,
    animating: options.animating ?? false,
    tumbling: options.tumbling ?? false,
    restButton: control(),
    restLabel: control(),
    eventUi: panel(),
    resultUi: panel(),
    statusUi: panel(),
    jobUi: panel(),
    examUi: panel(),
    handUi: panel(),
    pauseUi: panel(),
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    refreshRestButton: LifeScene.prototype['refreshRestButton'],
  };
}

function live(scene: ReturnType<typeof fakeRestScene>): void {
  scene.restButton.setVisible(true).setInteractive();
  scene.restLabel.setVisible(true);
}

describe('refreshRestButton', () => {
  it('stays off screen while there is too little stress to be worth shedding', () => {
    const scene = fakeRestScene({ stress: REST_STRESS_MIN - 1 });
    live(scene);

    scene.refreshRestButton();

    expect(scene.restButton.visible).toBe(false);
  });

  it('offers the break on your own turn once stress reaches the threshold', () => {
    const scene = fakeRestScene({ stress: REST_STRESS_MIN });

    scene.refreshRestButton();

    expect(scene.restButton.visible).toBe(true);
    expect(scene.restButton.interactive).toBe(true);
  });

  it('shows it dead on someone else’s turn', () => {
    const scene = fakeRestScene({ stress: 90, turn: 1 });
    live(scene);

    scene.refreshRestButton();

    expect(scene.restButton.visible).toBe(true);
    expect(scene.restButton.interactive).toBe(false);
  });

  it('goes dead under a panel', () => {
    const scene = fakeRestScene({ stress: 90 });
    live(scene);
    scene.statusUi.setVisible(true);

    scene.refreshRestButton();

    expect(scene.restButton.interactive).toBe(false);
  });

  it('goes dead while a die is already in hand', () => {
    const scene = fakeRestScene({ stress: 90, tumbling: true });
    live(scene);

    scene.refreshRestButton();

    expect(scene.restButton.interactive).toBe(false);
  });

  it('goes dead while a turn is still playing out', () => {
    const scene = fakeRestScene({ stress: 90, animating: true });
    live(scene);

    scene.refreshRestButton();

    expect(scene.restButton.interactive).toBe(false);
  });

  it('keeps it off a spectator’s screen', () => {
    const scene = fakeRestScene({ stress: 90, clientId: 'cid-watcher' });
    live(scene);

    scene.refreshRestButton();

    expect(scene.restButton.visible).toBe(false);
  });
});

function fakeCeremonyScene(...names: string[]) {
  const clock = { now: 0 };
  const timers: { at: number; fire: () => void; removed: boolean }[] = [];
  const tweenLog: {
    config: { onUpdate?: (t: { getValue: () => number }) => void; onComplete?: () => void };
    removed: boolean;
  }[] = [];

  const rowText = () => ({
    text: '',
    alpha: 1,
    visible: false,
    fontSize: 20,
    get width() {
      return this.text.length * 4;
    },
    setText(value: string) {
      this.text = value;
      return this;
    },
    setAlpha(alpha: number) {
      this.alpha = alpha;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
    setFontSize(size: number) {
      this.fontSize = size;
      return this;
    },
    setColor() {
      return this;
    },
  });
  const medal = () => ({
    alpha: 1,
    visible: false,
    setAlpha(alpha: number) {
      this.alpha = alpha;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
    setTint() {
      return this;
    },
  });

  return {
    timers,
    tweenLog,
    halted: false,
    cue: LifeScene.prototype['cue'],
    clientId: 'cid-a',
    room: room([[0, 'cid-a']]),
    state: stateOf(...names.map((name) => player(name))),
    scene: { key: 'Life' },
    resultRows: Array.from({ length: 4 }, rowText),
    resultMedals: Array.from({ length: 4 }, medal),
    bestText: rowText(),
    resultUi: { visible: false },
    resultDim: {
      interactive: false,
      handler: null as null | (() => void),
      setInteractive() {
        this.interactive = true;
        return this;
      },
      disableInteractive() {
        this.interactive = false;
        return this;
      },
      once(_event: string, handler: () => void) {
        this.handler = handler;
        return this;
      },
      off() {
        this.handler = null;
        return this;
      },
      setAlpha() {
        return this;
      },
      setScale() {
        return this;
      },
    },
    confetti: { start: vi.fn(), stop: vi.fn(), explode: vi.fn() },
    now: 0,
    time: {
      delayedCall: vi.fn(function (this: void, delay: number, fire: () => void) {
        const timer = { at: clock.now + delay, fire, removed: false, remove: () => {} };
        timer.remove = () => {
          timer.removed = true;
        };
        timers.push(timer);
        return timer;
      }),
    },
    tweens: {
      add: vi.fn((config: Record<string, unknown>) => {
        const tween = { config, removed: false, remove: () => {} };
        tween.remove = () => {
          tween.removed = true;
        };
        tweenLog.push(tween as never);
        return tween;
      }),
      killTweensOf: vi.fn(),
      addCounter: vi.fn((config: Record<string, unknown>) => {
        const tween = { config, removed: false, remove: () => {} };
        tween.remove = () => {
          tween.removed = true;
        };
        tweenLog.push(tween as never);
        return tween;
      }),
    },
    setResultActive: vi.fn(function (this: { resultUi: { visible: boolean } }, active: boolean) {
      this.resultUi.visible = active;
    }),
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    showResult: LifeScene.prototype['showResult'],
    playCeremony: LifeScene.prototype['playCeremony'],
    revealRank: LifeScene.prototype['revealRank'],
    finishCeremony: LifeScene.prototype['finishCeremony'],
    ceremonyTimers: [] as never[],
    ceremonyTweens: [] as never[],
    ceremonyRows: [] as never[],
    runClock(this: { timers: typeof timers; now: number }) {
      const fired = new Set<(typeof timers)[number]>();
      for (;;) {
        const next = this.timers
          .filter((timer) => !timer.removed && !fired.has(timer))
          .sort((a, b) => a.at - b.at)[0];
        if (next === undefined) return;
        fired.add(next);
        clock.now = next.at;
        this.now = next.at;
        next.fire();
      }
    },
  };
}

describe('the result ceremony', () => {
  it('reveals the ranking from last place up to first', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら', 'かい');
    const revealed: number[] = [];

    scene.showResult();
    expect(scene.resultRows.slice(0, 3).every((row) => row.alpha === 0)).toBe(true);

    const order = [...scene.timers].sort((a, b) => a.at - b.at);
    for (const timer of order) {
      const before = scene.resultRows.map((row) => row.text);
      timer.fire();
      scene.resultRows.forEach((row, index) => {
        if (row.text !== before[index] && !revealed.includes(index)) revealed.push(index);
      });
    }

    expect(revealed).toEqual([2, 1, 0]);
  });

  it('holds a drum roll before 1位, longer than the gap between the others', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら', 'かい');

    scene.showResult();
    const at = [...scene.timers].map((timer) => timer.at).sort((a, b) => a - b);

    expect(at[2] - at[1]).toBeGreaterThan(at[1] - at[0]);
  });

  it('reserves the sustained confetti and the fanfare for 1位', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら', 'かい');

    scene.showResult();
    expect(scene.confetti.start).not.toHaveBeenCalled();

    scene.runClock();

    expect(scene.confetti.start).toHaveBeenCalledTimes(1);
    expect(scene.confetti.explode).toHaveBeenCalledTimes(2);
  });

  it('counts a revealed total up from zero to the score it settles on', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら');
    scene.showResult();
    scene.runClock();

    const counter = scene.tweenLog.find((tween) => tween.config.onUpdate !== undefined);
    if (counter === undefined) throw new Error('no count-up tween');
    const seen: string[] = [];
    for (const t of [0, 0.5, 1]) {
      counter.config.onUpdate?.({ getValue: () => t });
      seen.push(scene.resultRows[1].text);
    }

    expect(seen[0]).toContain('  0');
    expect(seen[2]).toBe(scene.resultRows[1].text);
    expect(seen[0]).not.toBe(seen[2]);
  });

  it('lands every row settled when the ceremony is skipped', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら', 'かい');
    scene.showResult();
    const settled = scene.resultRows.slice(0, 3).map((row) => row.text);

    scene.resultDim.handler?.();

    expect(scene.resultRows.slice(0, 3).map((row) => row.visible)).toEqual([true, true, true]);
    expect(scene.resultRows.slice(0, 3).map((row) => row.alpha)).toEqual([1, 1, 1]);
    expect(scene.resultRows.slice(0, 3).map((row) => row.text)).toEqual(settled);
  });

  it('retires the pending beats when it is skipped', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら', 'かい');
    scene.showResult();

    scene.resultDim.handler?.();

    expect(scene.timers.every((timer) => timer.removed)).toBe(true);
    expect(scene.resultDim.interactive).toBe(false);
  });

  it('does not run for a result merely rendered on arrival', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら');

    scene.showResult(false);

    expect(scene.timers).toEqual([]);
    expect(scene.resultRows.slice(0, 2).map((row) => row.visible)).toEqual([true, true]);
    expect(scene.resultRows.slice(0, 2).map((row) => row.alpha)).toEqual([1, 1]);
  });

  it('survives a font repaint, keeping the beats it has left', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら', 'かい');
    scene.showResult();

    scene.showResult();

    expect(scene.timers.some((timer) => !timer.removed)).toBe(true);
    expect(scene.resultRows.slice(0, 3).map((row) => row.alpha)).toEqual([0, 0, 0]);

    scene.runClock();

    expect(scene.confetti.start).toHaveBeenCalledTimes(1);
  });

  it('reveals the repainted name when the subset lands mid-ceremony', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら');
    scene.showResult();
    scene.state.players[1].name = 'さくらこ';

    scene.showResult();
    scene.runClock();

    expect(scene.resultRows[1].text).toContain('さくらこ');
  });

  it('ends when the panel closes, releasing the skip’s hit area', () => {
    const { setResultActive: _stubbed, ...rest } = fakeCeremonyScene('ひろ', 'さくら');
    const live = {
      ...rest,
      setResultActive: LifeScene.prototype['setResultActive'],
      resultInner: (() => {
        const inner = {
          setAlpha: () => inner,
          setScale: () => inner,
        };
        return inner;
      })(),
      resetButton: { setInteractive: () => ({}), disableInteractive: () => ({}) },
      toMenuButton: { setInteractive: () => ({}), disableInteractive: () => ({}) },
      resultUi: { visible: true, setVisible: vi.fn() },
      closeCoveredStatus: vi.fn(),
      closeCoveredHand: vi.fn(),
      closeCoveredPause: vi.fn(),
      refreshBoardButtons: vi.fn(),
      silenceBgm: vi.fn(),
      ceremonyRows: [
        { row: 0, entry: { rank: 1, name: 'ひろ', badges: '', total: 5, mine: false } },
      ],
    };
    live.resultDim.setInteractive();

    live.setResultActive(false);

    expect(live.resultDim.interactive).toBe(false);
    expect(live.ceremonyRows).toEqual([]);
  });

  it('stops the winner’s confetti even though the ceremony ends first', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら');

    scene.showResult();
    scene.runClock();

    expect(scene.confetti.start).toHaveBeenCalledTimes(1);
    expect(scene.confetti.stop).toHaveBeenCalled();
  });

  it('stops the confetti when the panel closes mid-celebration', () => {
    const { setResultActive: _stubbed, ...rest } = fakeCeremonyScene('ひろ', 'さくら');
    const live = {
      ...rest,
      setResultActive: LifeScene.prototype['setResultActive'],
      resultInner: (() => {
        const inner = { setAlpha: () => inner, setScale: () => inner };
        return inner;
      })(),
      resetButton: { setInteractive: () => ({}), disableInteractive: () => ({}) },
      toMenuButton: { setInteractive: () => ({}), disableInteractive: () => ({}) },
      resultUi: { visible: true, setVisible: vi.fn() },
      closeCoveredStatus: vi.fn(),
      closeCoveredHand: vi.fn(),
      closeCoveredPause: vi.fn(),
      refreshBoardButtons: vi.fn(),
      silenceBgm: vi.fn(),
    };
    live.confetti.start();

    live.setResultActive(false);

    expect(live.confetti.stop).toHaveBeenCalled();
  });

  it('terminates on a solo table', () => {
    const scene = fakeCeremonyScene('ひろ');

    scene.showResult();
    scene.runClock();

    expect(scene.resultRows[0].visible).toBe(true);
    expect(scene.confetti.start).toHaveBeenCalledTimes(1);
  });
});

describe('turn button / stat card layout (FIX E)', () => {
  it('reserves at least as much clearance below the turn buttons’ padded texture as the pre-task-10 layout did (46px)', () => {
    const paddedBottom = SPIN_BUTTON_Y + TURN_BUTTON_HEIGHT / 2 + CHIP_PAD;
    expect(HEIGHT - paddedBottom).toBeGreaterThanOrEqual(46);
  });

  it('is not the shipped-then-reverted 869/4px regression', () => {
    const paddedBottom = SPIN_BUTTON_Y + TURN_BUTTON_HEIGHT / 2 + CHIP_PAD;
    expect(HEIGHT - paddedBottom).toBeGreaterThan(4);
  });

  it('keeps at least 16px between the stat card and the turn buttons', () => {
    const cardBottom = CARD_Y + CARD_HEIGHT / 2;
    const buttonTop = SPIN_BUTTON_Y - TURN_BUTTON_HEIGHT / 2;
    expect(buttonTop - cardBottom).toBeGreaterThanOrEqual(16);
  });

  it('throws the die clear of the stat card rather than behind it', () => {
    const dieBottom = DIE_Y + DIE_SHADOW_DROP;
    const cardTop = CARD_Y - CARD_HEIGHT / 2;

    expect(dieBottom).toBeLessThan(cardTop);
  });

  it('throws the die over the board', () => {
    const boardTop = tileCenter(0).y;
    const boardBottom = tileCenter(GOAL_INDEX).y;

    expect(DIE_Y).toBeGreaterThan(boardTop);
    expect(DIE_Y).toBeLessThan(boardBottom);
    expect(Math.abs(DIE_X - WIDTH / 2)).toBeLessThan(DIE_SIZE / 2);
  });

  it('does not let the stat card overlap the board’s own goal cap', () => {
    const goalCapHalf = (CHIP_SIZE + 14) / 2;
    const goalCapBottom = tileCenter(GOAL_INDEX).y + goalCapHalf;
    const cardTop = CARD_Y - CARD_HEIGHT / 2;
    expect(cardTop).toBeGreaterThanOrEqual(goalCapBottom);
  });
});
