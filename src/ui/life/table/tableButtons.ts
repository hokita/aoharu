import { canRestNow, canUseCards, isMyTurn } from '../../../core/life/room';
import type { SpinMode } from '../../lifeDice';
import {
  cardsButtonView,
  restButtonView,
  type SideButtonView,
  spinState,
  type TableGate,
} from '../controls/controlsView';
import { myIndex, seatedPlayer, type TableView } from './lifeTable';

interface Covering {
  readonly panel: { readonly visible: boolean };
}

export interface ButtonParts {
  readonly event: Covering;
  readonly result: Covering;
  readonly status: Covering;
  readonly job: Covering;
  readonly exam: Covering;
  readonly hand: Covering;
  readonly pause: Covering;
  readonly spin: { setMode(mode: SpinMode): void };
  readonly cards: { show(view: SideButtonView): void };
  readonly rest: { show(view: SideButtonView): void };
  readonly tumble: { readonly active: boolean; cancel(): boolean };
}

export class TableButtons {
  constructor(
    private readonly table: TableView,
    private readonly parts: ButtonParts,
  ) {}

  gate(): TableGate {
    const { event, result, status, job, exam, hand, pause } = this.parts;
    return {
      halted: this.table.halted,
      animating: this.table.animating,
      queued: this.table.pending.length,
      covered: [event, result, status, job, exam, hand, pause].some((part) => part.panel.visible),
    };
  }

  refreshSpin(): void {
    const { mode, dropTumble } = spinState(this.gate(), {
      myTurn: isMyTurn(this.table.room, this.table.clientId),
      tumbling: this.parts.tumble.active,
    });
    if (dropTumble) this.cancelTumble();
    this.setSpinMode(mode);
  }

  setSpinMode(mode: SpinMode): void {
    this.parts.spin.setMode(mode);
  }

  cancelTumble(): void {
    if (!this.parts.tumble.cancel()) return;
    this.refreshRest();
  }

  refreshCards(): void {
    const table = this.table;
    this.parts.cards.show(
      cardsButtonView(this.gate(), {
        seated: myIndex(table) !== null,
        player: seatedPlayer(table),
        canUse: () => canUseCards(table.room, table.clientId),
      }),
    );
  }

  refreshRest(): void {
    const table = this.table;
    this.parts.rest.show(
      restButtonView(this.gate(), {
        player: seatedPlayer(table),
        tumbling: this.parts.tumble.active,
        canRest: () => canRestNow(table.room, table.clientId),
      }),
    );
  }
}
