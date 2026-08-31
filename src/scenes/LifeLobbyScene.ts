import Phaser from 'phaser';

import { getClientId } from '../core/clientId';
import {
  canStart,
  claimSeat,
  createRoom,
  type Room,
  releaseSeat,
  resetRoom,
  SEAT_COUNT,
  SEAT_LABELS,
  seatOf,
  startMatch,
} from '../core/life/room';
import { commitRoom, subscribeRoom } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';

const TEXT_STYLE = { fontFamily: '"DotGothic16", sans-serif', color: '#e8f4ff' };
const ACCENT = 0xffb347;
const ACCENT_CSS = '#ffb347';
const DIM = '#9fb4d8';
const IDLE_FILL = 0x1d2b4d;
const IDLE_STROKE = 0x2c3c63;

const SEAT_TOP = 268;
const SEAT_HEIGHT = 66;
const SEAT_GAP = 16;
const SEAT_WIDTH = 300;

/** Insets from the bottom of the canvas — safe-area clearance lives in-scene. */
const START_Y = HEIGHT - 244;
const RESET_Y = HEIGHT - 168;
const MENU_Y = HEIGHT - 92;

export class LifeLobbyScene extends Phaser.Scene {
  private room: Room = createRoom();
  private clientId = '';
  private unsubscribe: (() => void) | null = null;
  private offline = false;
  /**
   * Set just before `scene.start`, which Phaser defers to the next frame.
   * The Firestore listener stays live until shutdown, so without this a
   * second snapshot in the same frame would queue a second `scene.start`.
   */
  private leaving = false;

  private seatButtons!: Phaser.GameObjects.Rectangle[];
  private seatStates!: Phaser.GameObjects.Text[];
  private startButton!: Phaser.GameObjects.Rectangle;
  private startLabel!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;

  constructor() {
    super('LifeLobby');
  }

  create(): void {
    // Every per-visit field is set here rather than in an initializer: Phaser
    // reuses the scene instance across scene.start.
    this.clientId = getClientId();
    this.room = createRoom();
    this.offline = false;
    this.leaving = false;

    const g = this.add.graphics();
    g.fillGradientStyle(0x0a1430, 0x0a1430, 0x1b2b52, 0x1b2b52, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);

    this.add.text(WIDTH / 2, 128, '人生ゲーム', { ...TEXT_STYLE, fontSize: '34px' }).setOrigin(0.5);
    this.add
      .text(WIDTH / 2, 184, 'プレイヤーをえらぶ', {
        ...TEXT_STYLE,
        fontSize: '19px',
        color: DIM,
      })
      .setOrigin(0.5);

    this.buildSeats();

    this.startButton = this.add
      .rectangle(WIDTH / 2, START_Y, 260, 60, ACCENT)
      .on('pointerdown', () => this.commit(startMatch(this.room)));
    this.startLabel = this.add
      .text(WIDTH / 2, START_Y, 'スタート', {
        ...TEXT_STYLE,
        fontSize: '26px',
        color: '#06121f',
      })
      .setOrigin(0.5);

    // Always live: a seat held by a closed tab is freed no other way.
    this.add
      .rectangle(WIDTH / 2, RESET_Y, 260, 52, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.commit(resetRoom(this.room)));
    this.add
      .text(WIDTH / 2, RESET_Y, 'リセット', { ...TEXT_STYLE, fontSize: '22px' })
      .setOrigin(0.5);

    // Always live, like リセット: メニューへ needs no network either.
    this.add
      .rectangle(WIDTH / 2, MENU_Y, 260, 52, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        // Same deferred-start race as onRoom: a snapshot landing before this
        // queued start flushes must not also queue 'Life'.
        this.leaving = true;
        this.scene.start('Menu');
      });
    this.add
      .text(WIDTH / 2, MENU_Y, 'メニューへ', { ...TEXT_STYLE, fontSize: '22px' })
      .setOrigin(0.5);

    this.statusText = this.add
      .text(WIDTH / 2, RESET_Y - 46, '', { ...TEXT_STYLE, fontSize: '16px', color: DIM })
      .setOrigin(0.5);

    this.render();

    this.unsubscribe = subscribeRoom(
      (room) => this.onRoom(room),
      () => this.onError(),
    );
    // A listener that outlives its scene keeps billing reads for a lobby
    // nobody is looking at.
    this.events.once('shutdown', () => {
      this.unsubscribe?.();
      this.unsubscribe = null;
    });
  }

  private buildSeats(): void {
    this.seatButtons = [];
    this.seatStates = [];

    for (let seat = 0; seat < SEAT_COUNT; seat++) {
      const y = SEAT_TOP + seat * (SEAT_HEIGHT + SEAT_GAP);

      this.seatButtons.push(
        this.add
          .rectangle(WIDTH / 2, y, SEAT_WIDTH, SEAT_HEIGHT, IDLE_FILL)
          .setStrokeStyle(2, IDLE_STROKE)
          .on('pointerdown', () => this.toggleSeat(seat)),
      );
      this.add
        .text(WIDTH / 2 - SEAT_WIDTH / 2 + 22, y, SEAT_LABELS[seat], {
          ...TEXT_STYLE,
          fontSize: '24px',
        })
        .setOrigin(0, 0.5);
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

  private onRoom(room: Room | null): void {
    if (this.leaving) return;

    this.offline = false;
    this.room = room ?? createRoom();

    // Someone already pressed スタート. The board is the only place to be,
    // whether this player holds a seat or is about to spectate.
    if (this.room.phase === 'playing') {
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
    for (let seat = 0; seat < SEAT_COUNT; seat++) {
      const holder = this.room.seats[seat];
      const mine = holder === this.clientId;

      let state = '空';
      if (mine) state = 'あなた';
      else if (holder !== null) state = '使用中';

      this.seatStates[seat].setText(state).setColor(mine ? ACCENT_CSS : DIM);
      this.seatButtons[seat].setStrokeStyle(2, mine ? ACCENT : IDLE_STROKE);

      // Visibility alone is never enough in Phaser: an interactive object
      // still lands in the pointer hit-test.
      if (!this.offline && (holder === null || mine)) {
        this.seatButtons[seat].setInteractive({ useHandCursor: true });
      } else {
        this.seatButtons[seat].disableInteractive();
      }
    }

    const live = !this.offline && canStart(this.room);
    this.startButton.setFillStyle(live ? ACCENT : 0x3a4560);
    this.startLabel.setColor(live ? '#06121f' : DIM);
    if (live) this.startButton.setInteractive({ useHandCursor: true });
    else this.startButton.disableInteractive();

    this.statusText.setText(this.offline ? 'せつぞくできません' : '');
  }

  private toggleSeat(seat: number): void {
    const next =
      seatOf(this.room, this.clientId) === seat
        ? releaseSeat(this.room, this.clientId)
        : claimSeat(this.room, seat, this.clientId);

    this.commit(next);
  }

  /**
   * A rejected commit is not an error: the room moved under us and the next
   * snapshot carries the truth. Nothing to retry, nothing to tell the player.
   */
  private commit(next: Room): void {
    void commitRoom(next, this.room.version).catch((error) => {
      console.warn('room commit rejected', error);
    });
  }
}
