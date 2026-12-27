import type { LifeState } from '@aoharu/life-core';
import { parseRoom, START_STATS } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { Tumble } from '../ui/life/controls/tumble';
import { LifeAudio } from '../ui/life/lifeAudio';
import { createTable } from '../ui/life/table/lifeTable';
import { playbackHost } from '../ui/life/table/playbackHost';
import { RoomFeed } from '../ui/life/table/roomFeed';
import { TableButtons } from '../ui/life/table/tableButtons';
import { fakeBoard } from './support/fakeBoard';
import { fakeSpin, idleFeed } from './support/fakeTable';
import { fakeSideButton, player, room, stateOf } from './support/lifeBuilders';
import { seatOf, stateAt, turnAt } from './support/lifeStatusFixtures';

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
    resyncing: false,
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

function fakeBgmScene(stage: number) {
  const table = { halted: false };
  const audio = new LifeAudio(table);
  return { table, audio, tap: () => audio.unlock(stage) };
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
      event: { showStats: vi.fn() },
      fx: { play: record('play'), cover: () => ({ lift: () => {} }) },
      motion: { reduced: () => true },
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
    const hooks = { landed: vi.fn(), done: vi.fn() };
    const cues = [{ kind: 'dust' as const }];

    host.cue(HOP);
    host.finishTurn();
    host.renderAll(state);
    host.renderStage(state);
    host.syncTokens(state);
    host.showYouRing(4);
    host.setSpinMode('throw');
    host.throwDie(5, hooks);
    host.setEventActive(true);
    host.setHandActive(false);
    host.setStatusActive(true);
    host.setJobActive(false);
    host.setExamActive(true);
    host.renderEventContent(log, state);
    host.renderEventPanel(log);
    host.fx.play(cues, 7);

    expect(host.reducedMotion()).toBe(true);
    expect(calls).toEqual([
      ['cue', [HOP]],
      ['finishTurn', []],
      ['renderAll', [state]],
      ['renderStage', [state]],
      ['syncTokens', [state]],
      ['showYouRing', [4]],
      ['setSpinMode', ['throw']],
      ['throw', [5, hooks]],
      ['setEventActive', [true]],
      ['setHandActive', [false]],
      ['setStatusActive', [true]],
      ['setJobActive', [false]],
      ['setExamActive', [true]],
      ['content', [log, state]],
      ['phase', [log]],
      ['play', [cues, 7]],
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
