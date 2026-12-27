import type { LifeState, RevealStep, TurnLog } from '@aoharu/life-core';
import {
  examBarText,
  GOAL_INDEX,
  JOB_STAGE,
  JOBS,
  parseRoom,
  STAGE_NAMES,
  START_STATS,
  UNIVERSITY_STAGE,
} from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import type { ToneSpec } from '../audio/sfx';
import { COMMIT_STALLED_MS, createRoomSession } from '../net/roomSession';
import { Tumble } from '../ui/life/controls/tumble';
import type { CounterConfig, TweenConfig } from '../ui/life/fxScene';
import { LifeAudio } from '../ui/life/lifeAudio';
import { OverlayPanel } from '../ui/life/overlay';
import { EventPanel } from '../ui/life/panels/event';
import { ExamPanel } from '../ui/life/panels/exam';
import { HandPanel } from '../ui/life/panels/hand';
import { JobPanel } from '../ui/life/panels/job';
import { ResultPanel } from '../ui/life/panels/result';
import { createCelebration } from '../ui/life/particles';
import { TurnSplash } from '../ui/life/playback/turnSplash';
import { EventReveal, eventOwnerText } from '../ui/life/table/eventReveal';
import { createTable, myIndex } from '../ui/life/table/lifeTable';
import { PanelDeck } from '../ui/life/table/panelDeck';
import { playbackHost } from '../ui/life/table/playbackHost';
import { RoomFeed } from '../ui/life/table/roomFeed';
import { TableButtons } from '../ui/life/table/tableButtons';
import { TurnActions } from '../ui/life/table/turnActions';
import type { OverlayTweens } from '../ui/lifeChrome';
import type { SpinMode } from '../ui/lifeDice';
import { RETRY_LABEL } from '../ui/lifeEvent';
import { tileAngle, tileCenter, tokenCenter } from '../ui/lifeLayout';
import { fakeBoard } from './support/fakeBoard';
import { asHost, played, resulted, splashSpy } from './support/fakePlayback';
import { fakeBackend, fakeClock, settle } from './support/fakeRoomBackend';
import {
  fakeSheet,
  fakeSpin,
  fakeTumble,
  idleDeckParts,
  idleFeed,
  modal,
  type Sheet,
  wireTable,
} from './support/fakeTable';
import {
  fakeEventParts,
  fakeOverlayParts,
  fakeSideButton,
  fakeSkipDim,
  fakeText,
  player,
  room,
  stateOf,
} from './support/lifeBuilders';
import { parsedLog } from './support/roomFixtures';

function eventFake(tweens: OverlayTweens) {
  const parts = fakeEventParts();
  const overlay = fakeOverlayParts();
  return {
    eventUi: overlay.ui,
    statCells: parts.statCells,
    eventOthers: parts.others,
    nextButton: parts.next,
    nextLabel: parts.nextLabel,
    eventSpinner: parts.spinner,
    starBurst: parts.star,
    puffBurst: parts.puff,
    event: new EventPanel(new OverlayPanel({ tweens }, overlay, []), parts, tweens, () => ''),
  };
}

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

const { playSfx, startBgm } = await import('../audio/player');
const { HOP } = await import('../audio/lifeSfx');
const { lifeBgmLoop } = await import('../audio/music');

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

const seatOf = (index: number) => index * 2;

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
    expect(scene.throwDie).toHaveBeenCalledWith(2, expect.any(Function));
  });
});

describe('playStageAdvance', () => {
  it('brings the ring home with the tokens', () => {
    const scene = fakeAdvanceHomeScene('cid-a');
    const state = { ...stateOf(player('ひろ'), player('さくら')), stage: 1 };

    const splash = new TurnSplash(scene, asHost(scene), () => ({ destroy() {} }));

    played(scene, { tweens: scene.tweens, splash }).playStageAdvance(state, vi.fn());

    const home = tileCenter(0);
    const glide = scene.glides.find((config) => config.targets === scene.board.ring);
    expect(glide).toMatchObject({ x: home.x, y: home.y });
    expect(scene.board.ring.rotation).toBe(tileAngle(0));
  });
});

function fakeControlsScene(
  options: { clientId?: string; stress?: number; turn?: number; covered?: boolean } = {},
) {
  const closed = () => ({ panel: { visible: false } });
  const rester = { ...player('ひろ'), stats: { ...START_STATS, stress: options.stress ?? 90 } };
  const state: LifeState = {
    ...stateOf({ ...rester, cards: ['boots'] }, player('さくら')),
    turn: options.turn ?? 0,
  };
  const cards = fakeSideButton();
  const rest = fakeSideButton();
  const die = {
    show: vi.fn(),
    hide: vi.fn(),
    startTumble: vi.fn(),
    stopTumble: vi.fn(),
    throw: vi.fn(),
  };
  const fake = {
    room: {
      ...room([
        [0, 'cid-a'],
        [1, 'cid-b'],
      ]),
      state,
    },
    clientId: options.clientId ?? 'cid-a',
    state,
    pending: [] as LifeState[],
    halted: false,
    animating: false,
    rendered: true,
    leaving: false,
    stalled: false,
    event: closed(),
    result: closed(),
    status: { panel: { visible: options.covered ?? false } },
    job: closed(),
    exam: closed(),
    hand: closed(),
    pause: closed(),
    die,
    tumble: new Tumble(die, { now: 0 }),
    cards: cards.side,
    cardsButton: cards.button,
    rest: rest.side,
    restButton: rest.button,
    spin: fakeSpin(),
  };
  return Object.assign(fake, { buttons: new TableButtons(fake, fake) });
}

describe('the turn controls, wired to the table', () => {
  it('arms ルーレット on your own turn and offers なげる！ once the die is in hand', () => {
    const scene = fakeControlsScene();

    scene.buttons.refreshSpin();
    const before = scene.spin.mode;
    scene.tumble.start();
    scene.buttons.refreshSpin();

    expect([before, scene.spin.mode]).toEqual(['roll', 'throw']);
  });

  it('takes a tumbling die down when the turn is not yours', () => {
    const scene = fakeControlsScene({ turn: 1 });
    scene.tumble.start();

    scene.buttons.refreshSpin();

    expect(scene.spin.mode).toBe('disabled');
    expect(scene.tumble.active).toBe(false);
    expect(scene.die.hide).toHaveBeenCalled();
  });

  it('takes a tumbling die down when a panel opens over it', () => {
    const scene = fakeControlsScene({ covered: true });
    scene.tumble.start();

    scene.buttons.refreshSpin();

    expect(scene.tumble.active).toBe(false);
  });

  it('offers やすむ on your own turn, but not with a die in hand or on someone else’s turn', () => {
    const scene = fakeControlsScene();
    scene.buttons.refreshRest();
    const offered = scene.restButton.interactive;

    scene.tumble.start();
    scene.buttons.refreshRest();
    const inHand = scene.restButton.interactive;
    const othersTurn = fakeControlsScene({ turn: 1 });
    othersTurn.buttons.refreshRest();

    expect([offered, inHand, othersTurn.restButton.interactive]).toEqual([true, false, false]);
    expect(othersTurn.restButton.visible).toBe(true);
  });

  it('keeps やすむ and カード off a spectator’s screen', () => {
    const scene = fakeControlsScene({ clientId: 'cid-watcher' });

    scene.buttons.refreshRest();
    scene.buttons.refreshCards();

    expect([scene.restButton.visible, scene.cardsButton.visible]).toEqual([false, false]);
  });

  it('arms カード only when the rules let you play a card', () => {
    const mine = fakeControlsScene();
    const others = fakeControlsScene({ turn: 1 });

    mine.buttons.refreshCards();
    others.buttons.refreshCards();

    expect([mine.cardsButton.interactive, others.cardsButton.interactive]).toEqual([true, false]);
  });
});

describe('the turn controls, under a snapshot the board rejects', () => {
  it('completes the error screen without judging the rejected state', () => {
    const scene = fakeControlsScene();
    const { buttons } = scene;
    const header = { notice: vi.fn() };
    const audio = { sync: vi.fn(), hush: vi.fn() };
    const feed = new RoomFeed(scene, {
      ...idleFeed(),
      deck: {
        ...idleFeed().deck,
        setEventActive: () => {
          buttons.refreshRest();
          buttons.refreshCards();
        },
      },
      buttons,
      header,
      audio,
    });
    const broken = { ...player('ひろ'), stats: null };
    const rejected = {
      ...scene.room,
      version: scene.room.version + 1,
      state: { ...stateOf(player('さくら')), players: [broken, player('さくら')], turn: 0 },
    };

    expect(() => feed.onRoom(parseRoom(rejected), true)).not.toThrow();

    expect(scene.halted).toBe(true);
    expect(header.notice).toHaveBeenCalledWith('エラー');
    expect(audio.hush).toHaveBeenCalled();
    expect([scene.restButton.interactive, scene.cardsButton.interactive]).toEqual([false, false]);
  });
});

describe('the playback host', () => {
  function hostRig() {
    const calls: [string, unknown[]][] = [];
    const record =
      (name: string) =>
      (...args: unknown[]) => {
        calls.push([name, args]);
      };
    const table = { ...createTable(), room: room([[0, 'cid-a']]), clientId: 'cid-a' };
    const host = playbackHost(table, {
      board: fakeBoard(seatOf),
      header: { showStage: vi.fn() },
      event: { showStats: vi.fn(), burst: vi.fn() },
      hand: { panel: { visible: false } },
      status: { panel: { visible: false } },
      audio: { cue: record('cue') },
      screen: {
        finishTurn: record('finishTurn'),
        renderAll: record('renderAll'),
        renderStage: record('renderStage'),
        syncTokens: record('syncTokens'),
        showYouRing: record('showYouRing'),
      },
      buttons: { setSpinMode: record('setSpinMode') },
      deck: {
        setEventActive: record('setEventActive'),
        setHandActive: record('setHandActive'),
        setStatusActive: record('setStatusActive'),
        setJobActive: record('setJobActive'),
        setExamActive: record('setExamActive'),
      },
      reveal: { content: record('content'), phase: record('phase') },
      tumble: { throw: record('throw') },
    });
    return { table, host, calls };
  }

  it('forwards each call to the module that owns it, with its arguments', () => {
    const { host, calls } = hostRig();
    const log = turnAt(0);
    const state = stateAt(0);
    const done = vi.fn();

    host.cue(HOP);
    host.finishTurn();
    host.renderAll(state);
    host.renderStage(state);
    host.syncTokens(state);
    host.showYouRing(4);
    host.setSpinMode('throw');
    host.throwDie(5, done);
    host.setEventActive(true);
    host.setHandActive(false);
    host.setStatusActive(true);
    host.setJobActive(false);
    host.setExamActive(true);
    host.renderEventContent(log, state);
    host.renderEventPanel(log);

    expect(calls).toEqual([
      ['cue', [HOP]],
      ['finishTurn', []],
      ['renderAll', [state]],
      ['renderStage', [state]],
      ['syncTokens', [state]],
      ['showYouRing', [4]],
      ['setSpinMode', ['throw']],
      ['throw', [5, done]],
      ['setEventActive', [true]],
      ['setHandActive', [false]],
      ['setStatusActive', [true]],
      ['setJobActive', [false]],
      ['setExamActive', [true]],
      ['content', [log, state]],
      ['phase', [log]],
    ]);
  });

  it('reads the table’s live halted flag, seat and state, and writes the state back', () => {
    const { table, host } = hostRig();
    const state = stateOf(player('ひろ'));

    table.halted = true;
    host.state = state;

    expect(host.halted).toBe(true);
    expect(host.myPlayerIndex()).toBe(0);
    expect(table.state).toBe(state);
  });
});

function fakePanelScene() {
  const confetti = { start: vi.fn(), stop: vi.fn(), explode: vi.fn() };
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

  const tweens = { killTweensOf: vi.fn(), add: vi.fn(), addCounter: vi.fn() };
  const time = { delayedCall: vi.fn() };
  const resultParts = { ...fakeOverlayParts(), dim: fakeSkipDim() };
  const resetButton = button();
  const toMenuButton = button();
  const statusUi = panel();
  const closeStatusButton = button();
  const pauseUi = panel();
  const pauseDim = dimPiece();
  const pauseMenuButton = button();
  const closePauseButton = button();
  const boardResetButton = button();
  const jobParts = fakeOverlayParts();
  const examParts = fakeOverlayParts();
  const examButton = button();
  const handParts = fakeOverlayParts();
  const closeHandButton = button();

  const fake = {
    ...eventFake(tweens),
    time,
    resultUi: resultParts.ui,
    resetButton,
    toMenuButton,
    result: new ResultPanel(
      new OverlayPanel({ tweens }, resultParts, [resetButton, toMenuButton]),
      { rows: [], medals: [], best: fakeText(), skip: resultParts.dim },
      { tweens, time },
      createCelebration(time, confetti),
      vi.fn(),
    ),
    handUi: handParts.ui,
    closeHandButton,
    hand: new HandPanel(
      new OverlayPanel({ tweens }, handParts, [closeHandButton]),
      { paint: () => [] },
      () => ({ title: '', back: '', items: [] }),
      { play: vi.fn(), buy: vi.fn(), close: vi.fn() },
    ),
    jobUi: jobParts.ui,
    job: new JobPanel(new OverlayPanel({ tweens }, jobParts, []), []),
    examUi: examParts.ui,
    examButton,
    exam: new ExamPanel(
      new OverlayPanel({ tweens }, examParts, [examButton]),
      fakeText(),
      examButton,
    ),
    statusUi,
    closeStatusButton,
    status: {
      panel: new OverlayPanel(
        { tweens },
        { ui: statusUi, dim: dimPiece(), inner: overlayPiece() },
        [closeStatusButton],
      ),
      render: vi.fn(),
    },
    pauseUi,
    pauseDim,
    pauseMenuButton,
    closePauseButton,
    boardResetButton,
    pause: {
      panel: new OverlayPanel(
        { tweens },
        { ui: pauseUi, dim: pauseDim, inner: overlayPiece() },
        [pauseMenuButton, closePauseButton],
        { dimCatchesTaps: true },
      ),
      resetButton: boardResetButton,
    },
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    clientId: 'cid-a',
    state: stateOf(player('ひろ'), player('さくら')),
    pending: [] as LifeState[],
    halted: false,
    animating: false,
    spin: fakeSpin(),
    tumble: fakeTumble(),
    tweens,
    confetti,
    statusButton: button(),
    cards: fakeSideButton().side,
    rest: fakeSideButton().side,
  };
  return wireTable(Object.assign(fake, { audio: new LifeAudio(fake) }));
}

function fakeBgmScene(stage: number) {
  const table = { halted: false };
  const audio = new LifeAudio(table);
  return { table, audio, tap: () => audio.unlock(stage) };
}

describe('the board’s cues', () => {
  it('plays what the beat asks for', () => {
    vi.mocked(playSfx).mockClear();

    new LifeAudio({ halted: false }).cue(HOP);

    expect(playSfx).toHaveBeenCalledWith(HOP);
  });

  it('is mute while the board is halted', () => {
    vi.mocked(playSfx).mockClear();

    new LifeAudio({ halted: true }).cue(HOP);

    expect(playSfx).not.toHaveBeenCalled();
  });
});

describe('the board’s music', () => {
  it('starts on the first tap, at the stage the board is on', () => {
    const scene = fakeBgmScene(4);
    vi.mocked(startBgm).mockClear();

    scene.tap();

    expect(startBgm).toHaveBeenCalledTimes(1);
    expect(startBgm).toHaveBeenCalledWith(lifeBgmLoop(4));
  });

  it('leaves a tune alone while the stage keeps its theme', () => {
    const scene = fakeBgmScene(0);
    scene.tap();
    vi.mocked(startBgm).mockClear();

    scene.audio.sync(1);
    scene.audio.sync(2);

    expect(startBgm).not.toHaveBeenCalled();
  });

  it('swaps the tune where the stage turns the theme over', () => {
    const scene = fakeBgmScene(2);
    scene.tap();
    vi.mocked(startBgm).mockClear();

    scene.audio.sync(3);

    expect(startBgm).toHaveBeenCalledWith(lifeBgmLoop(3));
  });

  it('does not start over a board the room error has frozen', () => {
    const scene = fakeBgmScene(0);
    scene.table.halted = true;
    vi.mocked(startBgm).mockClear();

    scene.tap();

    expect(startBgm).not.toHaveBeenCalled();
  });

  it('takes the tune back when the room recovers', () => {
    const scene = fakeBgmScene(3);
    scene.tap();
    scene.table.halted = true;
    scene.audio.hush();
    vi.mocked(startBgm).mockClear();

    scene.table.halted = false;
    scene.audio.sync(3);

    expect(startBgm).toHaveBeenCalledWith(lifeBgmLoop(3));
  });

  it('stays down once the result has silenced it, however often the board is tapped', () => {
    const scene = fakeBgmScene(4);
    scene.tap();
    scene.audio.silence();
    vi.mocked(startBgm).mockClear();

    scene.tap();
    scene.tap();
    scene.audio.sync(4);

    expect(startBgm).not.toHaveBeenCalled();
  });
});

describe('panels that cover each other', () => {
  it('closes the status panel when an event popup opens', () => {
    const scene = fakePanelScene();
    scene.deck.setStatusActive(true);

    scene.deck.setEventActive(true);

    expect(scene.statusUi.visible).toBe(false);
    expect(scene.closeStatusButton.interactive).toBe(false);
  });

  it('closes the status panel when the result panel opens', () => {
    const scene = fakePanelScene();
    scene.deck.setStatusActive(true);

    scene.deck.setResultActive(true);

    expect(scene.statusUi.visible).toBe(false);
    expect(scene.resetButton.interactive).toBe(true);
  });

  it('leaves ルーレット disabled through the handover', () => {
    const scene = fakePanelScene();
    scene.deck.setStatusActive(true);

    scene.deck.setEventActive(true);

    expect(scene.spin.mode).toBe('disabled');
  });

  it('does not reopen the status panel when a popup closes', () => {
    const scene = fakePanelScene();
    scene.deck.setStatusActive(true);
    scene.deck.setEventActive(true);

    scene.deck.setEventActive(false);

    expect(scene.statusUi.visible).toBe(false);
    expect(scene.statusButton.interactive).toBe(true);
  });

  it('closes the カード panel when an event popup opens', () => {
    const scene = fakePanelScene();
    scene.handUi.setVisible(true);

    scene.deck.setEventActive(true);

    expect(scene.handUi.visible).toBe(false);
  });

  it('closes the カード panel when the result panel opens', () => {
    const scene = fakePanelScene();
    scene.handUi.setVisible(true);

    scene.deck.setResultActive(true);

    expect(scene.handUi.visible).toBe(false);
    expect(scene.resetButton.interactive).toBe(true);
  });

  it('takes the music down when the result panel opens', () => {
    const scene = fakePanelScene();

    scene.deck.setResultActive(true);
    vi.mocked(startBgm).mockClear();
    scene.audio.unlock(0);

    expect(startBgm).not.toHaveBeenCalled();
  });

  it('opens the panel without spending the celebration on it', () => {
    const scene = fakePanelScene();
    vi.mocked(playSfx).mockClear();

    scene.deck.setResultActive(true);

    expect(scene.resultUi.visible).toBe(true);
    expect(scene.confetti.start).not.toHaveBeenCalled();
    expect(playSfx).not.toHaveBeenCalled();
    vi.mocked(startBgm).mockClear();
    scene.audio.unlock(0);
    expect(startBgm).not.toHaveBeenCalled();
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
    scene.deck.setPauseActive(true);

    scene.deck[method](true);

    expect(scene.pauseUi.visible).toBe(false);
    expect(scene.pauseMenuButton.interactive).toBe(false);
    expect(scene.closePauseButton.interactive).toBe(false);
  });

  it('does not reopen きゅうけい when a popup closes', () => {
    const scene = fakePanelScene();
    scene.deck.setPauseActive(true);
    scene.deck.setEventActive(true);

    scene.deck.setEventActive(false);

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

    scene.deck.setPauseActive(true);

    expect(scene.pauseUi.visible).toBe(true);
    expect(scene.pauseDim.interactive).toBe(true);
  });

  it('opens きゅうけい normally when nothing else is open', () => {
    const scene = fakePanelScene();

    scene.deck.setPauseActive(true);

    expect(scene.pauseUi.visible).toBe(true);
  });

  it('disarms the dim when きゅうけい closes', () => {
    const scene = fakePanelScene();
    scene.deck.setPauseActive(true);

    scene.deck.setPauseActive(false);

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

    scene.deck.setPauseActive(true);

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

      scene.deck.setPauseActive(true);

      expect(scene.pauseUi.visible).toBe(true);
      expect(scene.boardResetButton.interactive).toBe(false);
    },
  );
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

function advanceParts(clientId: string) {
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
  const statusUi = fakeSheet();
  const pauseUi = fakeSheet();
  const jobUi = fakeSheet();
  const examUi = fakeSheet();
  const handUi = fakeSheet();
  const resultUi = fakeSheet();
  const tweens = { killTweensOf: vi.fn(), add: vi.fn() };
  const cards = fakeSideButton();
  const rest = fakeSideButton();
  return {
    tweens,
    ...eventFake(tweens),
    room: {
      ...room([
        [0, 'cid-a'],
        [2, 'cid-c'],
      ]),
      state: stateAt(0),
    },
    clientId,
    state: stateAt(0) as LifeState | null,
    pending: [] as LifeState[],
    halted: false,
    animating: false,
    rendered: true,
    leaving: false,
    stalled: false,
    tumble: fakeTumble(),
    spin: fakeSpin(),
    resultUi,
    result: modal(resultUi),
    statusUi,
    status: { panel: statusUi, render: vi.fn() },
    jobUi,
    job: { ...modal(jobUi), render: vi.fn(), disarm: vi.fn() },
    examUi,
    exam: { ...modal(examUi), render: vi.fn(), disarm: vi.fn() },
    handUi,
    hand: modal(handUi),
    pauseUi,
    pause: { panel: pauseUi, resetButton: eventButton() },
    statusButton: eventButton(),
    cardsButton: cards.button,
    cards: cards.side,
    restButton: rest.button,
    rest: rest.side,
    audio: { silence: vi.fn() },
    finishTurn: vi.fn(),
  };
}

function wirePlayback<T extends ReturnType<typeof advanceParts>>(fake: T) {
  const wired = wireTable(fake);
  const { buttons, deck } = wired;
  const reveal = new EventReveal(fake, fake.event);
  return Object.assign(wired, {
    reveal,
    myPlayerIndex: () => myIndex(fake),
    setSpinMode: (mode: SpinMode) => buttons.setSpinMode(mode),
    setEventActive: (active: boolean) => deck.setEventActive(active),
    setHandActive: (active: boolean) => deck.setHandActive(active),
    setStatusActive: (active: boolean) => deck.setStatusActive(active),
    renderEventPanel: (log: TurnLog) => reveal.phase(log),
  });
}

function fakeAdvanceScene(clientId: string) {
  return wirePlayback(advanceParts(clientId));
}

describe('playTurn, on a further step of the turn already drawn', () => {
  it('re-opens a popup that was closed underneath it', () => {
    const scene = fakeAdvanceScene('cid-a');
    const done = vi.fn();

    played(scene).playTurn(stateAt(1), done);

    expect(scene.eventUi.visible).toBe(true);
    expect(scene.nextButton.visible).toBe(true);
    expect(scene.nextButton.interactive).toBe(true);
    expect(done).toHaveBeenCalled();
  });

  it('leaves ルーレット disabled for the next player once the popup is back up', () => {
    const scene = fakeAdvanceScene('cid-c');

    played(scene).playTurn(stateAt(1), vi.fn());
    scene.buttons.refreshSpin();

    expect(scene.spin.mode).toBe('disabled');
  });

  it('re-opens without a button for a player who did not throw', () => {
    const scene = fakeAdvanceScene('cid-c');

    played(scene).playTurn(stateAt(1), vi.fn());

    expect(scene.eventUi.visible).toBe(true);
    expect(scene.nextButton.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('reveals the stat cells at step 1', () => {
    const scene = fakeAdvanceScene('cid-a');

    played(scene).playTurn(stateAt(1), vi.fn());

    expect(scene.statCells.every((cell) => cell.value.visible)).toBe(true);
    expect(scene.statCells[0].delta.text).toBe('+300');
    expect(scene.statCells[0].delta.visible).toBe(true);
  });

  it('closes the popup at step 2', () => {
    const scene = fakeAdvanceScene('cid-a');
    played(scene).playTurn(stateAt(1), vi.fn());

    played(scene).playTurn(stateAt(2), vi.fn());

    expect(scene.eventUi.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
    expect(scene.finishTurn).toHaveBeenCalled();
  });
});

function fakeRevealScene(clientId: string) {
  const fake = fakeAdvanceScene(clientId);
  const audio = new LifeAudio(fake);
  return Object.assign(fake, {
    cue: (tones: ToneSpec[]) => audio.cue(tones),
    syncTokens: vi.fn(),
    renderEventContent: vi.fn(),
  });
}

function legacyTurn() {
  const { step: _step, ...stored } = turnAt(0);
  const legacyLog = parsedLog(stored, 2);
  return { legacyLog, legacyState: { ...stateAt(0), last: legacyLog } };
}

describe('reveal, on a turn minted by a client that predates step', () => {
  it('does not open the event popup for a legacy log', () => {
    const scene = fakeRevealScene('cid-c');
    const { legacyLog, legacyState } = legacyTurn();
    const done = vi.fn();

    played(scene).reveal(legacyLog, legacyState, done);

    expect(scene.eventUi.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('leaves ルーレット armed for the next player instead of disabled', () => {
    const scene = fakeRevealScene('cid-c');
    const { legacyLog, legacyState } = legacyTurn();

    scene.room = { ...scene.room, state: legacyState };
    played(scene).reveal(legacyLog, legacyState, vi.fn());
    scene.buttons.refreshSpin();

    expect(scene.spin.mode).toBe('roll');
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

    played(scene).reveal(log, stateB(null, 2), done);

    expect(scene.eventUi.visible).toBe(false);
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('arms ルーレット for the next player once the eventless turn retires the stale popup', () => {
    const scene = fakeRevealScene('cid-a');
    scene.eventUi.visible = true;

    scene.room = { ...scene.room, state: stateB(null, 2) };
    played(scene).reveal(turnB(null, 2), stateB(null, 2), vi.fn());
    scene.buttons.refreshSpin();

    expect(scene.spin.mode).toBe('roll');
  });

  it('hides a stale popup when the new turn arrives already closed', () => {
    const scene = fakeRevealScene('cid-c');
    scene.eventUi.visible = true;
    const log = turnB(ADVANCE_EVENT, 2);
    const done = vi.fn();

    played(scene).reveal(log, stateB(ADVANCE_EVENT, 2), done);

    expect(scene.eventUi.visible).toBe(false);
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('arms ルーレット for the next player once the already-closed turn retires the stale popup', () => {
    const scene = fakeRevealScene('cid-a');
    scene.eventUi.visible = true;

    scene.room = { ...scene.room, state: stateB(ADVANCE_EVENT, 2) };
    played(scene).reveal(turnB(ADVANCE_EVENT, 2), stateB(ADVANCE_EVENT, 2), vi.fn());
    scene.buttons.refreshSpin();

    expect(scene.spin.mode).toBe('roll');
  });
});

describe('reveal, on a shielded landing', () => {
  it('closes the カード panel before playing the shield splash', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    scene.handUi.setVisible(true);
    const log: TurnLog = { ...turnAt(0), event: null, shielded: true };
    const state: LifeState = { ...stateAt(0), last: log };

    played(scene, { splash }).reveal(log, state, vi.fn());

    expect(scene.handUi.visible).toBe(false);
  });
});

describe('reveal, on a カードマス landing over a full hand', () => {
  it('plays the full-hand splash instead of finishing silently', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    const log: TurnLog = { ...turnAt(0), event: null, handFull: true };
    const state: LifeState = { ...stateAt(0), last: log };

    played(scene, { splash }).reveal(log, state, vi.fn());

    expect(splash.play).toHaveBeenCalledWith('てもちがいっぱい', expect.any(Function));
    expect(scene.finishTurn).not.toHaveBeenCalled();
  });

  it('closes the カード panel and ステータス before playing the splash', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    scene.handUi.setVisible(true);
    scene.statusUi.setVisible(true);
    const log: TurnLog = { ...turnAt(0), event: null, handFull: true };
    const state: LifeState = { ...stateAt(0), last: log };

    played(scene, { splash }).reveal(log, state, vi.fn());

    expect(scene.handUi.visible).toBe(false);
    expect(scene.statusUi.visible).toBe(false);
  });

  it('plays the shield splash when a log carries both', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    const log: TurnLog = { ...turnAt(0), event: null, shielded: true, handFull: true };
    const state: LifeState = { ...stateAt(0), last: log };

    played(scene, { splash }).reveal(log, state, vi.fn());

    expect(splash.play).toHaveBeenCalledWith('おまもりはつどう', expect.any(Function));
  });
});

describe('reveal, on a カードマス landing', () => {
  it('plays the draw splash naming the card, instead of finishing silently', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    const log: TurnLog = { ...turnAt(0), event: null, bought: 'boots' };
    const state: LifeState = { ...stateAt(0), last: log };

    played(scene, { splash }).reveal(log, state, vi.fn());

    expect(splash.play).toHaveBeenCalledWith('カードをひいた\nスピードくつ', expect.any(Function));
    expect(scene.finishTurn).not.toHaveBeenCalled();
  });

  it('closes the カード panel and ステータス before playing the draw splash', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    scene.handUi.setVisible(true);
    scene.statusUi.setVisible(true);
    const log: TurnLog = { ...turnAt(0), event: null, bought: 'boots' };
    const state: LifeState = { ...stateAt(0), last: log };

    played(scene, { splash }).reveal(log, state, vi.fn());

    expect(scene.handUi.visible).toBe(false);
    expect(scene.statusUi.visible).toBe(false);
  });

  it('finishes silently, without an empty splash, when bought names no known card', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    const log: TurnLog = { ...turnAt(0), event: null, bought: 'ninja' };
    const state: LifeState = { ...stateAt(0), last: log };
    const done = vi.fn();

    expect(() => played(scene, { splash }).reveal(log, state, done)).not.toThrow();

    expect(splash.play).not.toHaveBeenCalled();
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });
});

interface JobPart {
  panel: Sheet;
  setActive(active: boolean): void;
  render(choices: boolean[]): void;
  disarm(): void;
}

function fakeErrorScene(clientId: string, over: { job?: JobPart } = {}) {
  const backend = fakeBackend();
  const clock = fakeClock();
  const parts = advanceParts(clientId);
  const job: JobPart = over.job ?? parts.job;
  const fake = wirePlayback(
    Object.assign(parts, {
      job,
      backend,
      clock,
      session: createRoomSession(backend, clock, { onRoom() {}, onError() {} }),
      header: { notice: vi.fn() },
    }),
  );
  const audio = new LifeAudio(fake);
  const actions = new TurnActions(fake, fake);
  const feed = new RoomFeed(fake, {
    ...idleFeed(),
    ...fake,
    audio: { sync: (stage: number) => audio.sync(stage), hush: () => audio.hush() },
  });
  return Object.assign(fake, { actions, feed });
}

describe('reveal, on a walk that collected a salary', () => {
  const paidTurn = (over: Partial<TurnLog> = {}): TurnLog => ({
    ...turnAt(0),
    paid: 120,
    ...over,
  });

  it('holds the salary splash before opening the landing popup', () => {
    const order: string[] = [];
    const splash = splashSpy({
      hold: vi.fn((text: string, resume: (halted: boolean) => void) => {
        order.push(`splash:${text}`);
        resume(false);
      }),
    });
    const scene = fakeRevealScene('cid-a');
    scene.renderEventContent.mockImplementation(() => order.push('popup'));
    const log = paidTurn();

    played(scene, { splash }).reveal(log, { ...stateAt(0), last: log }, vi.fn());

    expect(order).toEqual(['splash:ひろに\nきゅうりょう\nお金 +120', 'popup']);
    expect(scene.eventUi.visible).toBe(true);
  });

  it('plays the salary even when the landing itself deals nothing', () => {
    const splash = splashSpy({
      hold: vi.fn((_text: string, resume: (halted: boolean) => void) => resume(false)),
    });
    const scene = fakeRevealScene('cid-a');
    const log = paidTurn({ event: null, step: 2 });
    const done = vi.fn();

    played(scene, { splash }).reveal(log, { ...stateAt(2), last: log }, done);

    expect(splash.hold).toHaveBeenCalled();
    expect(scene.finishTurn).toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('closes the カード panel and ステータス before the salary splash', () => {
    const splash = splashSpy({ hold: vi.fn() });
    const scene = fakeRevealScene('cid-a');
    scene.handUi.setVisible(true);
    scene.statusUi.setVisible(true);
    const log = paidTurn();

    played(scene, { splash }).reveal(log, { ...stateAt(0), last: log }, vi.fn());

    expect(scene.handUi.visible).toBe(false);
    expect(scene.statusUi.visible).toBe(false);
  });

  it('drains the queue without opening the popup when halted mid-splash', () => {
    const splash = splashSpy({
      hold: vi.fn((_text: string, resume: (halted: boolean) => void) => resume(true)),
    });
    const scene = fakeRevealScene('cid-a');
    const log = paidTurn();
    const done = vi.fn();

    played(scene, { splash }).reveal(log, { ...stateAt(0), last: log }, done);

    expect(scene.renderEventContent).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalled();
  });

  it('leaves a walk that collected nothing untouched', () => {
    const splash = splashSpy();
    const scene = fakeRevealScene('cid-a');
    const log = turnAt(0);

    played(scene, { splash }).reveal(log, stateAt(0), vi.fn());

    expect(splash.hold).not.toHaveBeenCalled();
    expect(scene.eventUi.visible).toBe(true);
  });
});

describe('onError, with an event popup open', () => {
  it('hides an open event popup', () => {
    const scene = fakeErrorScene('cid-c');
    scene.eventUi.visible = true;

    scene.feed.onError();

    expect(scene.eventUi.visible).toBe(false);
  });

  it('takes つぎへ away from the thrower', () => {
    const scene = fakeErrorScene('cid-a');
    scene.eventUi.visible = true;
    scene.nextButton.setVisible(true).setInteractive();

    scene.feed.onError();

    expect(scene.nextButton.interactive).toBe(false);
  });

  it('brings ステータス back for a player frozen under the popup', () => {
    const scene = fakeErrorScene('cid-c');
    scene.eventUi.visible = true;
    scene.statusButton.disableInteractive();

    scene.feed.onError();

    expect(scene.statusButton.interactive).toBe(true);
  });

  it('still latches halted and disables ルーレット', () => {
    const scene = fakeErrorScene('cid-a');
    scene.eventUi.visible = true;

    scene.feed.onError();

    expect(scene.halted).toBe(true);
    expect(scene.spin.mode).toBe('disabled');
  });
});

describe('advanceEvent, under a latched error', () => {
  it('refuses to write against a room this device has latched as untrusted', () => {
    const scene = fakeErrorScene('cid-a');
    scene.halted = true;

    scene.actions.advanceEvent();

    expect(scene.backend.commit).not.toHaveBeenCalled();
  });

  it('still writes the advance on the ordinary path', () => {
    const scene = fakeErrorScene('cid-a');

    scene.actions.advanceEvent();

    expect(scene.backend.commit).toHaveBeenCalledTimes(1);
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

    scene.actions.advanceEvent();

    expect(scene.eventSpinner.visible).toBe(true);
    expect(scene.nextLabel.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('takes the ring down once the step it was waiting for arrives', () => {
    const scene = open('cid-a');
    scene.actions.advanceEvent();

    played(scene).playTurn(stateAt(1), vi.fn());

    expect(scene.eventSpinner.visible).toBe(false);
    expect(scene.nextLabel.visible).toBe(true);
    expect(scene.nextButton.interactive).toBe(true);
  });

  it('takes the ring down when the popup is retired mid-write', () => {
    const scene = open('cid-a');
    scene.actions.advanceEvent();

    scene.setEventActive(false);

    expect(scene.eventSpinner.visible).toBe(false);
  });

  it('puts つぎへ back after a rejected write', async () => {
    const scene = open('cid-a');
    scene.backend.commit.mockRejectedValue(new Error('offline'));

    scene.actions.advanceEvent();
    await settle();

    expect(scene.nextButton.interactive).toBe(true);
    expect(scene.nextLabel.text).toBe(RETRY_LABEL);
    expect(scene.eventSpinner.visible).toBe(false);
  });

  it('puts つぎへ back after a write the version guard refused', async () => {
    const scene = open('cid-a');
    scene.backend.commit.mockResolvedValue(false);

    scene.actions.advanceEvent();
    await settle();

    expect(scene.nextButton.interactive).toBe(true);
    expect(scene.nextLabel.text).toBe(RETRY_LABEL);
    expect(scene.eventSpinner.visible).toBe(false);
  });

  it('leaves つぎへ down when the board halted before the refusal answered', async () => {
    const scene = open('cid-a');
    scene.backend.commit.mockResolvedValue(false);

    scene.actions.advanceEvent();
    scene.halted = true;
    await settle();

    expect(scene.nextButton.interactive).toBe(false);
  });

  it('leaves つぎへ down when the scene is leaving at the stall', () => {
    const scene = open('cid-a');

    scene.actions.advanceEvent();
    scene.leaving = true;
    scene.clock.advance(COMMIT_STALLED_MS);

    expect(scene.nextButton.interactive).toBe(false);
  });

  it('puts つぎへ back when the write is still in flight at the stall', async () => {
    const scene = open('cid-a');

    scene.actions.advanceEvent();
    expect(scene.nextButton.interactive).toBe(false);
    scene.clock.advance(COMMIT_STALLED_MS);

    expect(scene.nextButton.interactive).toBe(true);
    expect(scene.nextLabel.text).toBe(RETRY_LABEL);
  });

  it('leaves the button alone when the stall finds a room that moved on', () => {
    const scene = open('cid-a');

    scene.actions.advanceEvent();
    scene.backend.push({ ...scene.room, version: scene.room.version + 1 });
    scene.clock.advance(COMMIT_STALLED_MS);

    expect(scene.nextButton.interactive).toBe(false);
  });

  it('ignores a superseded attempt answering while the retry is in flight', async () => {
    const scene = open('cid-a');
    let refuseFirst = (_landed: boolean) => {};
    scene.backend.commit.mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        refuseFirst = resolve;
      }),
    );

    scene.actions.advanceEvent();
    scene.clock.advance(COMMIT_STALLED_MS);
    scene.actions.advanceEvent();
    expect(scene.eventSpinner.visible).toBe(true);

    refuseFirst(false);
    await settle();

    expect(scene.eventSpinner.visible).toBe(true);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('cancels the stall watchdog once the write lands', async () => {
    const scene = open('cid-a');
    scene.backend.commit.mockResolvedValue(true);

    scene.actions.advanceEvent();
    await settle();
    scene.clock.advance(COMMIT_STALLED_MS);

    expect(scene.clock.pending()).toBe(0);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('re-arms ルーレット after a spin the version guard refused', async () => {
    const scene = fakeErrorScene('cid-a');
    scene.room = { ...scene.room, state: { ...stateAt(2), turn: 0 } };
    scene.state = { ...stateAt(2), turn: 0 };
    scene.backend.commit.mockResolvedValue(false);

    scene.tumble.start();
    scene.actions.spinPressed();
    expect(scene.spin.mode).toBe('disabled');
    await settle();

    expect(scene.spin.mode).toBe('throw');
  });

  it('takes カード down with the die when a spin is minted', () => {
    const scene = fakeErrorScene('cid-a');
    scene.room = { ...scene.room, state: { ...stateAt(2), turn: 0 } };
    scene.state = { ...stateAt(2), turn: 0 };
    scene.cardsButton.interactive = true;

    scene.tumble.start();
    scene.actions.spinPressed();

    expect(scene.cardsButton.interactive).toBe(false);
  });

  it('takes やすむ down with the die when a spin is minted', () => {
    const scene = fakeErrorScene('cid-a');
    scene.room = { ...scene.room, state: { ...stateAt(2), turn: 0 } };
    scene.state = { ...stateAt(2), turn: 0 };
    scene.restButton.interactive = true;

    scene.tumble.start();
    scene.actions.spinPressed();

    expect(scene.restButton.interactive).toBe(false);
  });
});

function fakeJobChoiceScene(clientId: string, stage: number) {
  const base = room([
    [0, 'cid-a'],
    [2, 'cid-c'],
  ]);
  const state = { ...stateOf(player('ひろ'), player('さくら')), stage };
  const parts = idleDeckParts();
  const scene = {
    jobUi: parts.job.panel,
    examUi: parts.exam.panel,
    activated: [] as boolean[],
    rendered: 0,
  };
  const table = {
    room: { ...base, state },
    clientId,
    state,
    pending: [],
    halted: false,
    animating: false,
  };
  const deck = new PanelDeck(table, {
    ...parts,
    job: {
      panel: scene.jobUi,
      setActive: (active: boolean) => {
        scene.activated.push(active);
        scene.jobUi.setVisible(active);
      },
      render: () => {
        scene.rendered += 1;
      },
    },
  });
  return Object.assign(scene, { deck });
}

describe('refreshJobChoice', () => {
  it('opens for the turn owner with a pending choice', () => {
    const scene = fakeJobChoiceScene('cid-a', JOB_STAGE);

    scene.deck.refreshJobChoice();

    expect(scene.activated).toEqual([true]);
  });

  it('repaints the rows when already open, without reopening', () => {
    const scene = fakeJobChoiceScene('cid-a', JOB_STAGE);
    scene.jobUi.visible = true;

    scene.deck.refreshJobChoice();

    expect(scene.activated).toEqual([]);
    expect(scene.rendered).toBe(1);
  });

  it('does nothing when the modal is closed and nothing is pending', () => {
    const scene = fakeJobChoiceScene('cid-a', 0);

    scene.deck.refreshJobChoice();

    expect(scene.activated).toEqual([]);
    expect(scene.rendered).toBe(0);
  });

  it('closes a modal the room has moved past', () => {
    const scene = fakeJobChoiceScene('cid-c', JOB_STAGE);
    scene.jobUi.visible = true;

    scene.deck.refreshJobChoice();

    expect(scene.activated).toEqual([false]);
  });

  it('stays closed while the exam modal is up', () => {
    const scene = fakeJobChoiceScene('cid-a', JOB_STAGE);
    scene.examUi.visible = true;

    scene.deck.refreshJobChoice();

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
  const state = { ...stateOf(player('ひろ'), player('さくら')), stage };
  const examParts = fakeOverlayParts();
  const examBar = fakeText();
  const examButton = fakeExamButton();
  const examPanel = new ExamPanel(
    new OverlayPanel({ tweens: { killTweensOf: vi.fn(), add: vi.fn() } }, examParts, [examButton]),
    examBar,
    examButton,
  );
  const parts = idleDeckParts();
  const scene = {
    examUi: examParts.ui,
    examBar,
    examButton,
    jobUi: parts.job.panel,
    activated: [] as boolean[],
  };
  const table = {
    room: { ...base, state },
    clientId,
    state,
    pending: [],
    halted: false,
    animating: false,
  };
  const deck = new PanelDeck(table, {
    ...parts,
    exam: {
      panel: examParts.ui,
      setActive: (active: boolean) => {
        scene.activated.push(active);
        examParts.ui.setVisible(active);
      },
      render: (barText: string) => examPanel.render(barText),
    },
  });
  return Object.assign(scene, { deck });
}

describe('refreshExam', () => {
  it('opens for the turn owner with a pending exam', () => {
    const scene = fakeExamScene('cid-a', UNIVERSITY_STAGE);

    scene.deck.refreshExam();

    expect(scene.activated).toEqual([true]);
  });

  it('repaints the bar when already open, without reopening', () => {
    const scene = fakeExamScene('cid-a', UNIVERSITY_STAGE);
    scene.examUi.setVisible(true);

    scene.deck.refreshExam();

    expect(scene.activated).toEqual([]);
    expect(scene.examBar.text).toBe(examBarText(START_STATS.smart));
  });

  it('leaves the exam button interactive after a repaint-while-open', () => {
    const scene = fakeExamScene('cid-a', UNIVERSITY_STAGE);
    scene.examUi.setVisible(true);
    scene.examButton.disableInteractive();

    scene.deck.refreshExam();

    expect(scene.examButton.interactive).toBe(true);
  });

  it('does nothing when the modal is closed and nothing is pending', () => {
    const scene = fakeExamScene('cid-a', 0);

    scene.deck.refreshExam();

    expect(scene.activated).toEqual([]);
  });

  it('closes a modal the room has moved past', () => {
    const scene = fakeExamScene('cid-c', UNIVERSITY_STAGE);
    scene.examUi.setVisible(true);

    scene.deck.refreshExam();

    expect(scene.activated).toEqual([false]);
  });

  it('stays closed under the job modal', () => {
    const scene = fakeExamScene('cid-a', UNIVERSITY_STAGE);
    scene.jobUi.visible = true;

    scene.deck.refreshExam();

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
    const jobParts = fakeOverlayParts();
    jobParts.ui.setVisible(true);
    const jobRows = Array.from({ length: JOBS.length }, fakeJobRow);
    const jobPanel = new JobPanel(
      new OverlayPanel({ tweens: { killTweensOf: vi.fn(), add: vi.fn() } }, jobParts, []),
      jobRows,
    );
    const activated: boolean[] = [];
    const jobUi = fakeSheet();
    jobUi.setVisible(true);
    const scene = fakeErrorScene('cid-c', {
      job: {
        panel: jobUi,
        setActive: (active: boolean) => {
          activated.push(active);
          jobUi.setVisible(active);
        },
        render: (choices: boolean[]) => jobPanel.render(choices),
        disarm: () => jobPanel.disarm(),
      },
    });
    scene.room.state = { ...(scene.room.state as LifeState), stage: JOB_STAGE };
    scene.backend.commit.mockResolvedValue(false);

    scene.actions.jobPressed('freeter');
    expect(jobRows.every((row) => !row.button.interactive)).toBe(true);

    jobUi.visible = false;
    const moved = scene.room.state as LifeState;
    scene.room = {
      ...scene.room,
      state: { ...moved, players: moved.players.map((p) => ({ ...p, job: 'freeter' })) },
    };

    await settle();

    expect(jobRows.every((row) => !row.button.interactive)).toBe(true);
    expect(activated).toEqual([]);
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
    cue(tones: ToneSpec[]) {
      new LifeAudio(this).cue(tones);
    },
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
  const statusUi = panel();
  const jobUi = panel();
  const eventUi = panel();
  const handUi = panel();
  return {
    ...fakeSplashRig(),
    clientId,
    eventUi,
    event: { panel: eventUi },
    statusUi,
    status: { panel: statusUi },
    handUi,
    hand: { panel: handUi },
    jobUi,
    job: { panel: jobUi },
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

    resulted(scene).playJobChosen(log, state, vi.fn());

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

    resulted(scene).playJobChosen(log, state, vi.fn());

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
  const statusUi = panel();
  const examUi = panel();
  const eventUi = panel();
  const handUi = panel();
  return {
    halted: false,
    cue(tones: ToneSpec[]) {
      new LifeAudio(this).cue(tones);
    },
    clientId,
    eventUi,
    event: { panel: eventUi },
    statusUi,
    status: { panel: statusUi },
    handUi,
    hand: { panel: handUi },
    examUi,
    exam: { panel: examUi },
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

    resulted(scene).playExamResult(log, state, vi.fn());

    expect(scene.handUi.visible).toBe(false);
  });

  it('closes the exam panel as the result plays', () => {
    const scene = fakeExamResultScene('cid-a');
    scene.examUi.setVisible(true);
    const log: TurnLog = {
      player: 0,
      roll: 3,
      from: 10,
      to: 10,
      event: null,
      exam: { roll: 3, required: 50, passed: false },
      advancedFrom: null,
      step: 0,
    };

    resulted(scene).playExamResult(log, stateOf(player('ひろ')), vi.fn());

    expect(scene.examUi.visible).toBe(false);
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

    resulted(scene).playExamResult(log, state, vi.fn());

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
  const statusUi = panel();
  const eventUi = panel();
  const handUi = panel();
  return {
    halted: false,
    cue(tones: ToneSpec[]) {
      new LifeAudio(this).cue(tones);
    },
    clientId,
    eventUi,
    event: { panel: eventUi },
    statusUi,
    status: { panel: statusUi },
    handUi,
    hand: { panel: handUi },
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

    resulted(scene).playCardUsed(log, state, vi.fn());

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
  const eventUi = panel();
  const handUi = panel();
  return {
    halted: false,
    cue(tones: ToneSpec[]) {
      new LifeAudio(this).cue(tones);
    },
    clientId,
    eventUi,
    event: { panel: eventUi },
    handUi,
    hand: { panel: handUi },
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

    resulted(scene).playCardBought(buyLog(0), state, vi.fn());

    expect(scene.eventUi.visible).toBe(false);
  });

  it('sounds the buy on the buyer’s device alone', () => {
    const state = stateOf(player('ひろ'), player('さくら'));

    vi.mocked(playSfx).mockClear();
    resulted(fakeCardBoughtScene('cid-a', 0)).playCardBought(buyLog(0), state, vi.fn());
    expect(playSfx).toHaveBeenCalledTimes(1);

    vi.mocked(playSfx).mockClear();
    resulted(fakeCardBoughtScene('cid-b', 1)).playCardBought(buyLog(0), state, vi.fn());
    expect(playSfx).not.toHaveBeenCalled();

    vi.mocked(playSfx).mockClear();
    resulted(fakeCardBoughtScene('cid-z', null)).playCardBought(buyLog(0), state, vi.fn());
    expect(playSfx).not.toHaveBeenCalled();
  });
});
