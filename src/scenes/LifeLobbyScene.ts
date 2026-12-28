import Phaser from 'phaser';
import { lobbyView, type RoomSummary } from '../core/lobbyView';
import {
  createRoomOnline,
  currentUid,
  fetchFriendUids,
  lifePresence,
  watchLobby,
} from '../firebase';
import { WIDTH } from '../gameConfig';
import { addLifeHeading } from '../ui/life/lifeHeading';
import { LobbyConnection, type LobbyPhase } from '../ui/life/lobbyConnection';
import { LobbyFlow } from '../ui/life/lobbyFlow';
import { LOBBY_LAYOUT, lobbyPages, type PlacedRow, pageWithin } from '../ui/life/lobbyLayout';
import { LobbyOfflineNotice } from '../ui/life/lobbyOfflineNotice';
import { LobbyPager } from '../ui/life/lobbyPager';
import { lobbyControls, lobbyListStatus, lobbyRows } from '../ui/life/lobbyRows';
import { drawBackdrop } from '../ui/lifeBackdrop';
import {
  addPressEffect,
  type Button,
  type ButtonShape,
  DAY_INK_CSS,
  DIM_INK_CSS,
  makeButton,
  sceneryTextStyle,
  setButtonLive,
} from '../ui/lifeChrome';
import { ensureLifeTextures, ensureRoundedRect } from '../ui/lifeTextures';
import { promptName } from '../ui/nameInput';
import { SceneVisit } from '../ui/sceneVisit';
import { px, TYPE } from '../ui/typeScale';

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: DAY_INK_CSS };
const BUTTON_WIDTH = 260;
const CREATE_Y = 252;
const CODE_Y = 320;
const ROW_WIDTH = 320;
const {
  listTop: LIST_TOP,
  statusY: STATUS_Y,
  menuY: MENU_Y,
  menuHeight: MENU_HEIGHT,
  rowHeight: ROW_HEIGHT,
} = LOBBY_LAYOUT;
const OFFLINE_Y = LIST_TOP + 24;
const RETRY_Y = OFFLINE_Y + 60;
const CREATE_SHAPE: ButtonShape = { variant: 'primary', width: BUTTON_WIDTH, height: 60 };
const CODE_SHAPE: ButtonShape = { variant: 'ghost', width: BUTTON_WIDTH, height: 52 };
const MENU_SHAPE: ButtonShape = { variant: 'ghost', width: BUTTON_WIDTH, height: MENU_HEIGHT };
const RETRY_SHAPE: ButtonShape = { variant: 'primary', width: BUTTON_WIDTH, height: 52 };
const IDLE_RECHECK_MS = 60_000;

function laterOnWindow(ms: number, fire: () => void): () => void {
  const timer = window.setTimeout(fire, ms);
  return () => window.clearTimeout(timer);
}

export class LifeLobbyScene extends Phaser.Scene {
  private rooms: RoomSummary[] | null = null;
  private friends: ReadonlySet<string> = new Set();
  private uid = '';
  private phase: LobbyPhase = 'connecting';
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
  private readonly connection = new LobbyConnection(
    { watchLobby, currentUid, now: Date.now, later: laterOnWindow },
    {
      rooms: (rooms) => {
        this.rooms = rooms;
        this.render();
      },
      uid: (uid) => {
        this.uid = uid;
        this.render();
      },
      phase: (phase) => {
        this.phase = phase;
        this.render();
      },
    },
  );
  private rowObjects: Phaser.GameObjects.GameObject[] = [];
  private statusText!: Phaser.GameObjects.Text;
  private pager!: LobbyPager;
  private createButton!: Button;
  private codeButton!: Button;
  private offlineNotice!: LobbyOfflineNotice;
  private page = 0;

  constructor() {
    super('LifeLobby');
  }

  create(): void {
    lifePresence.enter();
    this.rooms = null;
    this.friends = new Set();
    this.uid = '';
    this.phase = 'connecting';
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
    addLifeHeading(this, 'へやをえらぶ');
    this.createButton = this.button(CREATE_Y, 'へやをつくる', CREATE_SHAPE, () => {
      this.notice = null;
      void this.flow.createRoom();
    });
    this.codeButton = this.button(CODE_Y, 'コードではいる', CODE_SHAPE, () => {
      void this.flow.enterCode();
    });
    this.button(MENU_Y, 'メニューへ', MENU_SHAPE, () => this.toMenu());
    this.offlineNotice = this.buildOfflineNotice();
    this.pager = new LobbyPager(this, sceneryTextStyle(TYPE.body), (delta) => {
      this.page += delta;
      this.render();
    });
    this.statusText = this.add
      .text(WIDTH / 2, STATUS_Y, '', sceneryTextStyle(TYPE.body))
      .setOrigin(0.5);
  }

  private buildOfflineNotice(): LobbyOfflineNotice {
    const message = this.add
      .text(WIDTH / 2, OFFLINE_Y, '', sceneryTextStyle(TYPE.label))
      .setOrigin(0.5);
    const retry = this.button(RETRY_Y, '', RETRY_SHAPE, () => this.connection.connect());
    return new LobbyOfflineNotice({
      message,
      retry,
      setRetryLive: (live) => setButtonLive(this, retry, RETRY_SHAPE, live),
    });
  }

  private button(y: number, text: string, shape: ButtonShape, onPress: () => void): Button {
    const { variant, width, height } = shape;
    const button = makeButton(this, WIDTH / 2, y, width, height, text, variant, TYPE.label);
    button.image.setInteractive({ useHandCursor: true }).on('pointerdown', onPress);
    addPressEffect(this, button);
    return button;
  }

  private listen(): void {
    this.connection.connect();
    const idleCheck = this.time.addEvent({
      delay: IDLE_RECHECK_MS,
      loop: true,
      callback: () => this.render(),
    });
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
      this.connection.stop();
      idleCheck.remove();
    });
  }

  private render(): void {
    if (this.leaving) return;
    for (const object of this.rowObjects) object.destroy();
    this.rowObjects = [];
    const controls = lobbyControls(this.phase);
    setButtonLive(this, this.createButton, CREATE_SHAPE, controls.joinLive);
    setButtonLive(this, this.codeButton, CODE_SHAPE, controls.joinLive);
    this.offlineNotice.show(controls.offlineNotice);
    const rooms = controls.joinLive ? (this.rooms ?? []) : [];
    const view = lobbyView(rooms, this.friends, this.uid, Date.now());
    const pages = lobbyPages(lobbyRows(view));
    this.page = pageWithin(this.page, pages.length);
    for (const placed of pages[this.page] ?? []) this.renderRow(placed);
    this.pager.show(this.page, pages.length);
    const empty = view.myRooms.length + view.friendRooms.length + view.openRooms.length === 0;
    this.statusText.setText(
      lobbyListStatus({
        loaded: this.rooms !== null,
        offline: !controls.joinLive,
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
        .text(WIDTH / 2 - ROW_WIDTH / 2, centre, row.text, sceneryTextStyle(TYPE.body))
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
      .text(WIDTH / 2 - ROW_WIDTH / 2 + 22, centre, row.roomId, {
        ...TEXT_STYLE,
        fontSize: px(TYPE.label),
      })
      .setOrigin(0, 0.5);
    const detail = this.add
      .text(WIDTH / 2 + ROW_WIDTH / 2 - 22, centre, row.detail, {
        ...TEXT_STYLE,
        fontSize: px(TYPE.body),
        color: DIM_INK_CSS,
      })
      .setOrigin(1, 0.5);
    this.rowObjects.push(plate, code, detail);
  }

  private toMenu(): void {
    if (this.leaving) return;
    lifePresence.leave();
    this.go('Menu', {});
  }

  private go(scene: string, data: object): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.start(scene, data);
  }
}
