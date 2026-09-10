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

// LifeScene is scene glue, but which name the popup header carries — and what
// the status panel writes into its rows — is pure enough to exercise directly:
// call the prototype method against a stand-in scene.
vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ commitRoom: vi.fn(), subscribeRoom: vi.fn() }));
vi.mock('../core/highScore', () => ({ saveBest: (_key: string, total: number) => total }));

// Stubbed so the cues can be counted, and so the scene's BGM calls reach no
// AudioContext: which beats make a sound is as much a rule as which draw a
// popup, and a buy heard on the wrong device tells the table what the design
// deliberately keeps to the buyer.
vi.mock('../audio/player', () => ({
  playSfx: vi.fn(),
  startBgm: vi.fn(),
  stopBgm: vi.fn(),
  stopSfx: vi.fn(),
  unlockAudio: vi.fn(),
  // The gesture is the module's business, not the scene's; these tests are
  // about what the scene does once the output is open.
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
  return { players, turn: 0, last: null, finished: false, stage: 0, seq: 0 };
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

/** The two methods renderStatus calls on a row's pawn image. */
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

/** The waiting ring, as much of it as renderEventPanel drives. */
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

    // cid-c owns player 1; player 0 holds the turn.
    expect(scene.statusRows[0].name.text).toBe('▶ ひろ');
    expect(scene.statusRows[1].name.text).toBe('さくら（あなた）');
  });

  // The whole reason colour is keyed by seat: player 1 sits in seat 2, so
  // their row is P3's blue, not the second colour in the list.
  it('colours each row by the seat its player claimed', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-a');

    scene.renderStatus();

    expect(scene.statusRows[0].name.color).toBe('#a56100');
    expect(scene.statusRows[1].name.color).toBe('#006edd');
    // The row's pawn wears the same seat's colour as the name.
    expect(scene.statusRows[0].pawn.texture).toBe('life-pawn-0');
    expect(scene.statusRows[1].pawn.texture).toBe('life-pawn-2');
  });

  // The badge is the one place the board says a life found love: 💕 while
  // dating, 💍 once married, and a 👶 per child, right after the name.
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

/** The ring round your own square, as much of it as showYouRing drives. */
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

/** One board token: the three calls syncTokens makes on each. */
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

/** A stand-in for the parts of LifeScene that the ring touches. */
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

// The board's own answer to "which of these four is me, and which square am
// I standing on" — the question four blazers and a huddle at every bend
// could not answer on their own.
describe('showYouRing', () => {
  it('rings the square, turned the way the path runs through it', () => {
    const scene = fakeRingScene('cid-a');

    scene.showYouRing(7);

    expect(scene.youRing.visible).toBe(true);
    expect({ x: scene.youRing.x, y: scene.youRing.y }).toEqual(tileCenter(7));
    expect(scene.youRing.rotation).toBe(tileAngle(7));
  });

  // The same reason every other per-player visual in the scene is keyed by
  // seat: this device owns player 1, who sits in seat 2, so the ring is P3's
  // blue — the colour of the blazer standing in it.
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

  // A room can seat a player whose state has not arrived yet — the ring must
  // not read past the end of the players array to find them.
  it('draws no ring for a seat the state has no player for', () => {
    const scene = fakeRingScene('cid-c');

    scene.syncTokens(stateOf(player('ひろ')));

    expect(scene.youRing.visible).toBe(false);
  });
});

/**
 * A stand-in for the parts of LifeScene that `walk` touches. Each hop is a
 * counter tween, so the walk is driven here by firing the captured configs'
 * own `onComplete` in order — the same chain Phaser's clock would run.
 */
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
      // The landing squash: fired straight through, since nothing here is
      // about how long it takes.
      add: vi.fn((config: Record<string, unknown>) => {
        (config.onComplete as () => void)?.();
        return { remove: () => {} };
      }),
    },
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    showYouRing: LifeScene.prototype['showYouRing'],
    walk: LifeScene.prototype['walk'],
    /** Lands the hop currently in the air. */
    hopLands(this: { counters: Record<string, unknown>[] }) {
      const hop = this.counters.shift();
      if (hop === undefined) throw new Error('no hop is in the air');
      (hop.onComplete as () => void)();
    },
  };
}

describe('walk', () => {
  // The ring is where you *are*, so it moves square by square with the
  // token rather than jumping to the destination when the walk starts.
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

/**
 * A stand-in for the parts of LifeScene that `playStageAdvance` touches.
 * Timers fire the moment they are set and tweens complete the moment they
 * are added, so one call runs the whole beat: splash, repaint, glide home.
 */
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
  // The splash is one word over a live board: the tokens glide from ゴール
  // back to スタート in plain view, and a ring left behind would spend that
  // glide marking a square nobody is standing on — on a board that has
  // already been repainted to the next stage.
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

/**
 * A stand-in for the parts of LifeScene that paintStage touches: the layer
 * it repaints into and the factory it draws images/badges/labels from. Real
 * `STAGES` data drives it — this is the seam the ゴール-fallback bug lived
 * in, so it is worth exercising against the actual board, not a trimmed one.
 */
function fakeBoardScene() {
  const drawnKeys: string[] = [];
  // paintStage now repaints backdropLayer too, via drawBackdrop — a Proxy
  // swallows whatever Graphics calls the scene builders make without this
  // file having to know their names, the same trick lifeChrome.test.ts uses.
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
  // The bug this guards: a カードマス has tier: null like the endpoints do,
  // so `square.tier ?? (index === 0 ? 'start' : 'goal')` used to paint it
  // with the gold ゴール chip — ten of them per stage, none of them the
  // finish line.
  it('paints カードマス with its own chip, not the ゴール fallback', () => {
    const scene = fakeBoardScene();

    scene.paintStage(0);

    // The tier-icon overlay is drawn through the same this.add.image, so
    // only the first image per square — the tile chip itself — lines up
    // one-to-one with board indices.
    const chipKeys = scene.drawnKeys.filter((key) => key.startsWith('life-tile-'));
    const cardIndices = STAGES[0].board
      .map((square, index) => (square.card ? index : -1))
      .filter((index) => index >= 0);
    expect(cardIndices.length).toBeGreaterThan(0);
    for (const index of cardIndices) {
      expect(chipKeys[index]).toBe(tileTexture('card'));
      expect(chipKeys[index]).not.toBe(tileTexture('goal'));
    }
    // One badge and one icon per card square, the way a tier's chip is
    // dressed — and no text, since the square carries no label (Task 4
    // emptied it; Task 9 is the one that finally draws the icon in its
    // place).
    expect(scene.drawnKeys.filter((key) => key === badgeTexture('card'))).toHaveLength(
      cardIndices.length,
    );
    expect(scene.drawnKeys.filter((key) => key === CARD_THEME.icon)).toHaveLength(
      cardIndices.length,
    );
  });

  // The third tierless square, and the same fallback trap: a 給料マス dressed
  // from neither TIER_THEME nor its own would take the gold ゴール chip and an
  // empty label where the お金 icon belongs.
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

  // The same fallback trap as カードマス, plus its own: a ハートマス has no
  // tier, so it must be dressed from HEART_THEME rather than falling through
  // to the ゴール chip or to a label nobody wrote.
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
      // One badge and one icon per heart square, the way a tier's chip is
      // dressed — and no text, since the square carries no label.
      expect(scene.drawnKeys.filter((key) => key === badgeTexture('heart'))).toHaveLength(
        heartIndices.length,
      );
      expect(scene.drawnKeys.filter((key) => key === HEART_THEME.icon)).toHaveLength(
        heartIndices.length,
      );
      // Only the two endpoints fall to paintStage's text branch: a
      // ハートマス, a 給料マス and a カードマス are each dressed from their
      // own THEME. Derived from the board itself rather than a fixed count,
      // since the per-stage endpoint count is board.ts's call, not this
      // test's.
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

/** A stand-in for the parts of LifeScene that refreshSpin reads. */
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
    // isMyTurn reads the room's own state, so this one needs a real match in
    // it rather than the null the other fakes get away with.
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
    // きゅうけい (task 11): the same tap-through hazard as every other
    // popup here, since its dim is not interactive either.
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

  // The same button in its second phase: the die is up and tumbling, and
  // the next press throws it.
  it('offers なげる！ while the die is tumbling on your turn', () => {
    const scene = fakeSpinScene({});
    scene.tumbling = true;

    scene.refreshSpin();

    expect(scene.mode).toBe('throw');
    expect(scene.cancelled).toBe(false);
  });

  // No popup's dim layer is interactive, so a tap in the roulette area lands
  // on the button underneath and commits a turn behind the panel.
  it('leaves it disabled while the status panel is open', () => {
    const scene = fakeSpinScene({ status: true });

    scene.refreshSpin();

    expect(scene.mode).toBe('disabled');
  });

  // なげる！ is dead under a panel, so a die left flicking behind the dim
  // would outlive the turn it belonged to.
  it('takes a tumbling die down when a panel opens over it', () => {
    const scene = fakeSpinScene({ status: true });
    scene.tumbling = true;

    scene.refreshSpin();

    expect(scene.cancelled).toBe(true);
    expect(scene.mode).toBe('disabled');
  });

  // Regression pin: the exam modal's own guard was missing here, so
  // ルーレット stayed armed and interactive underneath it — live at y≈830,
  // outside the panel's band, under only a dim rectangle that is never
  // interactive. A tap there could commit a spin the reducer would reject,
  // but the write still bumps the room version and flickers the modal.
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

  // きゅうけい's dim is not interactive either (task 11), so ルーレット —
  // which sits on the board itself, not inside the panel — would otherwise
  // still answer a tap reaching through it.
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

  // pending empties the moment a replay starts, so the queue alone cannot
  // tell "idle" from "mid-animation" — in a one-player match ルーレット would
  // re-arm during its own throw and let a second tumble start under the
  // stale sequence still running.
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

/** A stand-in for the parts of LifeScene that cancelTumble touches. */
function fakeTumbleScene(tumbling: boolean) {
  return {
    tumbling,
    stopTumbleTicker: vi.fn(),
    hideDie: vi.fn(),
    // Stubbed: cancelTumble hands やすむ its own refresh, whose rules are
    // exercised in that button's own describe.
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

  // A die mid-throw belongs to the replay, not the hand — a spectator
  // closing the status panel during another player's throw must not make
  // the die vanish mid-flight.
  it('leaves a die that is no longer in hand alone', () => {
    const scene = fakeTumbleScene(false);

    scene.cancelTumble();

    expect(scene.hideDie).not.toHaveBeenCalled();
  });
});

/** A stand-in for the parts of LifeScene that the panel toggles touch. */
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

  // The half of an overlay popIn/restOverlay animates: alpha and scale only.
  const overlayPiece = () => ({
    setAlpha() {
      return this;
    },
    setScale() {
      return this;
    },
  });

  // きゅうけい's dim is the one dim in this file that setPauseActive also
  // arms and disarms (see its own doc comment) — everything overlayPiece
  // tracks, plus button()'s interactive flag.
  const dimPiece = () => ({
    ...overlayPiece(),
    ...button(),
  });

  return {
    // Cues run through the scene's own output, which `halted` mutes.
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
    // The result panel takes the music down with it; the real method runs
    // here, and the player it calls is a no-op with no AudioContext to reach.
    bgmWanted: true,
    bgmTheme: 0,
    silenceBgm: LifeScene.prototype['silenceBgm'],
    eventUi: panel(),
    resultUi: panel(),
    statusUi: panel(),
    jobUi: panel(),
    examUi: panel(),
    handUi: panel(),
    // きゅうけい (task 11): refreshBoardButtons now reads this for
    // boardResetButton, and refreshSpin reads it too — closed by default,
    // same as every other panel here.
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
    // closeCoveredHand retires the panel a popup or the result arrives over.
    cardsButton: button(),
    // Stubbed like renderStatus below: these tests exercise the panel
    // handover, not what renderExam/renderHandPanel actually paint.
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
    // Stubbed: these tests exercise the job/status handover, not the exam
    // modal's own schedule — mustExamNow is false at stage 0 regardless.
    refreshExam() {},
    refreshBoardButtons: LifeScene.prototype['refreshBoardButtons'],
    // Stubbed: refreshBoardButtons hands カード its own refresh, and that
    // button's rules are exercised where the panel is, not here. やすむ's own
    // refresh is exercised in its own describe, against its own stand-in.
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
    // Stubbed like renderStatus above: setJobActive's own render path is
    // exercised by refreshJobChoice's tests, not here — this describe is
    // about what opening the modal does to whatever else is on screen.
    renderJobChoice: vi.fn(),
    setJobActive: LifeScene.prototype['setJobActive'],
  };
}

/** A stand-in for the parts of LifeScene its BGM lifecycle touches. */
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

  // The error latch does not cancel an in-flight walk — its tween chain has
  // to reach its own `done()` or the queue never drains — so the hops, the
  // landing and the reveal cue would all go on sounding over 「エラー」. The
  // silent animation underneath is the older behaviour; the noise over it
  // would be new, and this is the one place that can stop all of it at once.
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

  // Three school years share one tune; restarting it from the top on every
  // turn would make the board sound like it kept beginning again.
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

  // The result's fanfare is the last thing anyone should hear. Every tap
  // reaches the pointer handler, including one on an inert part of the result
  // panel, so "the run is over" cannot be the same flag as "a gesture has
  // happened" — or the next tap starts the final theme underneath it.
  // 「エラー」 and 「せつぞくできません」 freeze the board with every button
  // dead. Every other run-ending overlay takes the music with it; a cheerful
  // schoolyard loop over a frozen board is the one thing left saying the game
  // is fine.
  it('does not start over a board the room error has frozen', () => {
    const scene = fakeBgmScene(0);
    scene.halted = true;
    vi.mocked(startBgm).mockClear();

    scene.onPointerDown();

    expect(startBgm).not.toHaveBeenCalled();
  });

  // Hushed, not silenced: `halted` is cleared by the next renderable
  // snapshot, and a room that comes back should bring its tune with it.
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
  // No dim layer is interactive, so つぎへ and the result's リセット keep
  // taking taps from underneath the status panel — and リセット would clear
  // the match for all four players before anyone read the result.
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

  // Closing the status panel re-arms ルーレット, so the popup has to be up
  // before that runs or the button comes back alive underneath it.
  it('leaves ルーレット disabled through the handover', () => {
    const scene = fakePanelScene();
    scene.setStatusActive(true);

    scene.setEventActive(true);

    expect(scene.spinMode).toBe('disabled');
  });

  // Closing the popup does not bring the panel back: it was dismissed, not
  // suspended. (ルーレット comes back through finishTurn's refreshSpin, not
  // through this call.)
  it('does not reopen the status panel when a popup closes', () => {
    const scene = fakePanelScene();
    scene.setStatusActive(true);
    scene.setEventActive(true);

    scene.setEventActive(false);

    expect(scene.statusUi.visible).toBe(false);
    expect(scene.statusButton.interactive).toBe(true);
  });

  // The カード panel sits at depth 20 beside the popup, so it is the same
  // hazard as the status panel: its rows would go on taking taps over つぎへ.
  // Reachable because `takeTurn` mints the spin without re-reading the board
  // buttons, so カード can still be opened between なげる！ and the snapshot
  // the popup arrives on.
  it('closes the カード panel when an event popup opens', () => {
    const scene = fakePanelScene();
    scene.handUi.setVisible(true);

    scene.setEventActive(true);

    expect(scene.handUi.visible).toBe(false);
  });

  // And the sharper half: the result's リセット clears the match for all four
  // players, and it would be taking taps from underneath the hand.
  it('closes the カード panel when the result panel opens', () => {
    const scene = fakePanelScene();
    scene.handUi.setVisible(true);

    scene.setResultActive(true);

    expect(scene.handUi.visible).toBe(false);
    expect(scene.resetButton.interactive).toBe(true);
  });

  // The run is over: the result's own fanfare is the last thing to play, and
  // nothing may start the loop again underneath the panel.
  it('takes the music down when the result panel opens', () => {
    const scene = fakePanelScene();

    scene.setResultActive(true);

    expect(scene.bgmWanted).toBe(false);
  });

  // The celebration used to live here, fired at panel-open behind a
  // `celebrate` flag. It belongs to 1位 now — see "the result ceremony"
  // below, which owns the confetti, the fanfare and the once-per-transition
  // guard that flag existed for. Opening the panel is silent.
  it('opens the panel without spending the celebration on it', () => {
    const scene = fakePanelScene();
    vi.mocked(playSfx).mockClear();

    scene.setResultActive(true);

    expect(scene.resultUi.visible).toBe(true);
    expect(scene.confetti.start).not.toHaveBeenCalled();
    expect(playSfx).not.toHaveBeenCalled();
    // The run is over however we got here, so the music goes down regardless.
    expect(scene.bgmWanted).toBe(false);
  });

  // きゅうけい (task 11) shipped with only the inbound half of this rule:
  // refreshSpin/refreshCardsButton/refreshRestButton/refreshBoardButtons all
  // treat pauseUi.visible as covering the board, but nothing closed パウズ
  // itself back. ⏸ is never disableInteractive'd, and — at the time this
  // rule was written — no dim layer was interactive either (pauseDim is,
  // now; see "panels ⏸ can open over" below), so a tap inside the
  // still-visible pause panel could reach whatever button of the *covered*
  // panel happens to share its screen position — resetButton, toMenuButton,
  // or つぎへ — none of which the player meant to press. Every panel that
  // can arrive over an open きゅうけい must close it first — all six of the
  // panels きゅうけい can now open over in the other direction (see below),
  // so this it.each mirrors that one.
  //
  // setStatusActive's own closeCoveredPause call is a no-op today —
  // refreshBoardButtons only re-arms statusButton while !pauseUi.visible,
  // so ステータス can never actually open over きゅうけい as things stand —
  // but this case still pins it: the invariant belongs at this call site,
  // not only in whatever currently keeps it from being exercised.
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

  // Closing きゅうけい must not reopen it: symmetrical with "does not reopen
  // the status panel when a popup closes" above.
  it('does not reopen きゅうけい when a popup closes', () => {
    const scene = fakePanelScene();
    scene.setPauseActive(true);
    scene.setEventActive(true);

    scene.setEventActive(false);

    expect(scene.pauseUi.visible).toBe(false);
  });

  // ⏸ is never disableInteractive'd, and an earlier revision refused to open
  // きゅうけい at all while another overlay was visible — which fixed the
  // click-through below by making the panel unreachable, and broke
  // boardButtons' own recovery path in the process (see the next describe
  // block). The fix is not gating the open; it is `pauseDim` itself: once
  // armed, it sits above every other depth-20 overlay and swallows any tap
  // that is not one of きゅうけい's own buttons, so ⏸ can safely open over
  // any of these six panels.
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

  // The dim must not out-live the panel it guards: left armed after close it
  // would go on swallowing every tap on the ⏸ button that is meant to
  // reopen it.
  it('disarms the dim when きゅうけい closes', () => {
    const scene = fakePanelScene();
    scene.setPauseActive(true);

    scene.setPauseActive(false);

    expect(scene.pauseDim.interactive).toBe(false);
  });
});

describe('きゅうけい keeps the recovery reset reachable', () => {
  // boardButtons deliberately keeps リセット live while an event, job, or
  // exam modal is stuck open — its thrower is the only one who can act on
  // it, so if that client leaves mid-match the remaining players need a way
  // out. リセット itself now lives inside きゅうけい, so reaching it needs
  // two things to both hold: boardButtons' own `reset: true`, and the panel
  // that holds the button actually being open. An earlier revision gated ⏸
  // itself shut behind "no other overlay is visible" — exactly the
  // condition that fails here, since the stuck modal is an overlay — which
  // made this recovery path unreachable from the client side. ⏸ opening
  // unconditionally (previous describe block) is what restores it.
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

  // The mirror: boardButtons turns リセット off under result/status/hand, so
  // even with きゅうけい open over one of those, the button must stay dead.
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

/** A stand-in for the parts of LifeScene that renderEventStats touches. */
function fakeEventScene() {
  return {
    statCells: Array.from({ length: 6 }, () => ({ value: fakeText(), delta: fakeText() })),
    eventOthers: fakeText(),
    renderEventStats: LifeScene.prototype['renderEventStats'],
  };
}

describe('renderEventStats', () => {
  // The popup covers the HUD, so before this it told you an event was worth
  // +300 without ever saying what that made your money.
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

  // Stress is the one stat where down is up. Colour is the only thing in the
  // popup that says so.
  it('colours a delta by whether it is good news, not by its sign', () => {
    const scene = fakeEventScene();

    scene.renderEventStats(applyEffects(START_STATS, { money: -40, stress: -10 }), {
      label: 'x',
      effects: { money: -40, stress: -10 },
    });

    expect(scene.statCells[0].delta.color).toBe(LOSS);
    expect(scene.statCells[5].delta.color).toBe(GAIN);
  });

  // Six equally-bright numbers would bury the two that just moved.
  it('dims the stats the event left alone', () => {
    const scene = fakeEventScene();

    scene.renderEventStats(applyEffects(START_STATS, { money: 300 }), {
      label: 'x',
      effects: { money: 300 },
    });

    expect(scene.statCells[0].value.color).toBe('#22406b');
    expect(scene.statCells[1].value.color).toBe(DIM_INK_CSS);
  });

  // A stale row from the previous event would otherwise read as this one's.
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
    // Cleared, not merely hidden — the same belt-and-braces every other hide
    // path in the scene uses, so nothing can resurface a previous event's
    // number by turning a cell back on.
    expect(scene.statCells[0].delta.text).toBe('');
    expect(scene.statCells[1].delta.text).toBe('+25');
  });

  // The crowd line follows the same clear-or-write rule as the cells: an
  // interaction event fills it, anything else blanks it, so a previous
  // event's line can never resurface under a new card.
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

/**
 * A stand-in for the parts of LifeScene that playTurn's same-turn branch
 * touches — the popup's pieces plus the toggles it drives.
 *
 * `clientId` decides whether this device threw the dice: the room seats cid-a
 * as player 0 and cid-c as player 1, and every log here is player 0's.
 */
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
    // Carries the state, so `isMyTurn` — and through it refreshSpin — can
    // tell the thrower from the player whose turn it is about to be.
    room: {
      ...room([
        [0, 'cid-a'],
        [2, 'cid-c'],
      ]),
      state: stateAt(0),
    },
    clientId,
    // The turn already drawn, at the step this device last saw.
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
    // きゅうけい (task 11): refreshBoardButtons now reads this for
    // boardResetButton, and refreshSpin reads it too — closed by default.
    pauseUi: panel(),
    eventDim: overlayPiece(),
    eventInner: overlayPiece(),
    boardResetButton: eventButton(),
    statusButton: eventButton(),
    // takeTurn takes カード down with the die, and closeCoveredHand retires
    // the panel a popup arrives over.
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
    // Stubbed: refreshBoardButtons hands カード its own refresh, and that
    // button's rules are exercised where the panel is, not here. やすむ's own
    // refresh is exercised in its own describe, against its own stand-in.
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
  // A player's (from, to, roll) never repeats within a stage, but a stage
  // advance resets every position to 0 — a later stage's own first turn can
  // mint the exact tuple an earlier stage already used. Comparing the stage
  // too is what tells the two apart, so a listener resuming across a stage
  // boundary does not mistake a fresh turn for a further reveal step of an
  // old one.
  it('treats a same-tuple log at a different stage as a new turn, not a further step', () => {
    const scene = fakeAdvanceScene('cid-a');

    expect(scene.isSameTurn(turnAt(0), 0)).toBe(true);
    expect(scene.isSameTurn(turnAt(0), 1)).toBe(false);
  });

  // A stage-closing spin's own state.stage is already the *next* stage —
  // the advance that produced it bumped `stage` in the same write that set
  // `last` — but the walk it describes ran on the stage it closed out
  // (`advancedFrom`). Comparing raw state.stage would conflate that closing
  // spin with a genuine turn on the new stage sharing its tuple: positions
  // reset to 0 on the advance, so P0 rolling the same die and landing the
  // same tile is exactly as plausible one stage later.
  it('treats a same-tuple log as a new turn when one side is a stage-closing spin', () => {
    const scene = fakeAdvanceScene('cid-a');
    // Drawn: the stage-0-closing spin. state.stage reads 1 (already
    // advanced), but this log's own walked stage — advancedFrom — is 0.
    // `from` sits one roll short of overshooting GOAL_INDEX, the same
    // overshoot-and-clamp shape the old hardcoded 18→23 pair stood for.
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
    // Incoming: a genuine new turn on stage 1, P0's again, sharing the
    // closing spin's tuple by coincidence — advancedFrom null, since this
    // one closes nothing (the others are still short of ゴール).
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
  // showRoomError closes the popup and latches `halted`; the next renderable
  // snapshot clears the latch and drains that same turn one step on. Merely
  // repainting a hidden popup would leave a hidden-but-interactive つぎへ over
  // the board, hide the event from this device, and — since refreshSpin reads
  // eventUi.visible — re-arm ルーレット for the next player while every other
  // device is still reading the popup.
  it('re-opens a popup that was closed underneath it', () => {
    const scene = fakeAdvanceScene('cid-a');
    const done = vi.fn();

    scene.playTurn(stateAt(1), done);

    expect(scene.eventUi.visible).toBe(true);
    expect(scene.nextButton.visible).toBe(true);
    expect(scene.nextButton.interactive).toBe(true);
    expect(done).toHaveBeenCalled();
  });

  // cid-c is the player the turn has already moved to, so a popup this device
  // failed to re-open would hand them the die while everyone else is still
  // reading it — refreshSpin arms ルーレット from eventUi.visible.
  it('leaves ルーレット disabled for the next player once the popup is back up', () => {
    const scene = fakeAdvanceScene('cid-c');

    scene.playTurn(stateAt(1), vi.fn());
    scene.refreshSpin();

    expect(scene.spinMode).toBe('disabled');
  });

  // renderEventPanel runs before setEventActive, which may only ever take the
  // button away: re-opening the popup must not hand つぎへ to a player who did
  // not throw the dice.
  it('re-opens without a button for a player who did not throw', () => {
    const scene = fakeAdvanceScene('cid-c');

    scene.playTurn(stateAt(1), vi.fn());

    expect(scene.eventUi.visible).toBe(true);
    expect(scene.nextButton.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
  });

  // Step 1 is where the numbers arrive; at step 0 the cells hold their space
  // so the button does not move between the two taps.
  it('reveals the stat cells at step 1', () => {
    const scene = fakeAdvanceScene('cid-a');

    scene.playTurn(stateAt(1), vi.fn());

    expect(scene.statCells.every((cell) => cell.value.visible)).toBe(true);
    expect(scene.statCells[0].delta.text).toBe('+300');
    expect(scene.statCells[0].delta.visible).toBe(true);
  });

  // The closing tap: the popup goes down on every device, and the turn ends.
  it('closes the popup at step 2', () => {
    const scene = fakeAdvanceScene('cid-a');
    scene.playTurn(stateAt(1), vi.fn());

    scene.playTurn(stateAt(2), vi.fn());

    expect(scene.eventUi.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
    expect(scene.finishTurn).toHaveBeenCalled();
  });
});

/**
 * A stand-in for the parts of LifeScene that `reveal` touches, layered on
 * `fakeAdvanceScene`. The die-and-walk animation that precedes `reveal` in
 * `playTurn` needs a real Phaser scene, but `reveal` itself does not, so it
 * can be driven directly — which is what lets this reach the actual wedge
 * Codex flagged: a *new* turn (not a further step of one already drawn)
 * whose log has no `step` at all, because the client that minted it predates
 * the `advance` action entirely.
 */
function fakeRevealScene(clientId: string) {
  return {
    // Cues run through the scene's own output, which `halted` mutes.
    cue: LifeScene.prototype['cue'],
    ...fakeAdvanceScene(clientId),
    syncTokens: vi.fn(),
    renderEventContent: vi.fn(),
    starBurst: { explode: vi.fn() },
    puffBurst: { explode: vi.fn() },
    reveal: LifeScene.prototype['reveal'],
    // The landing half of reveal, which reveal tail-calls once any 給料マス
    // splash it had to play is done. Real, not a spy: every case below is
    // about what the landing itself does.
    revealLanding: LifeScene.prototype['revealLanding'],
  };
}

describe('reveal, on a turn minted by a client that predates step', () => {
  // The bug: `?? 0` read an absent step as open (0). A new client landing
  // here for a turn an old client dismissed only *locally* — that old
  // client's bundle has no `advance` to write — opened a synced popup on
  // every new client that turn reached. None of them threw those dice, so
  // eventPanel gave every one of them no button, and refreshSpin disabled
  // ルーレット for as long as the popup stayed visible: the match wedged
  // solid the moment it became a new client's turn. revealStep reads the
  // absence as already-closed, so the popup must not open at all here.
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

  // The wedge itself: cid-c is the player the turn has already moved to. A
  // popup stuck open with no button would leave refreshSpin disabling
  // ルーレット right when it becomes their turn. With the popup never open,
  // refreshSpin arms it instead.
  it('leaves ルーレット armed for the next player instead of disabled', () => {
    const scene = fakeRevealScene('cid-c');
    const legacyLog = turnAt(undefined as unknown as RevealStep);
    const legacyState = stateAt(undefined as unknown as RevealStep);

    scene.reveal(legacyLog, legacyState, vi.fn());
    scene.refreshSpin();

    expect(scene.spinMode).toBe('roll');
  });
});

/** Turn B: a different turn from the one `turnAt`/`stateAt` draw as turn A. */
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
  // Codex P1: this device is still showing turn A's popup — it missed A's
  // closing snapshots (a coalesced resync, or an old bundle dismissing A
  // locally and writing B straight away). Turn B arrives on playTurn's
  // different-turn path and reaches reveal(B). Neither of reveal's two
  // early returns used to call setEventActive(false), so turn A's popup
  // would stay on screen forever — and refreshSpin disables ルーレット on
  // every device while eventUi.visible, wedging the room with no way out
  // but リセット.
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
  // Two tabs share one clientId through localStorage, so one tab can hold
  // カード open while the other commits the turn that shields it.
  // `setEventActive(false)` does not reach it — `closeCoveredHand` only acts
  // when a modal *opens* — so without this the shield splash would play and
  // retire underneath the panel, unseen, leaving it up over stale rows. Same
  // guard, same shape, as playCardUsed.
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
  // The rule — a full hand walks away with nothing — was fine; the reporting
  // was missing. With no `bought` the log fell through to the `event === null`
  // finish, so the token hopped onto the teal square and the turn ended with
  // no card, no popup and no line: from the player's seat, indistinguishable
  // from a broken square, and every watcher saw the same nothing.
  it('plays the full-hand splash instead of finishing silently', () => {
    const scene = { ...fakeRevealScene('cid-a'), playSplash: vi.fn() };
    const log: TurnLog = { ...turnAt(0), event: null, handFull: true };
    const state: LifeState = { ...stateAt(0), last: log };

    scene.reveal(log, state, vi.fn());

    expect(scene.playSplash).toHaveBeenCalledWith('てもちがいっぱい', expect.any(Function));
    expect(scene.finishTurn).not.toHaveBeenCalled();
  });

  // Same overlay hazard as the shielded and card-drawn landings: a second tab
  // can hold カード or ステータス open while this one commits the landing, and
  // the splash sits at depth 19 against ステータス's 20.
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

  // A malformed log carrying both is a shield first: おまもり firing is the
  // louder, rarer beat, and the ordering matches the `bought` branch's own.
  it('plays the shield splash when a log carries both', () => {
    const scene = { ...fakeRevealScene('cid-a'), playSplash: vi.fn() };
    const log: TurnLog = { ...turnAt(0), event: null, shielded: true, handFull: true };
    const state: LifeState = { ...stateAt(0), last: log };

    scene.reveal(log, state, vi.fn());

    expect(scene.playSplash).toHaveBeenCalledWith('おまもりはつどう', expect.any(Function));
  });
});

describe('reveal, on a カードマス landing', () => {
  // The spec's own words: a card square "draws a random card instead of an
  // event (no event popup; the turn log announces the draw)." Before this
  // fix, `bought` set alongside `event === null` fell straight into the
  // silent finish below — the drawer learned only from a badge tick they
  // might not notice until a later turn, and an observer never at all,
  // which matters most for an attack card aimed at them.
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

  // Same overlay hazard as the shielded landing just above: a watcher's
  // second tab can hold カード or ステータス open while this tab commits the
  // draw, and the splash would play and retire underneath either, unseen.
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

  // cardById is total over garbage off the network; a `bought` naming no
  // known card must not throw, and must not draw a splash with nothing in
  // it — the silent event === null finish is the right fallback here, the
  // same one an ordinary eventless landing takes.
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

/**
 * Phaser's clock, as much of it as `commitOrRestore` uses: a delayed call
 * this test fires by hand, so the stall watchdog can be reached without
 * waiting six real seconds for it.
 */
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

/** Lets the commit's `then`/`catch`/`finally` chain run. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * A stand-in for the parts of LifeScene that `onError` and `advanceEvent`
 * touch, layered on `fakeAdvanceScene`.
 *
 * The extra fields are the ones only these methods read: the banner
 * `onError` rewrites, and the `generation`/`leaving` pair and clock that
 * `commitOrRestore` captures across its commit.
 */
function fakeErrorScene(clientId: string) {
  return {
    ...fakeAdvanceScene(clientId),
    generation: 1,
    leaving: false,
    commitAttempt: 0,
    // takeTurn takes やすむ down with the die, for カード's reason.
    restButton: {
      interactive: false,
      disableInteractive() {
        this.interactive = false;
        return this;
      },
    },
    turnText: fakeText(),
    time: fakeClock(),
    // Stubbed: onError retires the job and exam modals and the カード panel,
    // but their mechanics are not what these tests exercise.
    setJobActive(_active: boolean) {},
    setExamActive(_active: boolean) {},
    setHandActive(_active: boolean) {},
    // The music goes down with the board; the real method runs, and the
    // player it calls is stubbed at the top of this file.
    bgmTheme: 0,
    hushAudio: LifeScene.prototype['hushAudio'],
    onError: LifeScene.prototype['onError'],
    advanceEvent: LifeScene.prototype['advanceEvent'],
    rearmNextButton: LifeScene.prototype['rearmNextButton'],
    commitOrRestore: LifeScene.prototype['commitOrRestore'],
    takeTurn: LifeScene.prototype['takeTurn'],
  };
}

/**
 * `holdSplash`'s Phaser, hand-driven: the fade-in tween, the hold timer and
 * the fade-out tween are each fired by the test, so the window *between* them
 * — which is where `halted` can flip — is reachable without waiting on a real
 * clock.
 */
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
    /** Fade in, hold, fade out — the whole beat, with `between` run mid-fade. */
    run(this: { halted: boolean }, between: () => void) {
      tweens[0].onComplete?.(); // fade-in lands, arming the hold timer
      timers[0](); // hold expires, arming the fade-out
      between();
      tweens[1].onComplete?.(); // fade-out lands
    },
    holdSplash: LifeScene.prototype['holdSplash'],
  };
}

describe('holdSplash', () => {
  // The bug: `halted` was read once, before the 300ms fade-out, and the
  // continuation was then told `false` no matter what happened during it. A
  // listener error latching mid-fade left the salary's continuation free to
  // call revealLanding and reopen the event popup the error handler had just
  // closed — and a permanent listener error brings no later snapshot to
  // retire it, so it sat over the recovery UI for good.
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

  // The pre-existing early check, still doing its own job: halted before the
  // fade-out even starts skips the fade entirely.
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

// A 給料マス pays on pass, so its beat is the one splash that is NOT the whole
// turn: the salary plays first, and then whatever the walk actually landed on
// still gets its popup. Everything else in reveal either opens a popup or
// plays a splash that ends the turn.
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

  // The salary is not an event, so a walk that collected one and landed on an
  // empty square still reports the pay and then finishes — the splash must
  // not be swallowed by the silent `event === null` finish.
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

  // Same overlay hazard every other splash guards against: a watcher's second
  // tab can hold カード or ステータス open across the landing, and the splash
  // sits at depth 19 against ステータス's 20.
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

  // The halted contract every splash shares: an error banner latched while
  // the splash held must not be painted over, but `done()` still runs so the
  // replay queue drains.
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
  // The third face of one root cause: dismissal used to be local, so a popup
  // could always be closed by whoever was looking at it. It is a network
  // write now, and this listener is dead — no snapshot will ever arrive to
  // close what is on screen. A player who did not throw has no button at
  // all, so their popup would sit there for the rest of the session.
  it('hides an open event popup', () => {
    const scene = fakeErrorScene('cid-c');
    scene.eventUi.visible = true;

    scene.onError();

    expect(scene.eventUi.visible).toBe(false);
  });

  // The thrower's half: つぎへ stayed live and interactive, so a tap ran
  // advanceEvent against a room this device had already latched as
  // untrusted — exactly what `halted` exists to prevent.
  it('takes つぎへ away from the thrower', () => {
    const scene = fakeErrorScene('cid-a');
    scene.eventUi.visible = true;
    scene.nextButton.setVisible(true).setInteractive();

    scene.onError();

    expect(scene.nextButton.interactive).toBe(false);
  });

  // ステータス needs no network, so it is meant to stay readable under
  // `halted` — but refreshBoardButtons kills it while a popup covers the
  // board, and that popup could never come down. Retiring it hands the
  // frozen player back the one panel that still works.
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
  // `takeTurn` is kept off a room this device cannot trust by refreshSpin,
  // which checks `halted` before ever arming ルーレット. advanceEvent had no
  // equivalent: its only protection was some *other* path having disabled
  // つぎへ first. Under showRoomError's latch `this.room` is the corrupt
  // document itself, so a write built from it is the one thing the latch
  // exists to stop.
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
    // The double-tap guard: the arriving snapshot is what re-paints it.
    expect(scene.nextButton.interactive).toBe(false);
  });
});

/**
 * The popup's one way forward is a write, and the tap that starts it takes
 * つぎへ away until the snapshot it produces paints the next step. Every
 * outcome where that snapshot never comes used to leave the button dead with
 * the popup still up: the player taps, nothing happens, and — since only the
 * thrower may advance, and リセット throws the match away — nothing else on
 * the board can move the game on either.
 */
describe('advanceEvent, when the write never lands', () => {
  /** The popup as the thrower sees it: up, at step 0, with つぎへ live. */
  function open(clientId: string) {
    const scene = fakeErrorScene(clientId);
    scene.eventUi.visible = true;
    scene.nextButton.setVisible(true).setInteractive();
    return scene;
  }

  // The tap's own feedback: the popup cannot move until the room answers, so
  // without this a write in flight is indistinguishable from one that was
  // swallowed — which is what the freeze looked like.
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

    // The write's own snapshot, drained like any other.
    scene.playTurn(stateAt(1), vi.fn());

    expect(scene.eventSpinner.visible).toBe(false);
    expect(scene.nextLabel.visible).toBe(true);
    expect(scene.nextButton.interactive).toBe(true);
  });

  // A popup retired mid-write would otherwise leave the ring turning,
  // hidden, for the rest of the session.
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

  // commitRoom resolving false means the room moved under this tap — which
  // is "someone else's snapshot is on its way" only where there is someone
  // else. In a one-player match nothing will ever write again, so a button
  // left down here is down for the rest of the match.
  it('puts つぎへ back after a write the version guard refused', async () => {
    const scene = open('cid-a');
    vi.mocked(commitRoom).mockReset().mockResolvedValue(false);

    scene.advanceEvent();
    await settle();

    expect(scene.nextButton.interactive).toBe(true);
    expect(scene.nextLabel.text).toBe(RETRY_LABEL);
    expect(scene.eventSpinner.visible).toBe(false);
  });

  // The offline case, and the one with no callback of its own: a Firestore
  // transaction on a device with no network neither resolves nor rejects.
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

  // A write that lands slowly bumps the version through its own snapshot,
  // and that snapshot has already painted the step properly — a watchdog
  // firing behind it would ask for a tap the room does not need.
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

  // Codex P2: the stall gives up on a write but cannot cancel it, so the
  // attempt the player retried past can still answer while its replacement is
  // in flight. Restoring on that answer would take the ring down and hand
  // back a live button over a write that is still running — the double-tap
  // guard undone on exactly the slow path this exists for.
  it('ignores a superseded attempt answering while the retry is in flight', async () => {
    const scene = open('cid-a');
    let refuseFirst = (_landed: boolean) => {};
    vi.mocked(commitRoom)
      .mockReset()
      .mockReturnValueOnce(new Promise<boolean>((resolve) => (refuseFirst = resolve)))
      .mockReturnValue(new Promise<boolean>(() => {}));

    // Tap, stall, tap again: the second write is the live one now.
    scene.advanceEvent();
    scene.time.timers[0].fire();
    scene.advanceEvent();
    expect(scene.eventSpinner.visible).toBe(true);

    // The abandoned first write finally answers — refused, since the room it
    // was minted from is the one the retry is writing to.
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

  // The same dead end on the other button: a spin that never lands leaves
  // ルーレット down, and in a one-player match nothing else will re-arm it.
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

  // カード goes down with the die, and for a sharper reason than tidiness:
  // the pre-spin window is over the moment this write is minted, but nothing
  // on this path re-reads the board buttons until the snapshot lands — so a
  // live カード would open a panel over the very turn being committed.
  it('takes カード down with the die when a spin is minted', () => {
    const scene = fakeErrorScene('cid-a');
    scene.room = { ...scene.room, state: { ...stateAt(2), turn: 0 } };
    scene.state = { ...stateAt(2), turn: 0 };
    scene.cardsButton.interactive = true;
    vi.mocked(commitRoom).mockReset().mockResolvedValue(true);

    scene.takeTurn();

    expect(scene.cardsButton.interactive).toBe(false);
  });

  // やすむ is the same hazard on the other side of ステータス: its window is
  // over the moment the spin is minted, and a live button would write a
  // break into the turn already being committed.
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

/**
 * A stand-in for the parts of LifeScene that refreshJobChoice reads: the
 * guards, the overlays, and the room whose turn drives mustChooseJob.
 */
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
    const scene = fakeJobChoiceScene('cid-a', 0); // school: nothing to choose

    scene.refreshJobChoice();

    expect(scene.activated).toEqual([]);
    expect(scene.rendered).toBe(0);
  });

  it('closes a modal the room has moved past', () => {
    const scene = fakeJobChoiceScene('cid-c', JOB_STAGE); // not the turn owner
    scene.jobUi.visible = true;

    scene.refreshJobChoice();

    expect(scene.activated).toEqual([false]);
  });

  // The two modals are mutually exclusive both ways: refreshExam already
  // excludes jobUi.visible, and this is its twin on refreshJobChoice's side.
  it('stays closed while the exam modal is up', () => {
    const scene = fakeJobChoiceScene('cid-a', JOB_STAGE);
    scene.examUi.visible = true;

    scene.refreshJobChoice();

    expect(scene.activated).toEqual([]);
  });
});

/** As much of the exam button as renderExam/setExamActive drive. */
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

/**
 * A stand-in for the parts of LifeScene that refreshExam reads: the guards,
 * the overlays, and the room whose turn drives mustExamNow — the exam twin
 * of fakeJobChoiceScene.
 *
 * Unlike that fixture, `renderExam` is the *real* prototype method here, not
 * a stub: it is the method that re-arms `examButton` on the
 * repaint-while-open path, and a stub covering it would hide a regression
 * there — which is exactly what shipped uncaught the first time.
 */
function fakeExamScene(clientId: string, stage: number) {
  const base = room([
    [0, 'cid-a'],
    [2, 'cid-c'],
  ]);
  const roomState = { ...stateOf(player('ひろ'), player('さくら')), stage };
  return {
    room: { ...base, state: roomState },
    clientId,
    // renderExam reads `this.state`, the scene's own rendered snapshot, not
    // `this.room.state` — same split as everywhere else in the scene.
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

  // Regression pin: renderExam used to only repaint the bar and never
  // re-arm the button, so a restore that found the room unchanged — a
  // rejected write, a stalled commit, or !landed — took this exact arm
  // (`refreshExam`'s `else if (open)`) and left じゅけんする permanently
  // dead, wedging the whole table. This is what would have caught that.
  it('leaves the exam button interactive after a repaint-while-open', () => {
    const scene = fakeExamScene('cid-a', UNIVERSITY_STAGE);
    scene.examUi.visible = true;
    scene.examButton.disableInteractive();

    scene.refreshExam();

    expect(scene.examButton.interactive).toBe(true);
  });

  it('does nothing when the modal is closed and nothing is pending', () => {
    const scene = fakeExamScene('cid-a', 0); // school: no exam pending

    scene.refreshExam();

    expect(scene.activated).toEqual([]);
  });

  it('closes a modal the room has moved past', () => {
    const scene = fakeExamScene('cid-c', UNIVERSITY_STAGE); // not the turn owner
    scene.examUi.visible = true;

    scene.refreshExam();

    expect(scene.activated).toEqual([false]);
  });

  // The two modals are mutually exclusive both ways: this is refreshExam's
  // side of the guard `refreshJobChoice` carries as `!this.examUi.visible`.
  it('stays closed under the job modal', () => {
    const scene = fakeExamScene('cid-a', UNIVERSITY_STAGE);
    scene.jobUi.visible = true;

    scene.refreshExam();

    expect(scene.activated).toEqual([]);
  });
});

/** As much of a job row as renderJobChoice drives. */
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
  // The losing side of a version race: another tab's choose wins, its
  // snapshot closes this modal, and only then does this tab's write come
  // back false. The restore must re-check the room rather than repaint the
  // rows — hidden containers still hit-test, so rows re-armed under a
  // closed modal would swallow taps across the board.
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
    // 社会人, さくら (owned by cid-c) to choose: stateAt(0) has turn 1.
    scene.room.state = { ...(scene.room.state as LifeState), stage: JOB_STAGE };

    scene.onJobPressed('freeter');
    expect(scene.jobRows.every((row) => !row.button.interactive)).toBe(true);

    // The winner's snapshot lands while the write is in flight: modal down,
    // choice no longer pending.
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

/** A splash's text/tween/timer stand-ins: chainable, and never fire. */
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
    // Cues run through the scene's own output, which `halted` mutes.
    cue: LifeScene.prototype['cue'],
    // Never invoked: onComplete never fires, so nothing past the initial
    // tween setup runs — exactly as much of the splash as these guards
    // need to have executed by.
    add: { text: () => chainableText() },
    tweens: { add: vi.fn() },
    time: { delayedCall: vi.fn() },
    halted: false,
  };
}

/**
 * A stand-in for the parts of LifeScene that `playJobChosen` touches: the
 * two guards ahead of the splash, plus the splash rig so building it does
 * not throw.
 */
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
  // Same hazard as the shielded landing in reveal: a watcher's second tab can
  // hold カード open while this tab commits the job choice, and the splash
  // would play and retire underneath it, unseen.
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

  // playTurn returns early for a job choice without ever reaching reveal,
  // so none of reveal's setEventActive(false) calls run for this beat. A
  // watcher whose listener coalesced away the previous event's closing
  // snapshot can still be showing that stale popup when this job-choice log
  // arrives — and refreshSpin reads eventUi.visible, so a popup left open
  // here disables ルーレット for good, same wedge as the one Codex flagged
  // on playCardUsed.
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

/**
 * A stand-in for the parts of LifeScene that `playExamResult` touches: the
 * two guards ahead of the die throw, plus the throw itself stubbed out —
 * its own mechanics are exercised elsewhere, and stubbing it means its
 * callback (where the verdict splash lives) never has to run for these
 * guards, which fire before it is ever called.
 */
function fakeExamResultScene(clientId: string) {
  const panel = () => ({
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  });
  return {
    // Cues run through the scene's own output, which `halted` mutes.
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
  // Same hazard again: a watcher's second tab can hold カード open while this
  // tab commits the exam result, and 合格！/不合格… would play and retire
  // underneath it, unseen.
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

  // playTurn returns early for an exam result without ever reaching reveal,
  // so none of reveal's setEventActive(false) calls run for this beat. A
  // watcher whose listener coalesced away the previous event's closing
  // snapshot can still be showing that stale popup when this exam-result log
  // arrives — and refreshSpin reads eventUi.visible, so a popup left open
  // here disables ルーレット for good, same wedge as the one Codex flagged
  // on playCardUsed.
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

/**
 * A stand-in for the parts of LifeScene that `playCardUsed` touches: the
 * two guards ahead of the splash, plus `playSplash` stubbed out — its own
 * mechanics (and the finishTurn it drives) are exercised elsewhere, and
 * stubbing it keeps this harness to the guards playCardUsed itself runs.
 */
function fakeCardUsedScene(clientId: string) {
  const panel = () => ({
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  });
  return {
    // Cues run through the scene's own output, which `halted` mutes.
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
  // Codex's flagged finding: playTurn returns early for a card play without
  // ever reaching reveal, so none of reveal's setEventActive(false) calls
  // run for this beat. A watcher whose listener coalesced away the previous
  // event's closing snapshot can still be showing that stale popup when this
  // card-play log arrives — and refreshSpin reads eventUi.visible, so a
  // popup left open here disables ルーレット on every device for good, with
  // no further snapshot ever due to close it.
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

/**
 * A stand-in for the parts of LifeScene that `playCardBought` touches: the
 * one guard ahead of the immediate finish — no splash, so no rig needed.
 */
function fakeCardBoughtScene(clientId: string, mine: number | null = 0) {
  const panel = () => ({
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  });
  return {
    // Cues run through the scene's own output, which `halted` mutes.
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
    // Whose device this is: the buy's one cue is the buyer's alone.
    myPlayerIndex: () => mine,
    playCardBought: LifeScene.prototype['playCardBought'],
  };
}

/** The log playTurn hands playCardBought: a buy, so roll 0 and no movement. */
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
  // Same gap as playCardUsed, on the sibling beat: playTurn returns early
  // for a card buy without ever reaching reveal, so a stale popup left over
  // from a coalesced snapshot stays up through this beat too, wedging
  // refreshSpin's read of eventUi.visible the same way.
  it('retires a stale event popup before finishing the turn', () => {
    const scene = fakeCardBoughtScene('cid-a');
    scene.eventUi.setVisible(true);
    const state = stateOf(player('ひろ'), player('さくら'));

    scene.playCardBought(buyLog(0), state, vi.fn());

    expect(scene.eventUi.visible).toBe(false);
  });

  // A buy draws nothing anyone else can see — the badge on カード ticks up on
  // the buyer's own device and nowhere else. Every device replays the beat,
  // so an unguarded cue would tell the other three a card had changed hands.
  it('sounds the buy on the buyer’s device alone', () => {
    const state = stateOf(player('ひろ'), player('さくら'));

    vi.mocked(playSfx).mockClear();
    fakeCardBoughtScene('cid-a', 0).playCardBought(buyLog(0), state, vi.fn());
    expect(playSfx).toHaveBeenCalledTimes(1);

    vi.mocked(playSfx).mockClear();
    fakeCardBoughtScene('cid-b', 1).playCardBought(buyLog(0), state, vi.fn());
    expect(playSfx).not.toHaveBeenCalled();

    // A spectator holds no seat at all, and hears the buy no more than a
    // player who did not make it.
    vi.mocked(playSfx).mockClear();
    fakeCardBoughtScene('cid-z', null).playCardBought(buyLog(0), state, vi.fn());
    expect(playSfx).not.toHaveBeenCalled();
  });
});

/** A stand-in for the parts of LifeScene that refreshRestButton touches. */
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
    // きゅうけい (task 11): refreshRestButton's own covered check reads
    // this too — closed by default, same as every other panel here.
    pauseUi: panel(),
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    refreshRestButton: LifeScene.prototype['refreshRestButton'],
  };
}

/**
 * Arms the button before a refresh that should take it away, so a refresh
 * that did nothing at all cannot pass a test about it going dead.
 */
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

  // Visible but dead: the table can see that someone is stressed enough to
  // be thinking about it, without being able to rest on their behalf.
  it('shows it dead on someone else’s turn', () => {
    const scene = fakeRestScene({ stress: 90, turn: 1 });
    live(scene);

    scene.refreshRestButton();

    expect(scene.restButton.visible).toBe(true);
    expect(scene.restButton.interactive).toBe(false);
  });

  // It sits outside every popup, so without this a tap reaches straight
  // through whatever covers it — the same hazard カード and ステータス have.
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

  // It writes, so a spectator never gets it at all — the same rule カード
  // lives under.
  it('keeps it off a spectator’s screen', () => {
    const scene = fakeRestScene({ stress: 90, clientId: 'cid-watcher' });
    live(scene);

    scene.refreshRestButton();

    expect(scene.restButton.visible).toBe(false);
  });
});

/**
 * `showResult`'s Phaser and its four rows, hand-driven: the reveal timers and
 * both tweens per rank are fired by the test, so the ceremony's *order* — the
 * whole point of it — is observable without a clock.
 *
 * `setResultActive` is stubbed to the one thing the ceremony reads off it,
 * the panel's visibility: the panel machinery has its own tests above, and
 * the ceremony has no business in them.
 */
function fakeCeremonyScene(...names: string[]) {
  /** The virtual clock's cursor, shared by the scheduler and the driver. */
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
    // Virtual time, because a delayedCall's delay is measured from the moment
    // it is *scheduled*: the winner's confetti stop is armed 1600ms after a
    // reveal that itself lands seconds in, and treating that 1600 as absolute
    // would sort it before beats it really follows.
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
    /**
     * Drains the clock: fires every pending timer soonest-first, including
     * the ones earlier timers schedule. A snapshot taken up front would miss
     * exactly those — and the confetti's own stop is one of them.
     */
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
  // The whole shape of the beat: the ranking arrives one place at a time from
  // the bottom, so the table watches the standings build toward 1位 instead of
  // reading a finished table all at once.
  it('reveals the ranking from last place up to first', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら', 'かい');
    const revealed: number[] = [];

    scene.showResult();
    // Drawn settled, then faded out: the rows are hidden by alpha, and it is
    // the fade tween — not the reveal — that brings each one back.
    expect(scene.resultRows.slice(0, 3).every((row) => row.alpha === 0)).toBe(true);

    // So what marks the moment a rank *arrives* is its text being reset to
    // the zero it counts up from. First occurrence only: the beat that closes
    // the ceremony re-settles every row, which is not a fourth reveal.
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

  // The pause that makes 1位 land. Without it the winner is just the next row
  // at the same cadence as the rest.
  it('holds a drum roll before 1位, longer than the gap between the others', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら', 'かい');

    scene.showResult();
    const at = [...scene.timers].map((timer) => timer.at).sort((a, b) => a - b);

    expect(at[2] - at[1]).toBeGreaterThan(at[1] - at[0]);
  });

  // Confetti and the fanfare used to fire the instant the panel opened, which
  // spent them on the panel rather than on the winner.
  it('reserves the sustained confetti and the fanfare for 1位', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら', 'かい');

    scene.showResult();
    expect(scene.confetti.start).not.toHaveBeenCalled();

    scene.runClock();

    expect(scene.confetti.start).toHaveBeenCalledTimes(1);
    expect(scene.confetti.explode).toHaveBeenCalledTimes(2); // the two runners-up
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

  // The skip the issue asks for: an impatient table taps and gets the whole
  // table at once. killTweensOf strands whatever it interrupts, so the rows
  // have to be *pinned* settled, not merely left wherever the tweens stopped.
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

  // A reload into a room whose match already ended renders the standings
  // where this device came in. Replaying the ceremony there would celebrate a
  // match nobody at this screen watched — the same contract renderAll's
  // `showResult(false)` already holds for the confetti.
  it('does not run for a result merely rendered on arrival', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら');

    scene.showResult(false);

    expect(scene.timers).toEqual([]);
    expect(scene.resultRows.slice(0, 2).map((row) => row.visible)).toEqual([true, true]);
    expect(scene.resultRows.slice(0, 2).map((row) => row.alpha)).toEqual([1, 1]);
  });

  // `ensureGlyphs` resolves asynchronously — up to its 1500ms timeout — and
  // onRoom then re-enters showResult to repaint the typed names. Treating
  // that as a skip suppressed the entire ceremony in the ordinary case: the
  // repaint lands before the first reveal at 700ms, so the confetti and the
  // fanfare never played at all. A repaint refreshes the text; it does not
  // settle the table.
  it('survives a font repaint, keeping the beats it has left', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら', 'かい');
    scene.showResult();

    scene.showResult();

    expect(scene.timers.some((timer) => !timer.removed)).toBe(true);
    expect(scene.resultRows.slice(0, 3).map((row) => row.alpha)).toEqual([0, 0, 0]);

    scene.runClock();

    expect(scene.confetti.start).toHaveBeenCalledTimes(1);
  });

  // And the repaint has to actually reach the beats still queued: they were
  // scheduled against the rows built on the *first* draw, which is exactly
  // the draw that had the wrong font subset.
  it('reveals the repainted name when the subset lands mid-ceremony', () => {
    const scene = fakeCeremonyScene('ひろ', 'さくら');
    scene.showResult();
    scene.state.players[1].name = 'さくらこ';

    scene.showResult();
    scene.runClock();

    expect(scene.resultRows[1].text).toContain('さくらこ');
  });

  // A hidden Phaser object still hit-tests, so a dim left interactive by an
  // interrupted ceremony would go on swallowing taps over the board.
  it('ends when the panel closes, releasing the skip’s hit area', () => {
    const { setResultActive: _stubbed, ...rest } = fakeCeremonyScene('ひろ', 'さくら');
    const live = {
      ...rest,
      // The real one, so the close path is the one under test.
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

  // The bug: the winner's confetti is stopped by a timer 1600ms out, but the
  // ceremony's own finish lands 520ms after that same reveal and retired
  // every timer it held — including this one. The emitter then ran for as
  // long as the panel stayed open. It is cleanup, not a cancellable beat.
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

// FIX E: the turn buttons regressed into the home-indicator gesture area
// when task 10 replaced `HEIGHT - 82`/56px buttons with today's coordinate
// and a 62px button, dropping the "safe-area clearance lives in-scene"
// comment along with the number it explained. These are the constraints the
// coordinator asked for, checked directly against the shipped constants
// rather than by eye — the whole reason to add this is that hand-derived
// coordinates in this exact file have been wrong twice in one session.
describe('turn button / stat card layout (FIX E)', () => {
  // `ensureRoundedRect` pads every texture's canvas by CHIP_PAD a side for
  // the baked drop shadow (see lifeTextures.ts), so a button's real
  // footprint — the thing a system gesture area actually has to clear — is
  // taller than its own logical height. The old `HEIGHT - 82`/56px layout
  // reserved 46px below that padded footprint; this must match or beat it.
  it('reserves at least as much clearance below the turn buttons’ padded texture as the pre-task-10 layout did (46px)', () => {
    const paddedBottom = SPIN_BUTTON_Y + TURN_BUTTON_HEIGHT / 2 + CHIP_PAD;
    expect(HEIGHT - paddedBottom).toBeGreaterThanOrEqual(46);
  });

  // The regression the coordinator actually hit trying it by eye: 869 with
  // a 62px button left only 4px here, not 46.
  it('is not the shipped-then-reverted 869/4px regression', () => {
    const paddedBottom = SPIN_BUTTON_Y + TURN_BUTTON_HEIGHT / 2 + CHIP_PAD;
    expect(HEIGHT - paddedBottom).toBeGreaterThan(4);
  });

  it('keeps at least 16px between the stat card and the turn buttons', () => {
    const cardBottom = CARD_Y + CARD_HEIGHT / 2;
    const buttonTop = SPIN_BUTTON_Y - TURN_BUTTON_HEIGHT / 2;
    expect(buttonTop - cardBottom).toBeGreaterThanOrEqual(16);
  });

  // The die is the whole payoff of a roll, and it is only on screen while it
  // is in the air. Parked at the canvas's bottom-left it was drawn behind the
  // stat card and under the spin button — visible in code, invisible in play,
  // and no test noticed because nothing asserted where it was.
  it('throws the die clear of the stat card rather than behind it', () => {
    const dieBottom = DIE_Y + DIE_SHADOW_DROP;
    const cardTop = CARD_Y - CARD_HEIGHT / 2;

    expect(dieBottom).toBeLessThan(cardTop);
  });

  // Over the path, where the player is already looking — not tucked into a
  // corner beside it.
  it('throws the die over the board', () => {
    const boardTop = tileCenter(0).y;
    const boardBottom = tileCenter(GOAL_INDEX).y;

    expect(DIE_Y).toBeGreaterThan(boardTop);
    expect(DIE_Y).toBeLessThan(boardBottom);
    expect(Math.abs(DIE_X - WIDTH / 2)).toBeLessThan(DIE_SIZE / 2);
  });

  // The board's real bottom is the goal cap's bottom edge, not the last
  // row's centre — an endpoint cap is CHIP_SIZE+14 (see lifeTextures.ts),
  // half of that further down than tileCenter says.
  it('does not let the stat card overlap the board’s own goal cap', () => {
    const goalCapHalf = (CHIP_SIZE + 14) / 2;
    const goalCapBottom = tileCenter(GOAL_INDEX).y + goalCapHalf;
    const cardTop = CARD_Y - CARD_HEIGHT / 2;
    expect(cardTop).toBeGreaterThanOrEqual(goalCapBottom);
  });
});
