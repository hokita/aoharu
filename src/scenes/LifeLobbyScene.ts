import Phaser from 'phaser';
import { lobbyView, type RoomSummary } from '../core/lobbyView';
import { createRoomOnline, currentUid, fetchFriendUids, watchLobby } from '../firebase';
import { WIDTH } from '../gameConfig';
import { LobbyFlow } from '../ui/life/lobbyFlow';
import { LOBBY_LAYOUT, lobbyPages, type PlacedRow, pageWithin } from '../ui/life/lobbyLayout';
import { LobbyPager } from '../ui/life/lobbyPager';
import { lobbyListStatus, lobbyRows } from '../ui/life/lobbyRows';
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
import { SceneVisit } from '../ui/sceneVisit';

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: DAY_INK_CSS };
const CREATE_Y = 252;
const CODE_Y = 320;
const ROW_WIDTH = 320;
const {
  statusY: STATUS_Y,
  menuY: MENU_Y,
  menuHeight: MENU_HEIGHT,
  rowHeight: ROW_HEIGHT,
} = LOBBY_LAYOUT;
const IDLE_RECHECK_MS = 60_000;

export class LifeLobbyScene extends Phaser.Scene {
  private rooms: RoomSummary[] | null = null;
  private friends: ReadonlySet<string> = new Set();
  private uid = '';
  private offline = false;
  private notice: string | null = null;
  private creating = false;
  private leaving = false;
  private readonly visit = new SceneVisit();
  private readonly flow = new LobbyFlow(this.visit, {
    createRoom: createRoomOnline,
    promptCode: (signal) => promptName({ label: 'へやのコード', value: '', signal, theme: 'day' }),
    open: (roomId) => this.go('LifeRoom', { roomId }),
    notice: (text) => {
      this.notice = text;
      this.render();
    },
    pending: (active) => {
      this.creating = active;
      this.render();
    },
  });
  private rowObjects: Phaser.GameObjects.GameObject[] = [];
  private statusText!: Phaser.GameObjects.Text;
  private pager!: LobbyPager;
  private page = 0;

  constructor() {
    super('LifeLobby');
  }

  create(): void {
    this.rooms = null;
    this.friends = new Set();
    this.uid = '';
    this.offline = false;
    this.notice = null;
    this.creating = false;
    this.leaving = false;
    this.rowObjects = [];
    this.page = 0;
    this.visit.begin();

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
    this.button(CREATE_Y, 'へやをつくる', 'primary', 60, () => {
      this.notice = null;
      void this.flow.createRoom();
    });
    this.button(CODE_Y, 'コードではいる', 'ghost', 52, () => void this.flow.enterCode());
    this.button(MENU_Y, 'メニューへ', 'ghost', MENU_HEIGHT, () => this.go('Menu', {}));
    this.pager = new LobbyPager(this, this.floatStyle(17), (delta) => {
      this.page += delta;
      this.render();
    });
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
    const here = this.visit.token();
    const stop = watchLobby(
      (rooms) => {
        if (!here.live()) return;
        this.rooms = rooms;
        this.offline = false;
        this.render();
      },
      () => {
        if (here.live()) this.onError();
      },
      Date.now(),
    );
    const idleCheck = this.time.addEvent({
      delay: IDLE_RECHECK_MS,
      loop: true,
      callback: () => this.render(),
    });
    this.flow.whileHere(
      currentUid(),
      (uid) => {
        this.uid = uid;
        this.render();
      },
      () => this.onError(),
    );
    this.flow.whileHere(
      fetchFriendUids(),
      (friends) => {
        this.friends = friends;
        this.render();
      },
      () => {},
    );
    this.events.once('shutdown', () => {
      this.visit.end();
      stop();
      idleCheck.remove();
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
    const pages = lobbyPages(lobbyRows(view));
    this.page = pageWithin(this.page, pages.length);
    for (const placed of pages[this.page] ?? []) this.renderRow(placed);
    this.pager.show(this.page, pages.length);
    const empty = view.myRooms.length + view.friendRooms.length + view.openRooms.length === 0;
    this.statusText.setText(
      lobbyListStatus({
        loaded: this.rooms !== null,
        offline: this.offline,
        empty,
        notice: this.notice,
        creating: this.creating,
      }),
    );
  }

  private renderRow({ row, top, height }: PlacedRow): void {
    const centre = top + height / 2;
    if (row.kind === 'header') {
      const header = this.add
        .text(WIDTH / 2 - ROW_WIDTH / 2, centre, row.text, this.floatStyle(17))
        .setOrigin(0, 0.5);
      this.rowObjects.push(header);
      return;
    }
    const texture = ensureRoundedRect(this, 'life-room-row', ROW_WIDTH, ROW_HEIGHT, 14, {
      fill: 0xffffff,
      stroke: 0xe4e9f0,
    });
    const plate = this.add
      .image(WIDTH / 2, centre, texture)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.go('LifeRoom', { roomId: row.roomId }));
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
  }

  private go(scene: string, data: object): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.start(scene, data);
  }
}
