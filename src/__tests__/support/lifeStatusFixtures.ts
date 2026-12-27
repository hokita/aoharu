import type { LifeState, RevealStep, TurnLog } from '@aoharu/life-core';
import { vi } from 'vitest';
import type { ToneSpec } from '../../audio/sfx';
import { createRoomSession } from '../../net/roomSession';
import { LifeAudio } from '../../ui/life/lifeAudio';
import { OverlayPanel } from '../../ui/life/overlay';
import { EventPanel } from '../../ui/life/panels/event';
import { EventReveal } from '../../ui/life/table/eventReveal';
import { myIndex } from '../../ui/life/table/lifeTable';
import { RoomFeed } from '../../ui/life/table/roomFeed';
import { TurnActions } from '../../ui/life/table/turnActions';
import type { OverlayTweens } from '../../ui/lifeChrome';
import type { SpinMode } from '../../ui/lifeDice';
import { fakeBackend, fakeClock } from './fakeRoomBackend';
import {
  fakeSheet,
  fakeSpin,
  fakeTumble,
  idleFeed,
  modal,
  type Sheet,
  wireTable,
} from './fakeTable';
import { fakeEventParts, fakeOverlayParts, fakeSideButton, player, room } from './lifeBuilders';

export function eventFake(tweens: OverlayTweens) {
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

export const seatOf = (index: number) => index * 2;

export const ADVANCE_EVENT = { label: 'たからくじが当たった', effects: { money: 300 } };

export function turnAt(step: RevealStep): TurnLog {
  return { player: 0, roll: 3, from: 0, to: 3, event: ADVANCE_EVENT, advancedFrom: null, step };
}

export function stateAt(step: RevealStep): LifeState {
  return {
    players: [player('ひろ'), player('さくら')],
    turn: 1,
    stage: 0,
    last: turnAt(step),
    finished: false,
    seq: 0,
    turnCount: 0,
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
    resyncing: false,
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
    renderEventContent: (log: TurnLog, state: LifeState) => reveal.content(log, state),
  });
}

export function fakeAdvanceScene(clientId: string) {
  return wirePlayback(advanceParts(clientId));
}

export function fakeRevealScene(clientId: string) {
  const fake = fakeAdvanceScene(clientId);
  const audio = new LifeAudio(fake);
  return Object.assign(fake, {
    cue: (tones: ToneSpec[]) => audio.cue(tones),
    syncTokens: vi.fn(),
    renderEventContent: vi.fn(),
  });
}

interface JobPart {
  panel: Sheet;
  setActive(active: boolean): void;
  render(choices: boolean[]): void;
  disarm(): void;
}

export function fakeErrorScene(clientId: string, over: { job?: JobPart } = {}) {
  const backend = fakeBackend();
  const clock = fakeClock();
  const parts = advanceParts(clientId);
  const job: JobPart = over.job ?? parts.job;
  const fake = wirePlayback(
    Object.assign(parts, {
      job,
      backend,
      clock,
      session: createRoomSession(backend, clock, { onRoom() {}, onError() {}, onResync() {} }),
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
