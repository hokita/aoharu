import Phaser from 'phaser';
import { lobbyView, type RoomSummary } from '../core/lobbyView';
import { createRoomOnline, currentUid, fetchFriendUids, watchLobby } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';
import { type LobbyRow, lobbyListStatus, lobbyRows, parseRoomCode } from '../ui/life/lobbyRows';
import { drawBackdrop } from '../ui/lifeBackdrop';
import {
  addPressEffect,
  DAY_INK_CSS,
  DIM_FLOAT_CSS,
  DIM_INK_CSS,
  FLOAT_STROKE_CSS,
  floatStrokeWidth,
  makeButton,
} from '../ui/lifeChrome';
import { ensureLifeTextures, ensureRoundedRect } from '../ui/lifeTextures';
import { promptName } from '../ui/nameInput';

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: DAY_INK_CSS };
const CREATE_Y = 252;
const CODE_Y = 320;
const LIST_TOP = 384;
const HEADER_HEIGHT = 34;
const ROW_HEIGHT = 58;
const ROW_GAP = 8;
const ROW_WIDTH = 320;
const MAX_ROOMS = 6;
const STATUS_Y = HEIGHT - 150;
const MENU_Y = HEIGHT - 92;
const IDLE_RECHECK_MS = 60_000;

export class LifeLobbyScene extends Phaser.Scene {
  private rooms: RoomSummary[] | null = null;
  private friends: ReadonlySet<string> = new Set();
  private uid = '';
  private offline = false;
  private notice: string | null = null;
  private leaving = false;
  private promptAbort: AbortController | null = null;
  private rowObjects: Phaser.GameObjects.GameObject[] = [];
  private statusText!: Phaser.GameObjects.Text;

  constructor() {
    super('LifeLobby');
  }

  create(): void {
    this.rooms = null;
    this.friends = new Set();
    this.uid = '';
    this.offline = false;
    this.notice = null;
    this.leaving = false;
    this.rowObjects = [];

    ensureLifeTextures(this);
    drawBackdrop(this, 0);
    this.buildChrome();
    this.render();
    this.listen();
  }

  private buildChrome(): void {
    this.add
      .text(WIDTH / 2, 128, '人生ゲーム', { ...TEXT_STYLE, fontSize: '36px' })
      .setShadow(0, 3, '#000000', 6)
      .setOrigin(0.5);
    this.add.text(WIDTH / 2, 184, 'へやをえらぶ', this.floatStyle(19)).setOrigin(0.5);
    this.button(CREATE_Y, 'へやをつくる', 'primary', 60, () => void this.createRoom());
    this.button(CODE_Y, 'コードではいる', 'ghost', 52, () => void this.enterCode());
    this.button(MENU_Y, 'メニューへ', 'ghost', 52, () => this.leave('Menu'));
    this.statusText = this.add.text(WIDTH / 2, STATUS_Y, '', this.floatStyle(16)).setOrigin(0.5);
  }

  private button(
    y: number,
    text: string,
    variant: 'primary' | 'ghost',
    height: number,
    onPress: () => void,
  ): void {
    const button = makeButton(this, WIDTH / 2, y, 260, height, text, variant, 22);
    button.image.setInteractive({ useHandCursor: true }).on('pointerdown', onPress);
    addPressEffect(this, button);
  }

  private floatStyle(size: number) {
    return {
      ...TEXT_STYLE,
      fontSize: `${size}px`,
      color: DIM_FLOAT_CSS,
      stroke: FLOAT_STROKE_CSS,
      strokeThickness: floatStrokeWidth(size),
    };
  }

  private listen(): void {
    const stop = watchLobby(
      (rooms) => {
        this.rooms = rooms;
        this.offline = false;
        this.render();
      },
      () => this.onError(),
      Date.now(),
    );
    const idleCheck = this.time.addEvent({
      delay: IDLE_RECHECK_MS,
      loop: true,
      callback: () => this.render(),
    });
    currentUid().then(
      (uid) => {
        this.uid = uid;
        this.render();
      },
      () => this.onError(),
    );
    fetchFriendUids().then(
      (friends) => {
        this.friends = friends;
        this.render();
      },
      () => {},
    );
    this.events.once('shutdown', () => {
      stop();
      idleCheck.remove();
      this.promptAbort?.abort();
    });
  }

  private onError(): void {
    this.offline = true;
    this.render();
  }

  private render(): void {
    if (this.leaving) return;
    for (const object of this.rowObjects) object.destroy();
    this.rowObjects = [];
    const view = lobbyView(this.rooms ?? [], this.friends, this.uid, Date.now());
    let y = LIST_TOP;
    for (const row of lobbyRows(view, MAX_ROOMS)) y = this.renderRow(row, y);
    const empty = view.myRooms.length + view.friendRooms.length + view.openRooms.length === 0;
    this.statusText.setText(
      lobbyListStatus({
        loaded: this.rooms !== null,
        offline: this.offline,
        empty,
        notice: this.notice,
      }),
    );
  }

  private renderRow(row: LobbyRow, y: number): number {
    if (row.kind === 'header') {
      const header = this.add
        .text(WIDTH / 2 - ROW_WIDTH / 2, y + HEADER_HEIGHT / 2, row.text, this.floatStyle(17))
        .setOrigin(0, 0.5);
      this.rowObjects.push(header);
      return y + HEADER_HEIGHT;
    }
    const centre = y + ROW_HEIGHT / 2;
    const texture = ensureRoundedRect(this, 'life-room-row', ROW_WIDTH, ROW_HEIGHT, 14, {
      fill: 0xffffff,
      stroke: 0xe4e9f0,
    });
    const plate = this.add
      .image(WIDTH / 2, centre, texture)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.openRoom(row.roomId));
    const code = this.add
      .text(WIDTH / 2 - ROW_WIDTH / 2 + 22, centre, row.roomId, { ...TEXT_STYLE, fontSize: '22px' })
      .setOrigin(0, 0.5);
    const detail = this.add
      .text(WIDTH / 2 + ROW_WIDTH / 2 - 22, centre, row.detail, {
        ...TEXT_STYLE,
        fontSize: '17px',
        color: DIM_INK_CSS,
      })
      .setOrigin(1, 0.5);
    this.rowObjects.push(plate, code, detail);
    return y + ROW_HEIGHT + ROW_GAP;
  }

  private async createRoom(): Promise<void> {
    this.notice = null;
    try {
      this.openRoom(await createRoomOnline());
    } catch {
      this.notice = 'へやをつくれませんでした';
      this.render();
    }
  }

  private async enterCode(): Promise<void> {
    const controller = new AbortController();
    this.promptAbort = controller;
    const typed = await promptName({
      label: 'へやのコード',
      value: '',
      signal: controller.signal,
      theme: 'day',
    });
    if (this.promptAbort === controller) this.promptAbort = null;
    if (typed === null || this.leaving) return;
    const code = parseRoomCode(typed);
    if (code === null) {
      this.notice = 'コードがちがいます';
      this.render();
      return;
    }
    this.openRoom(code);
  }

  private openRoom(roomId: string): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.start('LifeRoom', { roomId });
  }

  private leave(scene: string): void {
    this.leaving = true;
    this.scene.start(scene);
  }
}
