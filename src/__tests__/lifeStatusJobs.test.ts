import type { LifeState } from '@aoharu/life-core';
import { examBarText, JOB_STAGE, JOBS, START_STATS, UNIVERSITY_STAGE } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { OverlayPanel } from '../ui/life/overlay';
import { ExamPanel } from '../ui/life/panels/exam';
import { JobPanel } from '../ui/life/panels/job';
import { PanelDeck } from '../ui/life/table/panelDeck';
import { settle } from './support/fakeRoomBackend';
import { fakeSheet, idleDeckParts } from './support/fakeTable';
import { fakeOverlayParts, fakeText, player, room, stateOf } from './support/lifeBuilders';
import { fakeErrorScene } from './support/lifeStatusFixtures';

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
    resyncing: false,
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
    resyncing: false,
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
