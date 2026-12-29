import type { LifeState, TurnLog } from '@aoharu/life-core';
import { applyAdvance, applySpin, STAGES, START_STATS, UNIVERSITY_STAGE } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { EventReveal } from '../ui/life/table/eventReveal';
import { createTable, type LifeTable } from '../ui/life/table/lifeTable';
import { PanelDeck } from '../ui/life/table/panelDeck';
import { RoomFeed } from '../ui/life/table/roomFeed';
import { TableButtons } from '../ui/life/table/tableButtons';
import { TableScreen } from '../ui/life/table/tableScreen';
import { TurnActions } from '../ui/life/table/turnActions';
import { PLAYER_TEXT_CSS } from '../ui/playerColors';
import { settle } from './support/fakeRoomBackend';
import { fakeTumble, idleDeckParts, idleFeed, idleScreen } from './support/fakeTable';
import { player, room, stateOf } from './support/lifeBuilders';
import { playing } from './support/roomFixtures';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../ui/fontReady', () => ({ ensureGlyphs: () => Promise.resolve() }));

function tableAt(state: LifeState, clientId = 'cid-a'): LifeTable {
  return {
    ...createTable(),
    room: {
      ...room([
        [0, 'cid-a'],
        [2, 'cid-c'],
      ]),
      state,
    },
    clientId,
    state,
    rendered: true,
  };
}

const twoPlayers = () => stateOf(player('ひろ'), player('さくら'));
const examDue = () => ({ ...twoPlayers(), stage: UNIVERSITY_STAGE });
const tired = () => {
  const ひろ = { ...player('ひろ'), stats: { ...START_STATS, stress: 90 }, cards: ['boots'] };
  return stateOf(ひろ, player('さくら'));
};

describe('PanelDeck', () => {
  it('opens a pending exam once ステータス closes over it', () => {
    const parts = idleDeckParts();
    const deck = new PanelDeck(tableAt(examDue()), parts);
    parts.status.panel.setVisible(true);

    deck.setStatusActive(false);

    expect(parts.exam.panel.visible).toBe(true);
  });

  it('keeps ステータス out of reach while a beat is playing', () => {
    const parts = idleDeckParts();
    const deck = new PanelDeck({ ...tableAt(twoPlayers()), animating: true }, parts);

    deck.refreshBoardButtons();

    expect(parts.statusButton.disableInteractive).toHaveBeenCalled();
    expect(parts.statusButton.setInteractive).not.toHaveBeenCalled();
  });
});

function actionsAt(table: LifeTable) {
  const parts = {
    session: { commit: vi.fn(), commitOrRestore: vi.fn() },
    buttons: {
      refreshSpin: vi.fn(),
      setSpinMode: vi.fn(),
      refreshCards: vi.fn(),
      refreshRest: vi.fn(),
    },
    deck: { setHandActive: vi.fn(), refreshJobChoice: vi.fn(), refreshExam: vi.fn() },
    tumble: fakeTumble(),
    cards: { disarm: vi.fn() },
    rest: { disarm: vi.fn() },
    job: { disarm: vi.fn() },
    exam: { disarm: vi.fn() },
    event: { panel: { visible: false }, disarmNext: vi.fn() },
    reveal: { phase: vi.fn() },
  };
  return { parts, actions: new TurnActions(table, parts) };
}

describe('TurnActions', () => {
  it('takes やすむ, カード and ルーレット down while a rest is written', () => {
    const { parts, actions } = actionsAt(tableAt(tired()));

    actions.restPressed();

    expect(parts.rest.disarm).toHaveBeenCalled();
    expect(parts.cards.disarm).toHaveBeenCalled();
    expect(parts.buttons.setSpinMode).toHaveBeenCalledWith('disabled');
    expect(parts.session.commitOrRestore).toHaveBeenCalledTimes(1);
  });

  it('shows the throw as on its way until the server answers', () => {
    const { parts, actions } = actionsAt(tableAt(twoPlayers()));

    actions.spinPressed();
    actions.spinPressed();

    expect(parts.buttons.setSpinMode).toHaveBeenLastCalledWith('waiting');
    expect(parts.session.commitOrRestore).toHaveBeenCalledTimes(1);
  });

  it('opens the カード panel only on a board that is not halted', () => {
    const live = actionsAt(tableAt(tired()));
    const halted = actionsAt({ ...tableAt(tired()), halted: true });

    live.actions.cardsPressed();
    halted.actions.cardsPressed();

    expect(live.parts.deck.setHandActive).toHaveBeenCalledWith(true);
    expect(halted.parts.deck.setHandActive).not.toHaveBeenCalled();
  });

  it('sends each move as an action and leaves the dice to the server', () => {
    const rest = actionsAt(tableAt(tired()));
    const exam = actionsAt(tableAt(examDue()));
    const spin = actionsAt(tableAt(twoPlayers()));
    const buy = actionsAt(tableAt(tired()));
    const play = actionsAt(tableAt(tired()));
    const random = vi.spyOn(Math, 'random');

    rest.actions.restPressed();
    exam.actions.examPressed();
    spin.actions.spinPressed();
    spin.actions.spinPressed();
    buy.actions.buyCard();
    play.actions.playCard({ card: 'boots' });

    const sent = (parts: { session: { commitOrRestore: ReturnType<typeof vi.fn> } }) =>
      parts.session.commitOrRestore.mock.calls.map(([action]) => action);
    expect(sent(rest.parts)).toEqual([{ type: 'rest' }]);
    expect(sent(exam.parts)).toEqual([{ type: 'exam' }]);
    expect(sent(spin.parts)).toEqual([{ type: 'spin' }]);
    expect(sent(buy.parts)).toEqual([{ type: 'buy' }]);
    expect(sent(play.parts)).toEqual([{ type: 'play', card: 'boots' }]);
    expect(random).not.toHaveBeenCalled();
  });

  it('sends reset as an action', () => {
    const { parts, actions } = actionsAt(tableAt(twoPlayers()));

    actions.reset();

    expect(parts.session.commit).toHaveBeenCalledWith({ type: 'reset' }, 1);
  });

  it('disarms the exam button while the throw is written', () => {
    const { parts, actions } = actionsAt(tableAt(examDue()));

    actions.examPressed();

    expect(parts.exam.disarm).toHaveBeenCalled();
    expect(parts.session.commitOrRestore).toHaveBeenCalledTimes(1);
  });
});

describe('RoomFeed', () => {
  it('leaves the result panel up on a lost connection, but takes it down on a bad room', () => {
    const lost = idleFeed();
    const bad = idleFeed();
    const table = tableAt(twoPlayers());

    new RoomFeed(table, lost).onError();
    new RoomFeed(tableAt(twoPlayers()), bad).onRoom({ ...table.room, state: null }, true);

    expect(lost.deck.setResultActive).not.toHaveBeenCalled();
    expect(bad.deck.setResultActive).toHaveBeenCalledWith(false);
  });

  it('repaints names once their glyphs load, unless the scene has moved on', async () => {
    const current = idleFeed();
    const stale = { ...idleFeed(), current: () => false };
    const table = tableAt(twoPlayers());

    new RoomFeed({ ...table }, current).onRoom(table.room, true);
    new RoomFeed({ ...table }, stale).onRoom(table.room, true);
    await settle();

    expect(current.screen.renderTurn).toHaveBeenCalled();
    expect(stale.screen.renderTurn).not.toHaveBeenCalled();
  });

  it('rearms the board buttons once a beat finishes', () => {
    const parts = idleFeed();
    const table = tableAt(twoPlayers());
    new RoomFeed(table, parts).onRoom(table.room, true);
    const [, done] = parts.playback.playTurn.mock.calls[0];

    done();

    expect(table.animating).toBe(false);
    expect(parts.deck.refreshBoardButtons).toHaveBeenCalled();
  });
});

describe('TableScreen', () => {
  it('celebrates the result only as the panel opens', () => {
    const parts = idleScreen();
    const screen = new TableScreen(tableAt({ ...twoPlayers(), finished: true }), parts);

    screen.showResult();
    parts.result.panel.setVisible(true);
    screen.showResult();

    expect(parts.result.celebrate).toHaveBeenCalledTimes(1);
  });

  it('opens a finished board’s result quietly on the first paint', () => {
    const parts = idleScreen();
    const state = { ...twoPlayers(), finished: true };

    new TableScreen(tableAt(state), parts).renderAll(state);

    expect(parts.deck.setResultActive).toHaveBeenCalledWith(true);
    expect(parts.result.celebrate).not.toHaveBeenCalled();
  });

  it('repaints the stage when a turn finishes', () => {
    const parts = idleScreen();
    const state = { ...twoPlayers(), stage: 3 };

    new TableScreen(tableAt(state), parts).finishTurn();

    expect(parts.board.paint).toHaveBeenCalledWith(3);
  });
});

describe('EventReveal', () => {
  it('colours the owner by seat, not by player number', () => {
    const event = {
      showOwner: vi.fn(),
      showLanding: vi.fn(),
      showStats: vi.fn(),
      showButton: vi.fn(),
    };

    new EventReveal(tableAt(twoPlayers()), event).owner(twoPlayers(), 1);

    expect(event.showOwner).toHaveBeenCalledWith('さくら のイベント', PLAYER_TEXT_CSS[2]);
  });

  it('passes the partner line from the log to the landing', () => {
    const event = {
      showOwner: vi.fn(),
      showLanding: vi.fn(),
      showStats: vi.fn(),
      showButton: vi.fn(),
    };
    const log: TurnLog = {
      player: 0,
      roll: 2,
      from: 0,
      to: 2,
      event: { label: '初めての恋人', effects: { beauty: 40 } },
      advancedFrom: null,
      step: 0,
      partnerName: 'みずき',
    };
    const state = { ...twoPlayers(), last: log };

    new EventReveal(tableAt(state), event).content(log, state);

    expect(event.showLanding).toHaveBeenCalledWith(
      expect.objectContaining({ label: '初めての恋人', line: 'みずき と つきあうことに' }),
    );
  });
});

describe('board controls follow the server rules', () => {
  const EVENT_ROLL = STAGES[0].board.findIndex((square, at) => at > 0 && square.tier !== null);

  function revealingFor(clientId: string): LifeTable {
    const started = playing([0, 'cid-a'], [2, 'cid-c']);
    const revealed = applySpin(started, { type: 'spin', roll: EVENT_ROLL, draw: 0.5, nameDraw: 0 });
    return { ...createTable(), room: revealed, state: revealed.state, clientId, rendered: true };
  }

  function buttonsFor(table: LifeTable) {
    const uncovered = { panel: { visible: false } };
    const parts = {
      event: uncovered,
      result: uncovered,
      status: uncovered,
      job: uncovered,
      exam: uncovered,
      hand: uncovered,
      pause: uncovered,
      spin: { setMode: vi.fn() },
      cards: { show: vi.fn() },
      rest: { show: vi.fn() },
      tumble: { active: false, cancel: () => false },
    };
    return { parts, buttons: new TableButtons(table, parts) };
  }

  it("keeps the next player's ルーレット off while the roller's event is still revealing", () => {
    const { parts, buttons } = buttonsFor(revealingFor('cid-c'));

    buttons.refreshSpin();

    expect(parts.spin.setMode).toHaveBeenLastCalledWith('disabled');
  });

  it('sends no move for the next player during that reveal', () => {
    const { parts, actions } = actionsAt(revealingFor('cid-c'));

    actions.spinPressed();
    actions.spinPressed();
    actions.restPressed();
    actions.buyCard();

    expect(parts.session.commitOrRestore).not.toHaveBeenCalled();
  });
  it('offers the roller とじる only while the room still waits on that reveal', () => {
    const live = revealingFor('cid-a');
    const log = live.state?.last;
    if (log == null) throw new Error('no turn');
    const done = applyAdvance(live.room);
    const panel = () => ({
      showOwner: vi.fn(),
      showLanding: vi.fn(),
      showStats: vi.fn(),
      showButton: vi.fn(),
    });
    const waiting = panel();
    const passed = panel();

    new EventReveal(live, waiting).phase(log);
    new EventReveal({ ...live, room: done }, passed).phase(log);

    expect(waiting.showButton.mock.calls[0][0]).not.toBeNull();
    expect(passed.showButton.mock.calls[0][0]).toBeNull();
  });
});
