import { SEAT_COUNT, SEAT_LABELS } from '@aoharu/life-core';
import Phaser from 'phaser';
import { currentUid, roomBackend } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { identifiedBackend } from '../net/identifiedBackend';
import { createRoomSession, type RoomSession } from '../net/roomSession';
import { TableOpener } from '../ui/life/lobbyActions';
import { LobbyController } from '../ui/life/lobbyController';
import { LobbyView } from '../ui/life/lobbyView';
import { drawBackdrop } from '../ui/lifeBackdrop';
import {
  addPressEffect,
  buttonTexture,
  DAY_INK_CSS,
  DIM_FLOAT_CSS,
  DIM_INK_CSS,
  FLOAT_STROKE_CSS,
  floatStrokeWidth,
  makeButton,
} from '../ui/lifeChrome';
import { ensureLifeTextures, ensureRoundedRect, PAWN_TEXTURES } from '../ui/lifeTextures';
import { PLAYER_TEXT_CSS } from '../ui/playerColors';
import { sceneClock } from '../ui/sceneClock';

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: DAY_INK_CSS };
const DIM = DIM_INK_CSS;

const SEAT_TOP = 268;
const SEAT_HEIGHT = 66;
const SEAT_GAP = 16;
const SEAT_WIDTH = 300;

const START_Y = HEIGHT - 244;
const RESET_Y = HEIGHT - 168;
const MENU_Y = HEIGHT - 92;
const RESET_RECHECK_MS = 30_000;

export class LifeLobbyScene extends Phaser.Scene {
  private lobby!: LobbyController;
  private view!: LobbyView;
  private opener!: TableOpener;
  private session!: RoomSession;

  constructor() {
    super('LifeLobby');
  }

  create(): void {
    const lobby = new LobbyController({
      commit: (action, version) => this.session.commit(action, version),
      render: () => this.render(),
      openBoard: () => this.scene.start('Life'),
      seen: (room, clientId) => this.opener.seen(room, clientId),
    });
    this.lobby = lobby;

    ensureLifeTextures(this);
    drawBackdrop(this, 0);

    this.buildTitle();
    const seats = this.buildSeats();
    const { start, reset } = this.buildButtons(lobby);
    const statusText = this.buildStatus();

    this.view = new LobbyView(
      {
        ...seats,
        startButton: start.image,
        startLabel: start.label,
        resetButton: reset,
        statusText,
      },
      {
        seat: (mine) => this.seatTexture(mine),
        start: (live) => buttonTexture(this, live ? 'primary' : 'disabled', 260, 60),
      },
    );
    this.render();
    this.connect(lobby);
  }

  private buildTitle(): void {
    this.add
      .text(WIDTH / 2, 128, '人生ゲーム', { ...TEXT_STYLE, fontSize: '36px' })
      .setShadow(0, 3, '#000000', 6)
      .setOrigin(0.5);
    this.add
      .text(WIDTH / 2, 184, 'プレイヤーをえらぶ', {
        ...TEXT_STYLE,
        fontSize: '19px',
        color: DIM_FLOAT_CSS,
        stroke: FLOAT_STROKE_CSS,
        strokeThickness: floatStrokeWidth(19),
      })
      .setOrigin(0.5);
  }

  private buildButtons(lobby: LobbyController) {
    const start = makeButton(this, WIDTH / 2, START_Y, 260, 60, 'スタート', 'primary', 26);
    start.image.on('pointerdown', () => lobby.commit({ type: 'start' }));
    addPressEffect(this, start);

    const reset = makeButton(this, WIDTH / 2, RESET_Y, 260, 52, 'リセット', 'ghost', 22);
    reset.image.on('pointerdown', () => lobby.commit({ type: 'reset' }));
    addPressEffect(this, reset);
    this.time.addEvent({ delay: RESET_RECHECK_MS, loop: true, callback: () => this.render() });

    const menu = makeButton(this, WIDTH / 2, MENU_Y, 260, 52, 'メニューへ', 'ghost', 22);
    menu.image.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      lobby.leave();
      this.scene.start('Menu');
    });
    addPressEffect(this, menu);
    return { start, reset };
  }

  private buildStatus(): Phaser.GameObjects.Text {
    return this.add
      .text(WIDTH / 2, RESET_Y - 46, '', {
        ...TEXT_STYLE,
        fontSize: '16px',
        color: DIM_FLOAT_CSS,
        stroke: FLOAT_STROKE_CSS,
        strokeThickness: floatStrokeWidth(16),
      })
      .setOrigin(0.5);
  }

  private connect(lobby: LobbyController): void {
    const rooms = identifiedBackend(roomBackend, currentUid, (uid) => lobby.identify(uid));
    const clock = sceneClock(this.time);
    this.opener = new TableOpener({
      create: (restore) => this.session.commitOrRestore({ type: 'create' }, 0, restore),
      clock,
      onRetrying: (retrying) => lobby.setOffline(retrying),
    });
    this.session = createRoomSession(rooms, clock, {
      onRoom: (room) => lobby.onRoom(room),
      onError: () => lobby.onError(),
    });
    this.events.once('shutdown', () => {
      this.session.dispose();
      this.opener.dispose();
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
          fontSize: '24px',
          color: PLAYER_TEXT_CSS[seat],
        })
        .setOrigin(0, 0.5);
      seatNames.push(
        this.add.text(WIDTH / 2, y, '', { ...TEXT_STYLE, fontSize: '19px' }).setOrigin(0.5),
      );
      seatStates.push(
        this.add
          .text(WIDTH / 2 + SEAT_WIDTH / 2 - 22, y, '空', {
            ...TEXT_STYLE,
            fontSize: '19px',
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
