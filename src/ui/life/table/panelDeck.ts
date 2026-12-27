import { examBarText } from '../../../core/life/exam';
import { mustChooseJob, mustExamNow } from '../../../core/life/room';
import { boardButtons } from '../../lifeEvent';
import type { Hittable } from '../overlay';
import { jobChoices } from '../panels/job';
import { type StatusRowView, statusRows } from '../panels/status';
import { myIndex, seatedPlayer, type TableView } from './lifeTable';
import type { TableButtons } from './tableButtons';

interface Shown {
  readonly visible: boolean;
}

interface Modal {
  readonly panel: Shown;
  setActive(active: boolean): void;
}

interface Switchable {
  readonly panel: Shown & { setActive(active: boolean): void };
}

export interface DeckParts {
  readonly event: Modal;
  readonly result: Modal;
  readonly status: Switchable & { render(rows: StatusRowView[]): void };
  readonly job: Modal & { render(choices: boolean[]): void };
  readonly exam: Modal & { render(barText: string): void };
  readonly hand: Modal;
  readonly pause: Switchable & { readonly resetButton: Hittable };
  readonly statusButton: Hittable;
  readonly buttons: Pick<TableButtons, 'refreshSpin' | 'refreshCards' | 'refreshRest'>;
  readonly audio: { silence(): void };
}

export class PanelDeck {
  constructor(
    private readonly table: TableView,
    private readonly parts: DeckParts,
  ) {}

  setEventActive(active: boolean): void {
    this.parts.event.setActive(active);
    this.closeCoveredStatus(active);
    this.closeCoveredHand(active);
    this.closeCoveredPause(active);
    this.refreshBoardButtons();
  }

  setResultActive(active: boolean): void {
    const { result } = this.parts;
    if (active && !result.panel.visible) this.parts.audio.silence();
    result.setActive(active);
    this.closeCoveredStatus(active);
    this.closeCoveredHand(active);
    this.closeCoveredPause(active);
    this.refreshBoardButtons();
  }

  setStatusActive(active: boolean): void {
    if (active) this.renderStatus();
    this.parts.status.panel.setActive(active);
    this.closeCoveredPause(active);
    this.parts.buttons.refreshSpin();
    this.refreshBoardButtons();
    if (!active) this.refreshJobChoice();
    if (!active) this.refreshExam();
  }

  setHandActive(active: boolean): void {
    this.parts.hand.setActive(active);
    this.closeCoveredStatus(active);
    this.closeCoveredPause(active);
    this.parts.buttons.refreshSpin();
    this.refreshBoardButtons();
    if (!active) {
      this.refreshJobChoice();
      this.refreshExam();
    }
  }

  setPauseActive(active: boolean): void {
    this.parts.pause.panel.setActive(active);
    this.parts.buttons.refreshSpin();
    this.refreshBoardButtons();
  }

  setJobActive(active: boolean): void {
    if (active) this.renderJobChoice();
    this.parts.job.setActive(active);
    this.closeCoveredStatus(active);
    this.closeCoveredPause(active);
    this.parts.buttons.refreshSpin();
    this.refreshBoardButtons();
  }

  setExamActive(active: boolean): void {
    if (active) this.renderExam();
    this.parts.exam.setActive(active);
    this.closeCoveredStatus(active);
    this.closeCoveredPause(active);
    this.parts.buttons.refreshSpin();
    this.refreshBoardButtons();
  }

  refreshJobChoice(): void {
    const { event, result, exam, hand, job } = this.parts;
    const open =
      this.settled() &&
      !event.panel.visible &&
      !result.panel.visible &&
      !exam.panel.visible &&
      !hand.panel.visible &&
      mustChooseJob(this.table.room, this.table.clientId);
    if (open !== job.panel.visible) this.setJobActive(open);
    else if (open) this.renderJobChoice();
  }

  refreshExam(): void {
    const { event, result, job, hand, exam } = this.parts;
    const open =
      this.settled() &&
      !event.panel.visible &&
      !result.panel.visible &&
      !job.panel.visible &&
      !hand.panel.visible &&
      mustExamNow(this.table.room, this.table.clientId);
    if (open !== exam.panel.visible) this.setExamActive(open);
    else if (open) this.renderExam();
  }

  refreshBoardButtons(): void {
    const { event, result, status, job, exam, hand, pause, statusButton, buttons } = this.parts;
    const live = boardButtons({
      event: event.panel.visible,
      result: result.panel.visible,
      status: status.panel.visible,
      job: job.panel.visible,
      exam: exam.panel.visible,
      hand: hand.panel.visible,
    });

    if (live.reset && pause.panel.visible) {
      pause.resetButton.setInteractive({ useHandCursor: true });
    } else {
      pause.resetButton.disableInteractive();
    }

    buttons.refreshCards();
    buttons.refreshRest();

    if (live.status && !this.table.animating && !pause.panel.visible) {
      statusButton.setInteractive({ useHandCursor: true });
    } else {
      statusButton.disableInteractive();
    }
  }

  renderStatus(): void {
    const state = this.table.state;
    if (state === null) return;
    this.parts.status.render(statusRows(state, this.table.room, myIndex(this.table)));
  }

  private settled(): boolean {
    return !this.table.halted && !this.table.animating && this.table.pending.length === 0;
  }

  private renderJobChoice(): void {
    const player = seatedPlayer(this.table);
    if (player !== null) this.parts.job.render(jobChoices(player));
  }

  private renderExam(): void {
    const player = seatedPlayer(this.table);
    if (player !== null) this.parts.exam.render(examBarText(player.stats.smart));
  }

  private closeCoveredStatus(active: boolean): void {
    if (active && this.parts.status.panel.visible) this.setStatusActive(false);
  }

  private closeCoveredHand(active: boolean): void {
    if (active && this.parts.hand.panel.visible) this.setHandActive(false);
  }

  private closeCoveredPause(active: boolean): void {
    if (active && this.parts.pause.panel.visible) this.setPauseActive(false);
  }
}
