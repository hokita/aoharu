import { vi } from 'vitest';

import type { TableView } from '../../ui/life/table/lifeTable';
import { type DeckParts, PanelDeck } from '../../ui/life/table/panelDeck';
import type { FeedParts } from '../../ui/life/table/roomFeed';
import { type ButtonParts, TableButtons } from '../../ui/life/table/tableButtons';
import type { ScreenParts } from '../../ui/life/table/tableScreen';
import type { SpinMode } from '../../ui/lifeDice';

export function fakeSheet() {
  return {
    visible: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
    setActive(active: boolean) {
      this.visible = active;
    },
  };
}

export type Sheet = ReturnType<typeof fakeSheet>;

export function modal(sheet: Sheet) {
  return { panel: sheet, setActive: (active: boolean) => sheet.setActive(active) };
}

export function fakeSpin() {
  return {
    mode: null as SpinMode | null,
    setMode(mode: SpinMode) {
      this.mode = mode;
    },
  };
}

export function fakeTumble() {
  return {
    active: false,
    start() {
      this.active = true;
    },
    ready: () => true,
    cancel() {
      const was = this.active;
      this.active = false;
      return was;
    },
    throw: vi.fn(),
  };
}

export function wireTable<T extends TableView & ButtonParts & Omit<DeckParts, 'buttons'>>(fake: T) {
  const buttons = new TableButtons(fake, fake);
  const deck = new PanelDeck(fake, { ...fake, buttons });
  return Object.assign(fake, { buttons, deck });
}

export function idleFeed() {
  const shut = { panel: { visible: false } };
  return {
    screen: { renderAll: vi.fn(), renderTurn: vi.fn(), showResult: vi.fn() },
    deck: {
      setEventActive: vi.fn(),
      setResultActive: vi.fn(),
      setJobActive: vi.fn(),
      setExamActive: vi.fn(),
      setHandActive: vi.fn(),
      refreshJobChoice: vi.fn(),
      refreshExam: vi.fn(),
      refreshBoardButtons: vi.fn(),
      renderStatus: vi.fn(),
    },
    buttons: { refreshSpin: vi.fn(), cancelTumble: vi.fn(), setSpinMode: vi.fn() },
    reveal: { owner: vi.fn() },
    header: { notice: vi.fn() },
    audio: { sync: vi.fn(), hush: vi.fn() },
    playback: { playTurn: vi.fn() },
    event: shut,
    status: shut,
    result: shut,
    toLobby: vi.fn(),
    current: () => true,
  } satisfies FeedParts;
}

function fakeHit() {
  return { setInteractive: vi.fn(), disableInteractive: vi.fn() };
}

export function idleDeckParts() {
  return {
    event: modal(fakeSheet()),
    result: modal(fakeSheet()),
    status: { panel: fakeSheet(), render: vi.fn() },
    job: { ...modal(fakeSheet()), render: vi.fn() },
    exam: { ...modal(fakeSheet()), render: vi.fn() },
    hand: modal(fakeSheet()),
    pause: { panel: fakeSheet(), resetButton: fakeHit() },
    statusButton: fakeHit(),
    buttons: { refreshSpin: vi.fn(), refreshCards: vi.fn(), refreshRest: vi.fn() },
    audio: { silence: vi.fn() },
  } satisfies DeckParts;
}

export function idleScreen() {
  const shut = { panel: { visible: false } };
  return {
    board: { paint: vi.fn(), placeTokens: vi.fn(), showYouRing: vi.fn() },
    header: { showStage: vi.fn(), showTurn: vi.fn() },
    statCard: { render: vi.fn() },
    event: shut,
    status: shut,
    result: { panel: fakeSheet(), render: vi.fn(), celebrate: vi.fn() },
    deck: {
      setEventActive: vi.fn(),
      setResultActive: vi.fn(),
      refreshJobChoice: vi.fn(),
      refreshExam: vi.fn(),
      renderStatus: vi.fn(),
    },
    buttons: { refreshSpin: vi.fn(), cancelTumble: vi.fn() },
    reveal: { content: vi.fn() },
    audio: { sync: vi.fn() },
    session: { quietFor: () => 0 },
    saveBest: (total: number) => total,
  } satisfies ScreenParts;
}
