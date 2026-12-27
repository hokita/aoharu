import {
  createRoom,
  type HostedRoom,
  isMatchLive,
  mayAct,
  nameAt,
  type Room,
  type RoomAction,
  SEAT_COUNT,
  SEAT_LABELS,
} from '@aoharu/life-core';
import Phaser from 'phaser';
import { loadPlayerName, savePlayerName } from '../core/playerName';
import { currentUid, roomBackend } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { identifiedBackend } from '../net/identifiedBackend';
import { createRoomSession, type RoomSession } from '../net/roomSession';
import { ensureGlyphs, repaintText } from '../ui/fontReady';
import { joinAction, seatAllowed, seatTapAction, TableOpener } from '../ui/life/lobbyActions';
import { lobbyStatus, seatTappable } from '../ui/life/lobbySeat';
import { resetShown } from '../ui/life/resetGate';
import { drawBackdrop } from '../ui/lifeBackdrop';
import {
  addPressEffect,
  BUTTON_LABEL_CSS,
  buttonTexture,
  DAY_INK_CSS,
  DIM_FLOAT_CSS,
  DIM_INK_CSS,
  FLOAT_STROKE_CSS,
  floatStrokeWidth,
  makeButton,
} from '../ui/lifeChrome';
import { ensureLifeTextures, ensureRoundedRect, PAWN_TEXTURES } from '../ui/lifeTextures';
import { promptName } from '../ui/nameInput';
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
  private room: Room = createRoom();
  private hosted: HostedRoom | null = null;
  private opener!: TableOpener;
  private clientId = '';
  private session!: RoomSession;
  private offline = false;
  private leaving = false;
  private generation = 0;
  private promptAbort: AbortController | null = null;

  private seatButtons!: Phaser.GameObjects.Image[];
  private seatNames!: Phaser.GameObjects.Text[];
  private seatStates!: Phaser.GameObjects.Text[];
  private startButton!: Phaser.GameObjects.Image;
  private startLabel!: Phaser.GameObjects.Text;
  private resetButton!: { image: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text };
  private statusText!: Phaser.GameObjects.Text;

  constructor() {
    super('LifeLobby');
  }

  create(): void {
    this.clientId = '';
    this.room = createRoom();
    this.hosted = null;
    this.offline = false;
    this.leaving = false;
    this.promptAbort = null;
    this.generation += 1;

    ensureLifeTextures(this);
    drawBackdrop(this, 0);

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

    this.buildSeats();

    const start = makeButton(this, WIDTH / 2, START_Y, 260, 60, 'スタート', 'primary', 26);
    this.startButton = start.image.on('pointerdown', () => this.commit({ type: 'start' }));
    this.startLabel = start.label;
    addPressEffect(this, start);

    const reset = makeButton(this, WIDTH / 2, RESET_Y, 260, 52, 'リセット', 'ghost', 22);
    reset.image.on('pointerdown', () => this.commit({ type: 'reset' }));
    addPressEffect(this, reset);
    this.resetButton = reset;
    this.time.addEvent({ delay: RESET_RECHECK_MS, loop: true, callback: () => this.render() });

    const menu = makeButton(this, WIDTH / 2, MENU_Y, 260, 52, 'メニューへ', 'ghost', 22);
    menu.image.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      this.leaving = true;
      this.scene.start('Menu');
    });
    addPressEffect(this, menu);

    this.statusText = this.add
      .text(WIDTH / 2, RESET_Y - 46, '', {
        ...TEXT_STYLE,
        fontSize: '16px',
        color: DIM_FLOAT_CSS,
        stroke: FLOAT_STROKE_CSS,
        strokeThickness: floatStrokeWidth(16),
      })
      .setOrigin(0.5);

    this.render();

    const rooms = identifiedBackend(roomBackend, currentUid, (uid) => {
      this.clientId = uid;
    });
    const clock = sceneClock(this.time);
    this.opener = new TableOpener({
      create: (restore) => this.session.commitOrRestore({ type: 'create' }, 0, restore),
      clock,
      onRetrying: (retrying) => {
        this.offline = retrying;
        this.render();
      },
    });
    this.session = createRoomSession(rooms, clock, {
      onRoom: (room) => this.onRoom(room),
      onError: () => this.onError(),
    });
    this.events.once('shutdown', () => {
      this.session.dispose();
      this.opener.dispose();
      this.dismissPrompt();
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

  private buildSeats(): void {
    this.seatButtons = [];
    this.seatNames = [];
    this.seatStates = [];

    for (let seat = 0; seat < SEAT_COUNT; seat++) {
      const y = SEAT_TOP + seat * (SEAT_HEIGHT + SEAT_GAP);

      this.seatButtons.push(
        this.add
          .image(WIDTH / 2, y, this.seatTexture(false))
          .on('pointerdown', () => void this.toggleSeat(seat)),
      );
      this.add.image(WIDTH / 2 - SEAT_WIDTH / 2 + 30, y, PAWN_TEXTURES[seat]).setScale(0.9);
      this.add
        .text(WIDTH / 2 - SEAT_WIDTH / 2 + 52, y, SEAT_LABELS[seat], {
          ...TEXT_STYLE,
          fontSize: '24px',
          color: PLAYER_TEXT_CSS[seat],
        })
        .setOrigin(0, 0.5);
      this.seatNames.push(
        this.add.text(WIDTH / 2, y, '', { ...TEXT_STYLE, fontSize: '19px' }).setOrigin(0.5),
      );
      this.seatStates.push(
        this.add
          .text(WIDTH / 2 + SEAT_WIDTH / 2 - 22, y, '空', {
            ...TEXT_STYLE,
            fontSize: '19px',
            color: DIM,
          })
          .setOrigin(1, 0.5),
      );
    }
  }

  private onRoom(room: HostedRoom | null): void {
    if (this.leaving) return;

    this.offline = false;
    this.hosted = room;
    this.room = room ?? createRoom();
    this.opener.seen(room, this.clientId);

    const generation = this.generation;
    void ensureGlyphs(this.room.names?.join('') ?? '').then(() => {
      if (generation !== this.generation || this.leaving) return;
      this.render();
    });

    if (isMatchLive(this.room)) {
      this.leaving = true;
      this.scene.start('Life');
      return;
    }
    this.render();
  }

  private onError(): void {
    this.offline = true;
    this.render();
  }

  private render(): void {
    const stale = this.room.phase !== 'lobby';
    const now = Date.now();

    for (let seat = 0; seat < SEAT_COUNT; seat++) {
      const holder = this.room.seats[seat];
      const mine = holder === this.clientId;

      let state = '空';
      if (mine) state = 'あなた';
      else if (holder !== null) state = '使用中';

      repaintText(this.seatNames[seat], nameAt(this.room, seat) ?? '');
      this.seatNames[seat].setColor(mine ? PLAYER_TEXT_CSS[seat] : DAY_INK_CSS);
      this.seatStates[seat].setText(state).setColor(mine ? PLAYER_TEXT_CSS[seat] : DIM);
      this.seatButtons[seat].setTexture(this.seatTexture(mine));

      const identified = this.clientId !== '';
      const permitted = seatAllowed(this.hosted, this.clientId, seat, now);
      if (seatTappable({ identified, offline: this.offline, stale, permitted })) {
        this.seatButtons[seat].setInteractive({ useHandCursor: true });
      } else {
        this.seatButtons[seat].disableInteractive();
      }
    }

    const live = !this.offline && mayAct(this.hosted, this.clientId, { type: 'start' }, now);
    this.startButton.setTexture(buttonTexture(this, live ? 'primary' : 'disabled', 260, 60));
    this.startLabel.setColor(live ? BUTTON_LABEL_CSS.primary : BUTTON_LABEL_CSS.disabled);
    if (live) this.startButton.setInteractive({ useHandCursor: true });
    else this.startButton.disableInteractive();

    this.statusText.setText(
      lobbyStatus({ identified: this.clientId !== '', offline: this.offline, stale }),
    );

    const shown = !this.offline && resetShown(this.hosted, this.clientId, now);
    this.resetButton.image.setVisible(shown);
    this.resetButton.label.setVisible(shown);
    if (shown) this.resetButton.image.setInteractive({ useHandCursor: true });
    else this.resetButton.image.disableInteractive();
  }

  private async toggleSeat(seat: number): Promise<void> {
    const tap = seatTapAction(this.hosted, this.clientId, seat);
    if (tap !== 'prompt') {
      this.commit(tap);
      return;
    }

    const generation = this.generation;
    const controller = new AbortController();
    this.promptAbort = controller;
    const name = await promptName({
      label: 'なまえを入力',
      value: loadPlayerName(),
      signal: controller.signal,
      theme: 'day',
    });
    if (this.promptAbort === controller) this.promptAbort = null;
    if (name === null) return;
    if (generation !== this.generation || this.leaving) return;

    savePlayerName(name);
    const join = joinAction(this.hosted, seat, name);
    if (join !== null) this.commit(join);
  }

  private dismissPrompt(): void {
    this.promptAbort?.abort();
    this.promptAbort = null;
  }

  private commit(action: RoomAction): void {
    this.session.commit(action, this.room.version);
  }
}
