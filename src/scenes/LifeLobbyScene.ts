import Phaser from 'phaser';
import { defaultTab, type LobbyTabKey, lobbyTabs } from '../core/lobbyTabs';
import { lobbyView, type RoomSummary } from '../core/lobbyView';
import {
  createRoomOnline,
  currentUid,
  fetchFriendUids,
  lifePresence,
  watchLobby,
} from '../firebase';
import { LobbyConnection, type LobbyPhase } from '../ui/life/lobbyConnection';
import { LobbyFlow } from '../ui/life/lobbyFlow';
import { LOBBY_LAYOUT, LOBBY_SHEET_TOP } from '../ui/life/lobbyLayout';
import { LobbyList } from '../ui/life/lobbyList';
import { LobbyOfflineNotice } from '../ui/life/lobbyOfflineNotice';
import { lobbyControls, lobbyListStatus } from '../ui/life/lobbyRows';
import { drawBackdrop } from '../ui/lifeBackdrop';
import { ensureLifeTextures } from '../ui/lifeTextures';
import { promptName } from '../ui/nameInput';
import { SceneVisit } from '../ui/sceneVisit';
import { addBackLink, addButton, addHeading, type SheetButton } from '../ui/sheet/controls';
import { buildSheet, type Sheet } from '../ui/sheet/sheet';
import { SURFACES } from '../ui/sheet/surface';
import { addTabs, type SheetTabs } from '../ui/sheet/tabs';
import { repaintWhenLoaded, sheetText } from '../ui/sheet/text';
import { TYPE } from '../ui/typeScale';

const { backY, headingY, tabsY, tabsHeight, listTop, createY, codeY } = LOBBY_LAYOUT;
const OFFLINE_Y = listTop + 24;
const RETRY_Y = OFFLINE_Y + 36;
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
  private sheet!: Sheet;
  private tabs!: SheetTabs;
  private list!: LobbyList;
  private createButton!: SheetButton;
  private codeButton!: SheetButton;
  private offlineNotice!: LobbyOfflineNotice;
  private picked: LobbyTabKey | null = null;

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
    this.picked = null;
    this.visit.begin();

    ensureLifeTextures(this);
    drawBackdrop(this, 0);
    this.sheet = buildSheet(this, LOBBY_SHEET_TOP, 'paper');
    this.buildChrome();
    this.render();
    this.listen();
  }

  private buildChrome(): void {
    const sheet = this.sheet;
    this.repaint([
      addBackLink(this, sheet, backY, 'メニュー', () => this.toMenu()).label,
      addHeading(this, sheet, headingY, '人生ゲーム：へやをえらぶ'),
    ]);
    this.tabs = addTabs(this, sheet, {
      y: tabsY,
      height: tabsHeight,
      count: 3,
      onPick: (index) => this.pick(index),
    });
    this.list = new LobbyList(
      this,
      sheet,
      (roomId) => this.go('LifeRoom', { roomId }),
      (texts) => this.repaint(texts),
    );
    this.createButton = addButton(this, sheet, {
      y: createY,
      label: 'へやをつくる',
      kind: 'primary',
      onTap: () => {
        this.notice = null;
        void this.flow.createRoom();
      },
    });
    this.codeButton = addButton(this, sheet, {
      y: codeY,
      label: 'コードではいる',
      kind: 'secondary',
      onTap: () => void this.flow.enterCode(),
    });
    this.repaint([this.createButton.label, this.codeButton.label]);
    this.offlineNotice = this.buildOfflineNotice();
  }

  private buildOfflineNotice(): LobbyOfflineNotice {
    const sheet = this.sheet;
    const middle = (sheet.frame.left + sheet.frame.right) / 2;
    const message = sheetText(this, middle, OFFLINE_Y, '', TYPE.label, SURFACES.paper.ink);
    const box: Sheet = { ...sheet, container: this.add.container(0, 0) };
    sheet.container.add([message.setOrigin(0.5, 0), box.container]);
    const retry = addButton(this, box, {
      y: RETRY_Y,
      label: '',
      kind: 'primary',
      onTap: () => this.connection.connect(),
    });
    this.repaint([message, retry.label]);
    return new LobbyOfflineNotice({
      message,
      retry: { image: box.container, label: retry.label },
      setRetryLive: retry.setLive,
    });
  }

  private pick(index: number): void {
    this.picked = (['mine', 'friends', 'open'] as const)[index];
    this.list.rewind();
    this.render();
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
    const controls = lobbyControls(this.phase);
    this.createButton.setLive(controls.joinLive);
    this.codeButton.setLive(controls.joinLive);
    this.offlineNotice.show(controls.offlineNotice);
    const rooms: RoomSummary[] = controls.joinLive ? (this.rooms ?? []) : [];
    const tabs = lobbyTabs(lobbyView(rooms, this.friends, this.uid, Date.now()));
    const chosen = this.picked ?? defaultTab(tabs);
    const selected = tabs.findIndex((tab) => tab.tab === chosen);
    const tab = tabs[selected];
    this.tabs.show(
      tabs.map((entry) => entry.label),
      selected,
    );
    this.list.show(
      tab.rooms,
      lobbyListStatus({
        loaded: this.rooms !== null,
        offline: !controls.joinLive,
        empty: tab.rooms.length === 0 ? tab.empty : null,
        notice: this.notice,
        creating: this.creating,
      }),
    );
    this.repaint(this.tabs.texts);
  }

  private repaint(texts: Phaser.GameObjects.Text[]): void {
    const token = this.visit.token();
    repaintWhenLoaded(texts, () => token.live() && !this.leaving);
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
