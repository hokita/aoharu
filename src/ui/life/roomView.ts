import { mayAct, nameAt, SEAT_COUNT } from '@aoharu/life-core';
import { repaintText } from '../fontReady';
import { BUTTON_LABEL_CSS, DAY_INK_CSS, DIM_INK_CSS } from '../lifeChrome';
import { PLAYER_TEXT_CSS } from '../playerColors';
import { seatAllowed } from './lobbyActions';
import { lobbyStatus, seatTappable } from './lobbySeat';
import { resetShown } from './resetGate';
import type { RoomSnapshot } from './roomController';

interface RoomImage {
  setTexture(key: string): unknown;
  setInteractive(config: { useHandCursor: boolean }): unknown;
  disableInteractive(): unknown;
  setVisible(visible: boolean): unknown;
}

interface RoomText {
  readonly text: string;
  setText(value: string): unknown;
  setColor(color: string): unknown;
  setVisible(visible: boolean): unknown;
}

export interface RoomParts {
  seatButtons: RoomImage[];
  seatNames: RoomText[];
  seatStates: RoomText[];
  startButton: RoomImage;
  startLabel: RoomText;
  resetButton: { image: RoomImage; label: RoomText };
  statusText: RoomText;
}

export interface RoomTextures {
  seat(mine: boolean): string;
  start(live: boolean): string;
}

export class RoomView {
  constructor(
    private readonly parts: RoomParts,
    private readonly textures: RoomTextures,
  ) {}

  render(snapshot: RoomSnapshot, now: number): void {
    const { room, hosted, clientId, offline } = snapshot;
    const stale = room.phase !== 'lobby';
    const { seatButtons, seatNames, seatStates } = this.parts;

    for (let seat = 0; seat < SEAT_COUNT; seat++) {
      const holder = room.seats[seat];
      const mine = holder === clientId;

      let state = '空';
      if (mine) state = 'あなた';
      else if (holder !== null) state = '使用中';

      repaintText(seatNames[seat], nameAt(room, seat) ?? '');
      seatNames[seat].setColor(mine ? PLAYER_TEXT_CSS[seat] : DAY_INK_CSS);
      seatStates[seat].setText(state);
      seatStates[seat].setColor(mine ? PLAYER_TEXT_CSS[seat] : DIM_INK_CSS);
      seatButtons[seat].setTexture(this.textures.seat(mine));

      const identified = clientId !== '';
      const permitted = seatAllowed(hosted, clientId, seat, now);
      if (seatTappable({ identified, offline, stale, permitted })) {
        seatButtons[seat].setInteractive({ useHandCursor: true });
      } else {
        seatButtons[seat].disableInteractive();
      }
    }

    this.renderControls(snapshot, stale, now);
  }

  private renderControls(
    { hosted, clientId, offline, missing, resyncing }: RoomSnapshot,
    stale: boolean,
    now: number,
  ): void {
    const { startButton, startLabel, statusText, resetButton } = this.parts;
    const live = !offline && mayAct(hosted, clientId, { type: 'start' }, now);
    startButton.setTexture(this.textures.start(live));
    startLabel.setColor(live ? BUTTON_LABEL_CSS.primary : BUTTON_LABEL_CSS.disabled);
    if (live) startButton.setInteractive({ useHandCursor: true });
    else startButton.disableInteractive();

    statusText.setText(
      lobbyStatus({ identified: clientId !== '', offline, stale, missing, resyncing }),
    );

    const shown = !offline && resetShown(hosted, clientId, now);
    resetButton.image.setVisible(shown);
    resetButton.label.setVisible(shown);
    if (shown) resetButton.image.setInteractive({ useHandCursor: true });
    else resetButton.image.disableInteractive();
  }
}
