import type { HostedRoom } from '@aoharu/life-core';
import Phaser from 'phaser';

import { LAND, RESULT_FANFARE } from '../audio/lifeSfx';
import { stopBgm, stopSfx } from '../audio/player';
import { saveBest } from '../core/highScore';
import { currentUid, lifePresence, roomBackendFor } from '../firebase';
import { identifiedBackend } from '../net/identifiedBackend';
import { createRoomSession, type RoomSession } from '../net/roomSession';
import { buildBoard } from '../ui/life/board/board';
import { Tumble } from '../ui/life/controls/tumble';
import { buildTurnControls } from '../ui/life/controls/turnControls';
import { ICON_TEXTURE_SIZE, LifeDie } from '../ui/life/die';
import { LifeFx } from '../ui/life/fx';
import { phaserFxPainter } from '../ui/life/fxPainter';
import { buildHeader } from '../ui/life/hud/header';
import { buildStatCard } from '../ui/life/hud/statCard';
import { LifeAudio } from '../ui/life/lifeAudio';
import { SIGNING_IN_TEXT } from '../ui/life/lobbySeat';
import { buildEventPanel } from '../ui/life/panels/event';
import { buildExamPanel } from '../ui/life/panels/exam';
import { buildHandPanel } from '../ui/life/panels/hand';
import { handView } from '../ui/life/panels/handView';
import { buildJobPanel } from '../ui/life/panels/job';
import { PausePanel } from '../ui/life/panels/pause';
import { buildResultPanel } from '../ui/life/panels/result';
import { StatusPanel } from '../ui/life/panels/status';
import { liveParticleCount } from '../ui/life/particles';
import { examSplash } from '../ui/life/playback/examSplash';
import { TurnPlayback } from '../ui/life/playback/turnPlayback';
import { TurnSplash } from '../ui/life/playback/turnSplash';
import { resetShown } from '../ui/life/resetGate';
import { roomRouteOf } from '../ui/life/roomRoute';
import { leaveBoard } from '../ui/life/table/boardExit';
import { EventReveal } from '../ui/life/table/eventReveal';
import { createTable, type LifeTable, seatOf } from '../ui/life/table/lifeTable';
import { PanelDeck } from '../ui/life/table/panelDeck';
import { playbackHost } from '../ui/life/table/playbackHost';
import { RoomFeed } from '../ui/life/table/roomFeed';
import { TableButtons } from '../ui/life/table/tableButtons';
import { TableScreen } from '../ui/life/table/tableScreen';
import { TurnActions } from '../ui/life/table/turnActions';
import { ensureLifeTextures } from '../ui/lifeTextures';
import { LIFE_ICON_FILES } from '../ui/lifeTheme';
import { reducedMotionReader } from '../ui/reducedMotion';
import { sceneClock } from '../ui/sceneClock';

const STALL_TICK = 1000;

interface Late {
  actions(): TurnActions;
  deck(): PanelDeck;
  leave(scene: string): void;
  mayReset(): boolean;
}

function buildControls(
  scene: Phaser.Scene,
  table: LifeTable,
  audio: LifeAudio,
  late: Late,
  reducedMotion: () => boolean,
) {
  const board = buildBoard(scene, (player) => seatOf(table, player), reducedMotion);
  board.paint(0);
  const header = buildHeader(scene);
  const { statCard, statusButton } = buildStatCard(scene, () => late.deck().setStatusActive(true));
  const tumble = new Tumble(new LifeDie(scene, (tones) => audio.cue(tones)), scene.time);
  const { spin, cards, rest } = buildTurnControls(scene, {
    spin: () => late.actions().spinPressed(),
    cards: () => late.actions().cardsPressed(),
    rest: () => late.actions().restPressed(),
  });
  return { board, header, statCard, statusButton, tumble, spin, cards, rest };
}

function buildPanels(
  scene: Phaser.Scene,
  table: LifeTable,
  audio: LifeAudio,
  late: Late,
  reducedMotion: () => boolean,
) {
  const event = buildEventPanel(scene, () => late.actions().advanceEvent());
  const result = buildResultPanel(scene, {
    reset: () => late.actions().reset(),
    menu: () => late.leave('Menu'),
    cue: (winner) => audio.cue(winner ? RESULT_FANFARE : LAND),
    reducedMotion,
  });
  const status = new StatusPanel(scene, () => late.deck().setStatusActive(false));
  const job = buildJobPanel(scene, (choice) => late.actions().jobPressed(choice));
  const exam = buildExamPanel(scene, () => late.actions().examPressed());
  const hand = buildHandPanel(
    scene,
    (mode) => handView(mode, table.state, (player) => seatOf(table, player)),
    {
      play: (move) => late.actions().playCard(move),
      buy: () => late.actions().buyCard(),
      close: () => late.deck().setHandActive(false),
    },
  );
  const pause = new PausePanel(scene, {
    open: () => late.deck().setPauseActive(true),
    menu: () => late.leave('Menu'),
    reset: () => late.actions().reset(),
    mayReset: () => late.mayReset(),
    close: () => late.deck().setPauseActive(false),
  });
  return { event, result, status, job, exam, hand, pause };
}

type Controls = ReturnType<typeof buildControls>;
type Panels = ReturnType<typeof buildPanels>;

export class LifeScene extends Phaser.Scene {
  private table: LifeTable = createTable();
  private hosted: HostedRoom | null = null;
  private generation = 0;
  private roomId = '';
  private deck!: PanelDeck;
  private session!: RoomSession;
  private actions!: TurnActions;
  private feed!: RoomFeed;
  private readonly reducedMotion = reducedMotionReader(window);

  constructor() {
    super('Life');
  }

  init(data: object): void {
    this.roomId = roomRouteOf(data).roomId;
  }

  preload(): void {
    for (const [key, file] of Object.entries(LIFE_ICON_FILES)) {
      if (!this.textures.exists(key)) {
        this.load.svg(key, file, { width: ICON_TEXTURE_SIZE, height: ICON_TEXTURE_SIZE });
      }
    }
  }

  create(): void {
    lifePresence.enter();
    const table = createTable();
    this.table = table;
    this.hosted = null;
    this.generation += 1;
    const audio = new LifeAudio(table);
    const late: Late = {
      actions: () => this.actions,
      deck: () => this.deck,
      leave: (scene) => this.leaveTo(scene),
      mayReset: () => resetShown(this.hosted, table.clientId, Date.now()),
    };

    ensureLifeTextures(this);
    const controls = buildControls(this, table, audio, late, this.reducedMotion);
    const panels = buildPanels(this, table, audio, late, this.reducedMotion);
    const buttons = new TableButtons(table, { ...panels, ...controls });
    this.deck = new PanelDeck(table, { ...panels, ...controls, buttons, audio });
    buttons.setSpinMode('disabled');

    controls.header.notice(SIGNING_IN_TEXT);
    const session = this.openSession(table);
    this.session = session;
    const screen = this.wire(table, audio, controls, panels, buttons, session);
    this.listen(table, audio, screen, session);
  }

  private openSession(table: LifeTable): RoomSession {
    const rooms = identifiedBackend(roomBackendFor(this.roomId), currentUid, (uid) => {
      table.clientId = uid;
    });
    return createRoomSession(rooms, sceneClock(this.time), {
      onRoom: (room, moved) => {
        this.hosted = room;
        this.feed.onRoom(room, moved);
      },
      onError: () => this.feed.onError(),
      onResync: () => this.feed.onResync(),
    });
  }

  private wire(
    table: LifeTable,
    audio: LifeAudio,
    controls: Controls,
    panels: Panels,
    buttons: TableButtons,
    session: RoomSession,
  ): TableScreen {
    const { deck } = this;
    const generation = this.generation;
    const reveal = new EventReveal(table, panels.event);
    const shared = { ...panels, ...controls, buttons, deck, reveal, audio };
    this.actions = new TurnActions(table, { ...shared, session });
    const screen = new TableScreen(table, {
      ...shared,
      session,
      saveBest: (total) => saveBest(this.scene.key, total),
    });
    const fx = new LifeFx(this, phaserFxPainter(this), panels.event, () =>
      liveParticleCount(this.children.list),
    );
    const motion = { reduced: this.reducedMotion };
    const host = playbackHost(table, { ...shared, screen, fx, motion });
    const splash = new TurnSplash(this, host, (verdict) => examSplash(this, verdict));
    this.feed = new RoomFeed(table, {
      ...shared,
      screen,
      playback: new TurnPlayback(this, host, splash),
      toLobby: () => this.scene.start('LifeRoom', { roomId: this.roomId }),
      current: () => generation === this.generation,
    });
    return screen;
  }

  private listen(
    table: LifeTable,
    audio: LifeAudio,
    screen: TableScreen,
    session: RoomSession,
  ): void {
    this.input.on('pointerdown', () => audio.unlock(table.state?.stage ?? 0));
    const stallTicker = this.time.addEvent({
      delay: STALL_TICK,
      loop: true,
      callback: () => screen.refreshStall(),
    });
    this.events.once('shutdown', () => {
      session.dispose();
      stallTicker.remove();
      stopBgm();
      stopSfx();
    });
  }

  private leaveTo(scene: string): void {
    leaveBoard(this.table, this.hosted, this.session, () => {
      lifePresence.leave();
      this.scene.start(scene);
    });
  }
}
