import type { TurnLog } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import type { ToneSpec } from '../audio/sfx';
import { LifeAudio } from '../ui/life/lifeAudio';
import { resulted } from './support/fakePlayback';
import { player, stateOf } from './support/lifeBuilders';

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
const { playSfx } = await import('../audio/player');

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
