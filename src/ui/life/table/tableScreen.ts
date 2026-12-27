import { type LifeState, revealStep } from '../../../core/life/state';
import { tableStalled } from '../../lifeStall';
import type { Header } from '../hud/header';
import { stageTitle, statCardView, turnBanner } from '../hud/hudView';
import type { StatCard } from '../hud/statCard';
import type { ResultPanel } from '../panels/result';
import { resultLines, totalOf } from '../panels/resultView';
import type { EventReveal } from './eventReveal';
import { type LifeTable, myIndex, seatOf } from './lifeTable';
import type { PanelDeck } from './panelDeck';
import type { TableButtons } from './tableButtons';

export interface ScreenParts {
  readonly board: {
    paint(stage: number): void;
    placeTokens(state: LifeState, me: number | null): void;
    showYouRing(square: number | null, me: number | null): void;
  };
  readonly header: Pick<Header, 'showStage' | 'showTurn'>;
  readonly statCard: Pick<StatCard, 'render'>;
  readonly event: { readonly panel: { readonly visible: boolean } };
  readonly status: { readonly panel: { readonly visible: boolean } };
  readonly result: Pick<ResultPanel, 'render' | 'celebrate'> & {
    readonly panel: { readonly visible: boolean };
  };
  readonly deck: Pick<
    PanelDeck,
    'setEventActive' | 'setResultActive' | 'refreshJobChoice' | 'refreshExam' | 'renderStatus'
  >;
  readonly buttons: Pick<TableButtons, 'refreshSpin' | 'cancelTumble'>;
  readonly reveal: Pick<EventReveal, 'content'>;
  readonly audio: { sync(stage: number): void };
  readonly session: { quietFor(): number };
  readonly saveBest: (total: number) => number;
}

export class TableScreen {
  constructor(
    private readonly table: LifeTable,
    private readonly parts: ScreenParts,
  ) {}

  renderAll(state: LifeState): void {
    const { deck, buttons } = this.parts;
    this.table.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    buttons.cancelTumble();
    this.renderStats();
    this.renderTurn();

    const log = state.last;
    if (log !== null && log.event !== null && revealStep(log) < 2) {
      this.parts.reveal.content(log, state);
      deck.setEventActive(true);
    } else {
      deck.setEventActive(false);
    }

    if (state.finished) {
      this.showResult(false);
    } else {
      deck.setResultActive(false);
      buttons.refreshSpin();
    }
    deck.refreshJobChoice();
    deck.refreshExam();
  }

  finishTurn(): void {
    if (this.table.halted) return;

    this.renderStats();
    this.renderTurn();

    const state = this.table.state;
    if (state?.finished) {
      this.showResult();
      return;
    }
    if (state !== null) this.renderStage(state);
    this.parts.buttons.refreshSpin();
    this.parts.deck.refreshJobChoice();
    this.parts.deck.refreshExam();
  }

  renderStage(state: LifeState): void {
    this.parts.board.paint(state.stage);
    this.parts.audio.sync(state.stage);
    this.parts.header.showStage(stageTitle(state, myIndex(this.table)));
  }

  renderTurn(): void {
    const state = this.table.state;
    if (state === null) return;
    const banner = turnBanner({
      state,
      me: myIndex(this.table),
      stalled: this.table.stalled,
      waitingOn: this.waitingOn(state),
    });
    this.parts.header.showTurn(banner, seatOf(this.table, banner.portrait));
  }

  refreshStall(): void {
    const table = this.table;
    const state = table.state;
    const next =
      state !== null &&
      tableStalled({
        quietFor: this.parts.session.quietFor(),
        animating: table.animating,
        queued: table.pending.length,
        halted: table.halted,
        waitingOnOther: myIndex(table) !== this.waitingOn(state),
      });

    if (next === table.stalled) return;
    table.stalled = next;
    if (table.halted) return;
    this.renderTurn();
  }

  showResult(celebrate = true): void {
    const state = this.table.state;
    if (state === null) return;

    const { result } = this.parts;
    const mine = myIndex(this.table);
    const lines = resultLines(state, mine, (player) => seatOf(this.table, player));
    const opening = !result.panel.visible;
    result.render(lines, mine === null ? '' : `ベスト ${this.parts.saveBest(totalOf(lines))}`);
    this.parts.deck.setResultActive(true);
    if (celebrate && opening) result.celebrate(lines);
  }

  syncTokens(state: LifeState): void {
    this.parts.board.placeTokens(state, myIndex(this.table));
  }

  showYouRing(square: number | null): void {
    this.parts.board.showYouRing(square, myIndex(this.table));
  }

  private renderStats(): void {
    const state = this.table.state;
    if (state === null) return;
    this.parts.statCard.render(statCardView(state, myIndex(this.table)));
    if (this.parts.status.panel.visible) this.parts.deck.renderStatus();
  }

  private waitingOn(state: LifeState): number {
    if (this.parts.event.panel.visible && state.last !== null) return state.last.player;
    return state.turn;
  }
}
