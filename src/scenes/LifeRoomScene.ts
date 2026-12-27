import { SEAT_COUNT, SEAT_LABELS } from '@aoharu/life-core';
import Phaser from 'phaser';
import { currentUid, lifePresence, roomBackendFor } from '../firebase';
import { WIDTH } from '../gameConfig';
import { identifiedBackend } from '../net/identifiedBackend';
import { createRoomSession, type RoomSession } from '../net/roomSession';
import { addLifeHeading } from '../ui/life/lifeHeading';
import { RoomController } from '../ui/life/roomController';
import {
  MENU_Y,
  RESET_HEIGHT,
  RESET_Y,
  ROOM_BUTTON_WIDTH,
  SEAT_GAP,
  SEAT_HEIGHT,
  SEAT_TOP,
  SEAT_WIDTH,
  START_HEIGHT,
  START_Y,
  STATUS_Y,
} from '../ui/life/roomLayout';
import { roomCodeLabel, roomRouteOf } from '../ui/life/roomRoute';
import { RoomView } from '../ui/life/roomView';
import { drawBackdrop } from '../ui/lifeBackdrop';
import {
  addPressEffect,
  buttonTexture,
  DAY_INK_CSS,
  DIM_INK_CSS,
  makeButton,
  sceneryTextStyle,
} from '../ui/lifeChrome';
import { ensureLifeTextures, ensureRoundedRect, PAWN_TEXTURES } from '../ui/lifeTextures';
import { PLAYER_TEXT_CSS } from '../ui/playerColors';
import { sceneClock } from '../ui/sceneClock';
import { px, TYPE } from '../ui/typeScale';

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: DAY_INK_CSS };
const DIM = DIM_INK_CSS;

const RESET_RECHECK_MS = 30_000;

export class LifeRoomScene extends Phaser.Scene {
  private lobby!: RoomController;
  private view!: RoomView;
  private roomId = '';
  private session!: RoomSession;

  constructor() {
    super('LifeRoom');
  }

  init(data: object): void {
    this.roomId = roomRouteOf(data).roomId;
  }

  create(): void {
    lifePresence.enter();
    const lobby = new RoomController({
      commit: (action, version) => this.session.commit(action, version),
      render: () => this.render(),
      openBoard: () => this.scene.start('Life', { roomId: this.roomId }),
    });
    this.lobby = lobby;

    ensureLifeTextures(this);
    drawBackdrop(this, 0);

    this.buildTitle();
    const seats = this.buildSeats();
    const { start, reset } = this.buildButtons(lobby);
    const statusText = this.buildStatus();

    this.view = new RoomView(
      {
        ...seats,
        startButton: start.image,
        startLabel: start.label,
        resetButton: reset,
        statusText,
      },
      {
        seat: (mine) => this.seatTexture(mine),
        start: (live) =>
          buttonTexture(this, live ? 'primary' : 'disabled', ROOM_BUTTON_WIDTH, START_HEIGHT),
      },
    );
    this.render();
    this.connect(lobby);
  }

  private buildTitle(): void {
    addLifeHeading(this, roomCodeLabel(this.roomId));
  }

  private buildButtons(lobby: RoomController) {
    const start = makeButton(
      this,
      WIDTH / 2,
      START_Y,
      ROOM_BUTTON_WIDTH,
      START_HEIGHT,
      'スタート',
      'primary',
      TYPE.title,
    );
    start.image.on('pointerdown', () => lobby.commit({ type: 'start' }));
    addPressEffect(this, start);

    const reset = makeButton(
      this,
      WIDTH / 2,
      RESET_Y,
      ROOM_BUTTON_WIDTH,
      RESET_HEIGHT,
      'リセット',
      'ghost',
      TYPE.label,
    );
    reset.image.on('pointerdown', () => lobby.commit({ type: 'reset' }));
    addPressEffect(this, reset);
    this.time.addEvent({ delay: RESET_RECHECK_MS, loop: true, callback: () => this.render() });

    const menu = makeButton(
      this,
      WIDTH / 2,
      MENU_Y,
      ROOM_BUTTON_WIDTH,
      RESET_HEIGHT,
      'もどる',
      'ghost',
      TYPE.label,
    );
    menu.image.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      lobby.leave();
      this.scene.start('LifeLobby');
    });
    addPressEffect(this, menu);
    return { start, reset };
  }

  private buildStatus(): Phaser.GameObjects.Text {
    return this.add.text(WIDTH / 2, STATUS_Y, '', sceneryTextStyle(TYPE.body)).setOrigin(0.5);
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
    if (mine) {
      return ensureRoundedRect(this, 'life-seat-mine', SEAT_WIDTH, SEAT_HEIGHT, 16, {
        fill: 0xfff6e2,
        stroke: 0xffb347,
      });
    }
    return ensureRoundedRect(this, 'life-seat-idle', SEAT_WIDTH, SEAT_HEIGHT, 16, {
      fill: 0xffffff,
      stroke: 0xe4e9f0,
    });
  }

  private buildSeats() {
    const seatButtons: Phaser.GameObjects.Image[] = [];
    const seatNames: Phaser.GameObjects.Text[] = [];
    const seatStates: Phaser.GameObjects.Text[] = [];

    for (let seat = 0; seat < SEAT_COUNT; seat++) {
      const y = SEAT_TOP + seat * (SEAT_HEIGHT + SEAT_GAP);

      seatButtons.push(
        this.add
          .image(WIDTH / 2, y, this.seatTexture(false))
          .on('pointerdown', () => void this.lobby.toggleSeat(seat)),
      );
      this.add.image(WIDTH / 2 - SEAT_WIDTH / 2 + 30, y, PAWN_TEXTURES[seat]).setScale(0.9);
      this.add
        .text(WIDTH / 2 - SEAT_WIDTH / 2 + 52, y, SEAT_LABELS[seat], {
          ...TEXT_STYLE,
          fontSize: px(TYPE.label),
          color: PLAYER_TEXT_CSS[seat],
        })
        .setOrigin(0, 0.5);
      seatNames.push(
        this.add.text(WIDTH / 2, y, '', { ...TEXT_STYLE, fontSize: px(TYPE.label) }).setOrigin(0.5),
      );
      seatStates.push(
        this.add
          .text(WIDTH / 2 + SEAT_WIDTH / 2 - 22, y, '空', {
            ...TEXT_STYLE,
            fontSize: px(TYPE.label),
            color: DIM,
          })
          .setOrigin(1, 0.5),
      );
    }
    return { seatButtons, seatNames, seatStates };
  }

  private render(): void {
    this.view.render(this.lobby.snapshot(), Date.now());
  }
}
