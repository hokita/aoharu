import {
  canAdvance,
  canRestNow,
  canUseCards,
  isMyTurn,
  type LifeState,
  mustChooseJob,
  mustExamNow,
  type RoomAction,
} from '@aoharu/life-core';
import type { RoomSession } from '../../../net/roomSession';
import type { CardMove } from '../panels/hand';
import type { EventReveal } from './eventReveal';
import type { Seating } from './lifeTable';
import type { PanelDeck } from './panelDeck';
import type { TableButtons } from './tableButtons';

interface ActionTable extends Seating {
  readonly state: LifeState | null;
  readonly halted: boolean;
  readonly leaving: boolean;
}

interface Disarmable {
  disarm(): void;
}

export interface ActionParts {
  readonly session: Pick<RoomSession, 'commit' | 'commitOrRestore'>;
  readonly buttons: Pick<
    TableButtons,
    'refreshSpin' | 'setSpinMode' | 'refreshCards' | 'refreshRest'
  >;
  readonly deck: Pick<PanelDeck, 'setHandActive' | 'refreshJobChoice' | 'refreshExam'>;
  readonly tumble: { readonly active: boolean; start(): void; ready(): boolean };
  readonly cards: Disarmable;
  readonly rest: Disarmable;
  readonly job: Disarmable;
  readonly exam: Disarmable;
  readonly event: { readonly panel: { readonly visible: boolean }; disarmNext(): void };
  readonly reveal: Pick<EventReveal, 'phase'>;
}

export class TurnActions {
  constructor(
    private readonly table: ActionTable,
    private readonly parts: ActionParts,
  ) {}

  spinPressed(): void {
    if (!this.parts.tumble.active) {
      this.startTumble();
      return;
    }
    if (!this.parts.tumble.ready()) return;
    this.takeTurn();
  }

  restPressed(): void {
    const { room, clientId } = this.table;
    if (this.table.halted || !canRestNow(room, clientId)) return;
    const { rest, cards, buttons } = this.parts;
    rest.disarm();
    cards.disarm();
    buttons.setSpinMode('disabled');
    this.commitOrRestore({ type: 'rest' }, () => {
      buttons.refreshSpin();
      buttons.refreshRest();
      buttons.refreshCards();
    });
  }

  cardsPressed(): void {
    if (this.table.halted || !canUseCards(this.table.room, this.table.clientId)) return;
    this.parts.deck.setHandActive(true);
  }

  playCard(move: CardMove): void {
    this.commitCard({ type: 'play', ...move });
  }

  buyCard(): void {
    this.commitCard({ type: 'buy' });
  }

  jobPressed(job: string): void {
    const { room, clientId } = this.table;
    if (this.table.halted || !mustChooseJob(room, clientId)) return;
    this.parts.job.disarm();
    this.commitOrRestore({ type: 'choose', job }, () => this.parts.deck.refreshJobChoice());
  }

  examPressed(): void {
    const { room, clientId } = this.table;
    if (this.table.halted || !mustExamNow(room, clientId)) return;
    this.parts.exam.disarm();
    this.commitOrRestore({ type: 'exam' }, () => this.parts.deck.refreshExam());
  }

  advanceEvent(): void {
    const { room, clientId } = this.table;
    if (this.table.halted || !canAdvance(room, clientId)) return;
    const log = this.table.state?.last;
    if (log != null) this.parts.reveal.phase(log, 'waiting');
    else this.parts.event.disarmNext();

    this.commitOrRestore({ type: 'advance' }, () => this.rearmNext());
  }

  reset(): void {
    this.parts.session.commit({ type: 'reset' }, this.table.room.version);
  }

  private startTumble(): void {
    if (!isMyTurn(this.table.room, this.table.clientId)) return;
    this.parts.tumble.start();
    this.parts.buttons.setSpinMode('throw');
    this.parts.buttons.refreshRest();
  }

  private takeTurn(): void {
    const { room, clientId } = this.table;
    if (!isMyTurn(room, clientId)) return;
    const { buttons, cards, rest } = this.parts;
    buttons.setSpinMode('disabled');
    cards.disarm();
    rest.disarm();

    this.commitOrRestore({ type: 'spin' }, () => {
      buttons.refreshSpin();
      buttons.refreshCards();
      buttons.refreshRest();
    });
  }

  private commitCard(action: RoomAction): void {
    if (this.table.halted || !canUseCards(this.table.room, this.table.clientId)) return;
    this.parts.deck.setHandActive(false);
    this.parts.cards.disarm();
    this.commitOrRestore(action, () => this.parts.buttons.refreshCards());
  }

  private rearmNext(): void {
    if (!this.parts.event.panel.visible) return;
    const log = this.table.state?.last;
    if (log != null) this.parts.reveal.phase(log, 'retry');
  }

  private commitOrRestore(action: RoomAction, restore: () => void): void {
    this.parts.session.commitOrRestore(action, this.table.room.version, () => {
      if (!this.table.halted && !this.table.leaving) restore();
    });
  }
}
