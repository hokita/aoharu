import type { LifeState, RevealStep, TurnLog } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { played, splashSpy } from './support/fakePlayback';
import { player } from './support/lifeBuilders';
import {
  ADVANCE_EVENT,
  fakeAdvanceScene,
  fakeRevealScene,
  stateAt,
  turnAt,
} from './support/lifeStatusFixtures';
import { parsedLog } from './support/roomFixtures';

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

function legacyTurn() {
  const { step: _step, ...stored } = turnAt(0);
  const legacyLog = parsedLog(stored, 2);
  return { legacyLog, legacyState: { ...stateAt(0), last: legacyLog } };
}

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
    turnCount: 0,
  };
}

describe('playTurn, on the turn already drawn', () => {
  it('re-opens a popup that was closed underneath it', () => {
    const scene = fakeAdvanceScene('cid-a');
    const done = vi.fn();

    played(scene).playTurn(stateAt(0), done);

    expect(scene.eventUi.visible).toBe(true);
    expect(scene.nextButton.visible).toBe(true);
    expect(scene.nextButton.interactive).toBe(true);
    expect(done).toHaveBeenCalled();
  });

  it('leaves ルーレット disabled for the next player once the popup is back up', () => {
    const scene = fakeAdvanceScene('cid-c');

    played(scene).playTurn(stateAt(0), vi.fn());
    scene.buttons.refreshSpin();

    expect(scene.spin.mode).toBe('disabled');
  });

  it('re-opens without a button for a player who did not throw', () => {
    const scene = fakeAdvanceScene('cid-c');

    played(scene).playTurn(stateAt(0), vi.fn());

    expect(scene.eventUi.visible).toBe(true);
    expect(scene.nextButton.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('shows the moved stats when the open popup comes back, and leaves the empty cells hidden', () => {
    const scene = fakeAdvanceScene('cid-a');

    played(scene).playTurn(stateAt(0), vi.fn());

    expect(scene.statCells.map((cell) => cell.value.visible)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(scene.statCells[0].delta.text).toBe('+300');
    expect(scene.statCells[0].delta.visible).toBe(true);
  });

  it('closes the popup at step 2', () => {
    const scene = fakeAdvanceScene('cid-a');
    played(scene).playTurn(stateAt(0), vi.fn());

    played(scene).playTurn(stateAt(2), vi.fn());

    expect(scene.eventUi.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
    expect(scene.finishTurn).toHaveBeenCalled();
  });
});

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
