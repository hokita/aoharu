import type { LifeState } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { LifeAudio } from '../ui/life/lifeAudio';
import { OverlayPanel } from '../ui/life/overlay';
import { ExamPanel } from '../ui/life/panels/exam';
import { HandPanel } from '../ui/life/panels/hand';
import { JobPanel } from '../ui/life/panels/job';
import { ResultPanel } from '../ui/life/panels/result';
import { createCelebration } from '../ui/life/particles';
import { gatedHittable } from '../ui/life/resetGate';
import { fakeSpin, fakeTumble, wireTable } from './support/fakeTable';
import {
  fakeOverlayParts,
  fakeRowText,
  fakeSideButton,
  fakeSkipDim,
  fakeText,
  player,
  room,
  stateOf,
} from './support/lifeBuilders';
import { eventFake } from './support/lifeStatusFixtures';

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

function fakePanelScene() {
  const confetti = { start: vi.fn(), stop: vi.fn(), explode: vi.fn() };
  const button = () => ({
    interactive: false,
    visible: true,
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
  const boardResetLabel = button();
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
      {
        rows: [],
        medals: [],
        badges: [],
        badgeLayers: [],
        best: fakeText(),
        heading: fakeRowText(),
        caption: fakeRowText(),
        skip: resultParts.dim,
        crowns: [],
      },
      { tweens, time },
      createCelebration(time, confetti),
      { cue: vi.fn(), reducedMotion: () => false },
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
    boardResetLabel,
    pause: {
      panel: new OverlayPanel(
        { tweens },
        { ui: pauseUi, dim: pauseDim, inner: overlayPiece() },
        [pauseMenuButton, closePauseButton],
        { dimCatchesTaps: true },
      ),
      resetButton: gatedHittable(boardResetButton, boardResetLabel, () => true),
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
    resyncing: false,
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
    expect(scene.boardResetButton.visible).toBe(true);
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
      expect([scene.boardResetButton.visible, scene.boardResetLabel.visible]).toEqual([
        false,
        false,
      ]);
    },
  );
});
