import { SEAT_COUNT, SEAT_LABELS } from '@aoharu/life-core';
import Phaser from 'phaser';
import { currentUid, lifePresence, roomBackendFor } from '../firebase';
import { identifiedBackend } from '../net/identifiedBackend';
import { createRoomSession, type RoomSession } from '../net/roomSession';
import { RoomController } from '../ui/life/roomController';
import {
  BACK_Y,
  COUNT_Y,
  HEADING_Y,
  RESET_Y,
  ROOM_SHEET_TOP,
  SEAT_HEIGHT,
  SEAT_TOP,
  START_Y,
  STATUS_Y,
} from '../ui/life/roomLayout';
import { roomCodeLabel, roomRouteOf } from '../ui/life/roomRoute';
import { RoomView } from '../ui/life/roomView';
import { drawBackdrop } from '../ui/lifeBackdrop';
import { ensureLifeTextures, ensureRoundedRect, PAWN_TEXTURES } from '../ui/lifeTextures';
import { PLAYER_TEXT_CSS } from '../ui/playerColors';
import { sceneClock } from '../ui/sceneClock';
import { addBackLink, addHeading, BUTTON_HEIGHT } from '../ui/sheet/controls';
import { bindTap } from '../ui/sheet/hit';
import { buttonLook } from '../ui/sheet/layout';
import { drawDivider } from '../ui/sheet/shapes';
import { buildSheet, type Sheet } from '../ui/sheet/sheet';
import { RADIUS, SURFACES } from '../ui/sheet/surface';
import { repaintWhenLoaded, sheetText } from '../ui/sheet/text';
import { TYPE, type TypeStep } from '../ui/typeScale';

const RESET_RECHECK_MS = 30_000;
const MINE_FILL = 0xfff6e2;
const PAWN_X = 18;
const SEAT_LABEL_X = 44;
const NAME_X = 92;
const { ink, mute, fill } = SURFACES.paper;

export class LifeRoomScene extends Phaser.Scene {
  private lobby!: RoomController;
  private view!: RoomView;
  private roomId = '';
  private session!: RoomSession;
  private sheet!: Sheet;
  private visit = 0;

  constructor() {
    super('LifeRoom');
  }

  init(data: object): void {
    this.roomId = roomRouteOf(data).roomId;
  }

  create(): void {
    lifePresence.enter();
    this.visit += 1;
    const lobby = new RoomController({
      commit: (action, version) => this.session.commit(action, version),
      render: () => this.render(),
      openBoard: () => this.scene.start('Life', { roomId: this.roomId }),
    });
    this.lobby = lobby;

    ensureLifeTextures(this);
    drawBackdrop(this, 0);
    this.sheet = buildSheet(this, ROOM_SHEET_TOP, 'paper');

    const head = this.buildHead(lobby);
    const seats = this.buildSeats();
    const start = this.buildStart(lobby);
    const reset = this.buildReset(lobby);
    const middle = this.middle();
    const statusText = this.text(middle, STATUS_Y, TYPE.body, ink).setOrigin(0.5);

    this.view = new RoomView(
      { ...seats, ...start, resetButton: reset, statusText, countText: head.count },
      {
        seat: (mine) => this.seatTexture(mine),
        start: (live) => this.startTexture(live),
      },
    );
    this.render();
    this.repaint([
      head.back,
      head.heading,
      head.count,
      ...seats.seatNames,
      ...seats.seatStates,
      start.startLabel,
      reset.label,
      statusText,
    ]);
    this.connect(lobby);
  }

  private middle(): number {
    return (this.sheet.frame.left + this.sheet.frame.right) / 2;
  }

  private text(x: number, y: number, size: TypeStep, color: string): Phaser.GameObjects.Text {
    const text = sheetText(this, x, y, '', size, color);
    this.sheet.container.add(text);
    return text;
  }

  private buildHead(lobby: RoomController) {
    const back = addBackLink(this, this.sheet, BACK_Y, 'へやをでる', () => {
      lobby.leave();
      this.scene.start('LifeLobby');
    }).label;
    const heading = addHeading(this, this.sheet, HEADING_Y, roomCodeLabel(this.roomId));
    const count = this.text(this.sheet.frame.left, COUNT_Y, TYPE.caption, mute);
    return { back, heading, count };
  }

  private buildStart(lobby: RoomController) {
    const startButton = this.add.image(
      this.middle(),
      START_Y + BUTTON_HEIGHT / 2,
      this.startTexture(false),
    );
    bindTap(startButton, () => lobby.commit({ type: 'start' }));
    this.sheet.container.add(startButton);
    const startLabel = this.text(this.middle(), START_Y + BUTTON_HEIGHT / 2, TYPE.body, ink);
    startLabel.setOrigin(0.5);
    return { startButton, startLabel };
  }

  private buildReset(lobby: RoomController) {
    const { left, right } = this.sheet.frame;
    const image = this.add
      .rectangle(left, RESET_Y, right - left, BUTTON_HEIGHT, 0x000000, 0)
      .setOrigin(0, 0);
    bindTap(image, () => lobby.commit({ type: 'reset' }));
    const label = this.text(this.middle(), RESET_Y + BUTTON_HEIGHT / 2, TYPE.body, mute);
    label.setText('へやをリセット').setOrigin(0.5);
    this.sheet.container.add(image);
    this.time.addEvent({ delay: RESET_RECHECK_MS, loop: true, callback: () => this.render() });
    return { image, label };
  }

  private buildSeats() {
    const { left, right } = this.sheet.frame;
    const seatButtons: Phaser.GameObjects.Image[] = [];
    const seatNames: Phaser.GameObjects.Text[] = [];
    const seatStates: Phaser.GameObjects.Text[] = [];
    const rules = this.add.graphics();
    this.sheet.container.add(rules);
    for (let seat = 0; seat < SEAT_COUNT; seat++) {
      const top = SEAT_TOP + seat * SEAT_HEIGHT;
      const middle = top + SEAT_HEIGHT / 2;
      const button = this.add.image(this.middle(), middle, this.seatTexture(false));
      bindTap(button, () => void this.lobby.toggleSeat(seat));
      const pawn = this.add.image(left + PAWN_X, middle, PAWN_TEXTURES[seat]).setScale(0.7);
      this.sheet.container.add([button, pawn]);
      const label = this.text(left + SEAT_LABEL_X, middle, TYPE.body, PLAYER_TEXT_CSS[seat]);
      label.setText(SEAT_LABELS[seat]).setOrigin(0, 0.5);
      seatNames.push(this.text(left + NAME_X, middle, TYPE.body, ink).setOrigin(0, 0.5));
      seatStates.push(this.text(right - 4, middle, TYPE.body, mute).setOrigin(1, 0.5));
      seatButtons.push(button);
      if (seat < SEAT_COUNT - 1) drawDivider(rules, { left, right, y: top + SEAT_HEIGHT }, 'paper');
    }
    return { seatButtons, seatNames, seatStates };
  }

  private connect(lobby: RoomController): void {
    const rooms = identifiedBackend(roomBackendFor(this.roomId), currentUid, (uid) =>
      lobby.identify(uid),
    );
    this.session = createRoomSession(rooms, sceneClock(this.time), {
      onRoom: (room) => lobby.onRoom(room),
      onError: () => lobby.onError(),
      onResync: () => lobby.onResync(),
    });
    this.events.once('shutdown', () => {
      this.session.dispose();
      lobby.close();
    });
  }

  private seatTexture(mine: boolean): string {
    const { left, right } = this.sheet.frame;
    const key = mine ? 'sheet-seat-mine' : 'sheet-seat-idle';
    return ensureRoundedRect(this, key, right - left + 16, SEAT_HEIGHT - 8, RADIUS, {
      fill: mine ? MINE_FILL : fill,
      shadow: false,
    });
  }

  private startTexture(live: boolean): string {
    const { left, right } = this.sheet.frame;
    const look = buttonLook('primary', 'paper', live);
    const key = live ? 'sheet-start-live' : 'sheet-start-off';
    return ensureRoundedRect(this, key, right - left, BUTTON_HEIGHT, RADIUS, {
      fill: look.fill ?? fill,
      shadow: false,
    });
  }

  private repaint(texts: Phaser.GameObjects.Text[]): void {
    const visit = this.visit;
    repaintWhenLoaded(texts, () => this.sys.isActive() && visit === this.visit);
  }

  private render(): void {
    this.view.render(this.lobby.snapshot(), Date.now());
  }
}
