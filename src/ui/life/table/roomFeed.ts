import type { LifeState } from '@aoharu/life-core';
import { isRenderable, type Room } from '@aoharu/life-core';
import { ensureGlyphs } from '../../fontReady';
import type { Header } from '../hud/header';
import { RESYNC_TEXT } from '../lobbySeat';
import type { EventReveal } from './eventReveal';
import type { LifeTable } from './lifeTable';
import type { PanelDeck } from './panelDeck';
import type { TableButtons } from './tableButtons';
import type { TableScreen } from './tableScreen';

interface Shown {
  readonly panel: { readonly visible: boolean };
}

export interface FeedParts {
  readonly screen: Pick<TableScreen, 'renderAll' | 'renderTurn' | 'showResult'>;
  readonly deck: Pick<
    PanelDeck,
    | 'setEventActive'
    | 'setResultActive'
    | 'setJobActive'
    | 'setExamActive'
    | 'setHandActive'
    | 'refreshJobChoice'
    | 'refreshExam'
    | 'refreshBoardButtons'
    | 'renderStatus'
  >;
  readonly buttons: Pick<TableButtons, 'refreshSpin' | 'cancelTumble' | 'setSpinMode'>;
  readonly reveal: Pick<EventReveal, 'owner'>;
  readonly header: Pick<Header, 'notice'>;
  readonly audio: { sync(stage: number): void; hush(): void };
  readonly playback: { playTurn(state: LifeState, done: () => void): void };
  readonly event: Shown;
  readonly status: Shown;
  readonly result: Shown;
  readonly toLobby: () => void;
  readonly current: () => boolean;
}

export class RoomFeed {
  constructor(
    private readonly table: LifeTable,
    private readonly parts: FeedParts,
  ) {}

  onRoom(room: Room | null, moved: boolean): void {
    const table = this.table;
    if (table.leaving) return;

    if (room === null || room.phase === 'lobby') {
      table.leaving = true;
      this.parts.toLobby();
      return;
    }

    table.room = room;
    const resynced = table.resyncing;
    table.resyncing = false;

    const unstalled = moved && table.stalled;
    if (unstalled) table.stalled = false;
    if ((unstalled || resynced) && table.state !== null) this.parts.screen.renderTurn();
    if (resynced) this.parts.buttons.refreshSpin();

    const state = room.state;
    if (state === null || !isRenderable(room)) {
      this.halt('エラー');
      return;
    }
    const recovered = table.halted;
    table.halted = false;

    if (recovered) this.parts.audio.sync(state.stage);

    void ensureGlyphs(state.players.map((p) => p.name).join('')).then(() => this.repaintGlyphs());

    if (!table.rendered) {
      table.rendered = true;
      this.parts.screen.renderAll(state);
      return;
    }

    table.pending.push(state);
    this.drain();
  }

  onResync(): void {
    this.table.resyncing = true;
    this.parts.header.notice(RESYNC_TEXT);
    this.parts.buttons.cancelTumble();
    this.parts.buttons.setSpinMode('disabled');
  }

  onError(): void {
    this.halt('せつぞくできません');
  }

  private repaintGlyphs(): void {
    const { table, parts } = this;
    if (!parts.current() || table.leaving || table.halted) return;
    parts.screen.renderTurn();
    if (parts.status.panel.visible) parts.deck.renderStatus();
    if (parts.result.panel.visible) parts.screen.showResult();
    const log = table.state?.last;
    if (parts.event.panel.visible && table.state !== null && log != null) {
      parts.reveal.owner(table.state, log.player);
    }
  }

  private halt(notice: 'エラー' | 'せつぞくできません'): void {
    const { deck, buttons } = this.parts;
    this.table.halted = true;
    this.table.pending = [];
    deck.setEventActive(false);
    if (notice === 'エラー') deck.setResultActive(false);
    deck.setJobActive(false);
    deck.setExamActive(false);
    deck.setHandActive(false);
    this.parts.header.notice(notice);
    buttons.cancelTumble();
    buttons.setSpinMode('disabled');
    this.parts.audio.hush();
  }

  private drain(): void {
    const table = this.table;
    if (table.animating || table.halted) return;

    const next = table.pending.shift();
    if (next === undefined) return;

    table.animating = true;
    this.parts.playback.playTurn(next, () => {
      table.animating = false;
      this.drain();
      this.parts.buttons.refreshSpin();
      this.parts.deck.refreshJobChoice();
      this.parts.deck.refreshExam();
      this.parts.deck.refreshBoardButtons();
    });
  }
}
