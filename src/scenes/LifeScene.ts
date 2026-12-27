import Phaser from 'phaser';

import {
  CARD,
  EXAM_FAIL,
  EXAM_PASS,
  GOAL_FANFARE,
  HOP,
  LAND,
  PAYDAY,
  RESULT_FANFARE,
  SHIELD,
  TIER_STINGER,
} from '../audio/lifeSfx';
import { lifeBgmLoop, lifeThemeForStage } from '../audio/music';
import { audioReady, playSfx, startBgm, stopBgm, stopSfx, unlockAudio } from '../audio/player';
import type { ToneSpec } from '../audio/sfx';
import { saveBest } from '../core/highScore';
import { GOAL_INDEX, REST_STRESS_MIN, STAGE_NAMES, STAGES } from '../core/life/board';
import { cardById, handOf } from '../core/life/cards';
import {
  examBarLine,
  examBarText,
  examRollText,
  FAILED_TEXT,
  PASSED_TEXT,
} from '../core/life/exam';
import { BECAME_SUFFIX, jobById } from '../core/life/jobs';
import {
  applyAdvance,
  applyBuy,
  applyChoose,
  applyExam,
  applyPlay,
  applyRest,
  applySpin,
  canAdvance,
  canRestNow,
  canUseCards,
  createRoom,
  isMyTurn,
  isRenderable,
  mustChooseJob,
  mustExamNow,
  playerIndexOf,
  type Room,
  resetRoom,
  seatOfPlayer,
} from '../core/life/room';
import { type LifeState, revealStep, rollRoulette, type TurnLog } from '../core/life/state';
import { STAT_LABELS } from '../core/life/stats';
import { currentUid, roomBackend } from '../firebase';
import { identifiedBackend } from '../net/identifiedBackend';
import { createRoomSession, type RoomSession } from '../net/roomSession';
import { ensureGlyphs, repaintText } from '../ui/fontReady';
import { buildBoard, type PhaserBoard } from '../ui/life/board/board';
import { ICON_TEXTURE_SIZE, LifeDie } from '../ui/life/die';
import { buildHeader, type Header } from '../ui/life/hud/header';
import { stageTitle, statCardView, turnBanner } from '../ui/life/hud/hudView';
import { buildStatCard, type StatCard } from '../ui/life/hud/statCard';
import {
  CARDS_BUTTON_X,
  REST_BUTTON_X,
  SMALL_BUTTON_WIDTH,
  SPIN_BUTTON_WIDTH,
  SPIN_BUTTON_X,
  SPIN_BUTTON_Y,
  TURN_BUTTON_HEIGHT,
} from '../ui/life/layout';
import { SIGNING_IN_TEXT } from '../ui/life/lobbySeat';
import { DIM, TEXT_STYLE } from '../ui/life/panelStyle';
import { buildEventPanel, type EventPanel } from '../ui/life/panels/event';
import { buildExamPanel, type ExamPanel } from '../ui/life/panels/exam';
import { buildHandPanel, type HandPanel } from '../ui/life/panels/hand';
import { handView } from '../ui/life/panels/handView';
import { buildJobPanel, type JobPanel, jobChoices } from '../ui/life/panels/job';
import { PausePanel } from '../ui/life/panels/pause';
import { buildResultPanel, type ResultPanel } from '../ui/life/panels/result';
import { resultLines, totalOf } from '../ui/life/panels/resultView';
import { StatusPanel, statusRows } from '../ui/life/panels/status';
import { starBurst } from '../ui/life/particles';
import {
  holdSplash,
  SPLASH_DEPTH,
  SPLASH_X,
  SPLASH_Y,
  type SplashTarget,
  splashText,
} from '../ui/life/splash';
import { turnPlan } from '../ui/life/turnPlan';
import { walkPath, walkToken } from '../ui/life/walk';
import {
  ACCENT_CSS,
  addPressEffect,
  BUTTON_LABEL_CSS,
  buttonTexture,
  DIM_FLOAT_CSS,
  FLOAT_STROKE_CSS,
  floatStrokeWidth,
  makeButton,
} from '../ui/lifeChrome';
import { canThrow, type SpinMode, spinControl } from '../ui/lifeDice';
import {
  boardButtons,
  dealtTier,
  eventCue,
  eventPanel,
  luckDowngraded,
  signed,
  type TapPhase,
} from '../ui/lifeEvent';
import { tileAngle, tileCenter, tokenCenter } from '../ui/lifeLayout';
import { tableStalled } from '../ui/lifeStall';
import { ensureLifeTextures } from '../ui/lifeTextures';
import { LIFE_ICON_FILES } from '../ui/lifeTheme';
import { PLAYER_TEXT_CSS } from '../ui/playerColors';
import { sceneClock } from '../ui/sceneClock';

const STALL_TICK = 1000;
const STAGE_RETURN_DURATION = 300;
const SHIELD_SPLASH = 'おまもりはつどう';
const CARD_DRAWN_PREFIX = 'カードをひいた\n';
const HAND_FULL_SPLASH = 'てもちがいっぱい';
const CARD_USED_SUFFIX = 'をつかった';
const CARD_TARGET_ARROW = '→ ';
const PAID_SPLASH_SUFFIX = 'に\nきゅうりょう';
const REST_SPLASH_SUFFIX = 'はひとやすみ';

export class LifeScene extends Phaser.Scene {
  private room: Room = createRoom();
  private clientId = '';
  private session!: RoomSession;
  private state: LifeState | null = null;
  private pending: LifeState[] = [];
  private animating = false;
  private rendered = false;
  private halted = false;
  private leaving = false;
  private generation = 0;

  private bgmWanted = true;
  private bgmTheme = -1;

  private board!: PhaserBoard;
  private header!: Header;
  private statCard!: StatCard;
  private die!: LifeDie;
  private stalled = false;
  private stallTicker: Phaser.Time.TimerEvent | null = null;

  private tumbling = false;
  private tumbleArmedAt = 0;
  private spinButton!: Phaser.GameObjects.Image;
  private spinLabel!: Phaser.GameObjects.Text;

  private pause!: PausePanel;

  private event!: EventPanel;

  private status!: StatusPanel;
  private statusButton!: Phaser.GameObjects.Image;

  private cardsButton!: Phaser.GameObjects.Image;
  private cardsLabel!: Phaser.GameObjects.Text;
  private cardsCount!: Phaser.GameObjects.Text;

  private restButton!: Phaser.GameObjects.Image;
  private restLabel!: Phaser.GameObjects.Text;

  private hand!: HandPanel;

  private job!: JobPanel;
  private exam!: ExamPanel;

  private result!: ResultPanel;

  constructor() {
    super('Life');
  }

  preload(): void {
    for (const [key, file] of Object.entries(LIFE_ICON_FILES)) {
      if (!this.textures.exists(key)) {
        this.load.svg(key, file, { width: ICON_TEXTURE_SIZE, height: ICON_TEXTURE_SIZE });
      }
    }
  }

  create(): void {
    this.clientId = '';
    this.room = createRoom();
    this.state = null;
    this.pending = [];
    this.animating = false;
    this.rendered = false;
    this.halted = false;
    this.leaving = false;
    this.tumbling = false;
    this.stalled = false;
    this.stallTicker = null;
    this.bgmWanted = true;
    this.bgmTheme = -1;
    this.generation += 1;

    ensureLifeTextures(this);
    this.board = buildBoard(this, (player) => seatOfPlayer(this.room, player) ?? player);
    this.board.paint(0);
    this.header = buildHeader(this);
    const hud = buildStatCard(this, () => this.setStatusActive(true));
    this.statCard = hud.statCard;
    this.statusButton = hud.statusButton;

    this.die = new LifeDie(this, (tones) => this.cue(tones));

    const spin = makeButton(
      this,
      SPIN_BUTTON_X,
      SPIN_BUTTON_Y,
      SPIN_BUTTON_WIDTH,
      TURN_BUTTON_HEIGHT,
      'サイコロを振る',
      'primary',
      18,
    );
    this.spinButton = spin.image.on('pointerdown', () => this.onSpinPressed());
    this.spinLabel = spin.label;

    const cards = makeButton(
      this,
      CARDS_BUTTON_X,
      SPIN_BUTTON_Y,
      SMALL_BUTTON_WIDTH,
      TURN_BUTTON_HEIGHT,
      'カード',
      'ghost',
      16,
    );
    this.cardsButton = cards.image.setVisible(false).on('pointerdown', () => this.onCardsPressed());
    this.cardsLabel = cards.label.setY(SPIN_BUTTON_Y - 12).setVisible(false);
    this.cardsCount = this.add
      .text(CARDS_BUTTON_X, SPIN_BUTTON_Y + 14, '', {
        ...TEXT_STYLE,
        fontSize: '12px',
        color: DIM,
      })
      .setOrigin(0.5)
      .setVisible(false);
    addPressEffect(this, cards);

    const breather = makeButton(
      this,
      REST_BUTTON_X,
      SPIN_BUTTON_Y,
      SMALL_BUTTON_WIDTH,
      TURN_BUTTON_HEIGHT,
      'やすむ',
      'rest',
      16,
    );
    this.restButton = breather.image
      .setVisible(false)
      .on('pointerdown', () => this.onRestPressed());
    this.restLabel = breather.label.setVisible(false);
    addPressEffect(this, breather);

    this.event = buildEventPanel(this, () => this.advanceEvent());
    this.result = buildResultPanel(this, {
      reset: () => this.commitReset(),
      menu: () => {
        this.leaving = true;
        this.scene.start('Menu');
      },
      cue: (winner) => this.cue(winner ? RESULT_FANFARE : LAND),
    });
    this.status = new StatusPanel(this, () => this.setStatusActive(false));
    this.job = buildJobPanel(this, (job) => this.onJobPressed(job));
    this.exam = buildExamPanel(this, () => this.onExamPressed());
    this.hand = buildHandPanel(
      this,
      (mode) => handView(mode, this.state, (player) => seatOfPlayer(this.room, player) ?? player),
      {
        play: (move) => this.commitCard(applyPlay(this.room, move)),
        buy: () => this.commitCard(applyBuy(this.room, Math.random())),
        close: () => this.setHandActive(false),
      },
    );
    this.pause = new PausePanel(this, {
      open: () => this.setPauseActive(true),
      menu: () => {
        this.leaving = true;
        this.scene.start('Menu');
      },
      reset: () => this.commitReset(),
      close: () => this.setPauseActive(false),
    });
    this.setSpinMode('disabled');

    this.header.notice(SIGNING_IN_TEXT);
    const rooms = identifiedBackend(roomBackend, currentUid, (uid) => {
      this.clientId = uid;
    });
    this.session = createRoomSession(rooms, sceneClock(this.time), {
      onRoom: (room, moved) => this.onRoom(room, moved),
      onError: () => this.onError(),
    });
    this.input.on('pointerdown', () => this.onPointerDown());

    this.stallTicker = this.time.addEvent({
      delay: STALL_TICK,
      loop: true,
      callback: () => this.refreshStall(),
    });

    this.events.once('shutdown', () => {
      this.session.dispose();
      this.stallTicker?.remove();
      this.stallTicker = null;
      stopBgm();
      stopSfx();
    });
  }

  private cue(tones: ToneSpec[]): void {
    if (this.halted) return;
    playSfx(tones);
  }

  private onPointerDown(): void {
    unlockAudio();
    this.syncBgm(this.state?.stage ?? 0);
  }

  private syncBgm(stage: number): void {
    if (this.halted || !this.bgmWanted || !audioReady()) return;
    const theme = lifeThemeForStage(stage);
    if (theme === this.bgmTheme) return;
    this.bgmTheme = theme;
    stopBgm();
    startBgm(lifeBgmLoop(stage));
  }

  private hushAudio(): void {
    stopSfx();
    this.bgmTheme = -1;
    stopBgm();
  }

  private silenceBgm(): void {
    this.bgmWanted = false;
    this.bgmTheme = -1;
    stopBgm();
  }

  private onRoom(room: Room | null, moved: boolean): void {
    if (this.leaving) return;

    if (room === null || room.phase === 'lobby') {
      this.leaving = true;
      this.scene.start('LifeLobby');
      return;
    }

    this.room = room;

    if (moved && this.stalled) {
      this.stalled = false;
      if (this.state !== null) this.renderTurn();
    }

    if (!isRenderable(room)) {
      this.showRoomError();
      return;
    }
    const recovered = this.halted;
    this.halted = false;
    const state = room.state as LifeState;

    if (recovered) this.syncBgm(state.stage);

    const generation = this.generation;
    void ensureGlyphs(state.players.map((p) => p.name).join('')).then(() => {
      if (generation !== this.generation || this.leaving || this.halted) return;
      this.renderTurn();
      if (this.status.panel.visible) this.renderStatus();
      if (this.result.panel.visible) this.showResult();
      const log = this.state?.last;
      if (this.event.panel.visible && this.state !== null && log != null) {
        this.showEventOwner(this.state, log.player);
      }
    });

    if (!this.rendered) {
      this.rendered = true;
      this.renderAll(state);
      return;
    }

    this.pending.push(state);
    this.drain();
  }

  private showRoomError(): void {
    this.halted = true;
    this.pending = [];
    this.setEventActive(false);
    this.setResultActive(false);
    this.setJobActive(false);
    this.setExamActive(false);
    this.setHandActive(false);
    this.header.notice('エラー');
    this.cancelTumble();
    this.setSpinMode('disabled');
    this.hushAudio();
  }

  private onError(): void {
    this.halted = true;
    this.pending = [];
    this.setEventActive(false);
    this.setJobActive(false);
    this.setExamActive(false);
    this.setHandActive(false);
    this.header.notice('せつぞくできません');
    this.cancelTumble();
    this.setSpinMode('disabled');
    this.hushAudio();
  }

  private drain(): void {
    if (this.animating || this.halted) return;

    const next = this.pending.shift();
    if (next === undefined) return;

    this.animating = true;
    this.playTurn(next, () => {
      this.animating = false;
      this.drain();
      this.refreshSpin();
      this.refreshJobChoice();
      this.refreshExam();
      this.refreshBoardButtons();
    });
  }

  private playTurn(state: LifeState, done: () => void): void {
    const log = state.last;
    if (log === null) {
      this.renderAll(state);
      done();
      return;
    }

    const plan = turnPlan(log, state.stage, this.state);
    switch (plan) {
      case 'final':
      case 'reveal':
        this.playStep(plan, log, state);
        done();
        return;
      case 'card':
        this.playCardUsed(log, state, done);
        return;
      case 'bought':
        this.playCardBought(log, state, done);
        return;
      case 'rest':
        this.playRested(log, state, done);
        return;
      case 'job':
        this.playJobChosen(log, state, done);
        return;
      case 'exam':
        this.playExamResult(log, state, done);
        return;
      case 'walk':
        this.playWalk(log, state, done);
    }
  }

  private playStep(plan: 'final' | 'reveal', log: TurnLog, state: LifeState): void {
    this.state = state;
    if (plan === 'final') {
      this.setEventActive(false);
      this.finishTurn();
      return;
    }
    this.event.showStats(state.players[log.player].stats, log.event ?? null);
    this.renderEventPanel(log);
    this.setEventActive(true);
  }

  private playWalk(log: TurnLog, state: LifeState, done: () => void): void {
    const walkStage = log.advancedFrom ?? state.stage;
    const stageStale = this.board.stage !== walkStage;
    if (stageStale) {
      this.board.paint(walkStage);
      this.header.showStage(STAGE_NAMES[walkStage]);
    }

    if (log.advancedFrom !== null) {
      state.players.forEach((_, index) => {
        const at = index === log.player ? log.from : GOAL_INDEX;
        const spot = tokenCenter(at, index);
        this.board.tokens[index].setPosition(spot.x, spot.y);
        if (index === this.myPlayerIndex()) this.showYouRing(at);
      });
    } else if (stageStale) {
      this.syncTokens(state);
      const start = tokenCenter(log.from, log.player);
      this.board.tokens[log.player].setPosition(start.x, start.y);
      if (log.player === this.myPlayerIndex()) this.showYouRing(log.from);
    }

    this.setSpinMode('disabled');
    this.throwDie(log.roll, () => {
      this.walk(log.player, log.from, log.to, () => this.reveal(log, state, done));
    });
  }

  private myPlayerIndex(): number | null {
    return playerIndexOf(this.room, this.clientId);
  }

  private syncTokens(state: LifeState): void {
    this.board.placeTokens(state, this.myPlayerIndex());
  }

  private showYouRing(square: number | null): void {
    this.board.showYouRing(square, this.myPlayerIndex());
  }

  private renderAll(state: LifeState): void {
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    this.cancelTumble();
    this.renderStats();
    this.renderTurn();

    const log = state.last;
    if (log !== null && log.event !== null && revealStep(log) < 2) {
      this.renderEventContent(log, state);
      this.setEventActive(true);
    } else {
      this.setEventActive(false);
    }

    if (state.finished) {
      this.showResult(false);
    } else {
      this.setResultActive(false);
      this.refreshSpin();
    }
    this.refreshJobChoice();
    this.refreshExam();
  }

  private renderStats(): void {
    const state = this.state;
    if (state === null) return;
    this.statCard.render(statCardView(state, this.myPlayerIndex()));
    if (this.status.panel.visible) this.renderStatus();
  }

  private renderStatus(): void {
    const state = this.state;
    if (state === null) return;
    this.status.render(statusRows(state, this.room, this.myPlayerIndex()));
  }

  private renderStage(state: LifeState): void {
    this.board.paint(state.stage);
    this.syncBgm(state.stage);
    this.header.showStage(stageTitle(state, this.myPlayerIndex()));
  }

  private waitingOn(state: LifeState): number {
    if (this.event.panel.visible && state.last !== null) return state.last.player;
    return state.turn;
  }

  private refreshStall(): void {
    const state = this.state;
    const next =
      state !== null &&
      tableStalled({
        quietFor: this.session.quietFor(),
        animating: this.animating,
        queued: this.pending.length,
        halted: this.halted,
        waitingOnOther: playerIndexOf(this.room, this.clientId) !== this.waitingOn(state),
      });

    if (next === this.stalled) return;
    this.stalled = next;
    if (this.halted) return;
    this.renderTurn();
  }

  private renderTurn(): void {
    const state = this.state;
    if (state === null) return;
    const banner = turnBanner({
      state,
      me: this.myPlayerIndex(),
      stalled: this.stalled,
      waitingOn: this.waitingOn(state),
    });
    this.header.showTurn(banner, seatOfPlayer(this.room, banner.portrait) ?? banner.portrait);
  }

  private commitOrRestore(next: Room, restore: () => void): void {
    this.session.commitOrRestore(next, this.room.version, () => {
      if (!this.halted && !this.leaving) restore();
    });
  }

  private takeTurn(): void {
    if (!isMyTurn(this.room, this.clientId)) return;
    this.setSpinMode('disabled');
    this.cardsButton.disableInteractive();
    this.restButton.disableInteractive();

    const roll = rollRoulette(Math.random);
    const draw = Math.random();
    this.commitOrRestore(applySpin(this.room, { type: 'spin', roll, draw }), () => {
      this.refreshSpin();
      this.refreshCardsButton();
      this.refreshRestButton();
    });
  }

  private onSpinPressed(): void {
    if (!this.tumbling) {
      this.startTumble();
      return;
    }
    if (!canThrow(this.tumbleArmedAt, this.time.now)) return;
    this.takeTurn();
  }

  private startTumble(): void {
    if (!isMyTurn(this.room, this.clientId)) return;
    this.tumbling = true;
    this.tumbleArmedAt = this.time.now;
    this.die.show();
    this.die.startTumble();
    this.setSpinMode('throw');
    this.refreshRestButton();
  }

  private cancelTumble(): void {
    if (!this.tumbling) return;
    this.tumbling = false;
    this.die.stopTumble();
    this.die.hide();
    this.refreshRestButton();
  }

  private throwDie(roll: number, done: () => void): void {
    this.tumbling = false;
    this.die.throw(roll, done);
  }

  private walk(player: number, from: number, to: number, done: () => void): void {
    const hooks = {
      hop: () => this.cue(HOP),
      reached: (at: number) => {
        if (player === this.myPlayerIndex()) this.showYouRing(at);
      },
      land: () => this.cue(LAND),
    };
    walkToken(this, this.board.tokens[player], walkPath(from, to, player), hooks, done);
  }

  private reveal(log: TurnLog, state: LifeState, done: () => void): void {
    this.state = state;
    if (log.advancedFrom !== null) {
      this.setEventActive(false);
      this.playStageAdvance(state, done);
      return;
    }
    this.syncTokens(state);

    if (log.paid !== undefined && log.paid > 0) {
      this.setEventActive(false);
      if (this.hand.panel.visible) this.setHandActive(false);
      if (this.status.panel.visible) this.setStatusActive(false);
      this.cue(PAYDAY);
      const name = state.players[log.player]?.name ?? '';
      this.holdSplash(
        `${name}${PAID_SPLASH_SUFFIX}\n${STAT_LABELS.money} ${signed(log.paid)}`,
        (halted) => {
          if (halted) {
            done();
            return;
          }
          this.revealLanding(log, state, done);
        },
      );
      return;
    }

    this.revealLanding(log, state, done);
  }

  private revealLanding(log: TurnLog, state: LifeState, done: () => void): void {
    if (log.shielded === true) {
      this.setEventActive(false);
      if (this.hand.panel.visible) this.setHandActive(false);
      if (this.status.panel.visible) this.setStatusActive(false);
      this.cue(SHIELD);
      this.playSplash(SHIELD_SPLASH, done);
      return;
    }

    if (log.bought != null) {
      const label = cardById(log.bought)?.label;
      if (label !== undefined) {
        this.setEventActive(false);
        if (this.hand.panel.visible) this.setHandActive(false);
        if (this.status.panel.visible) this.setStatusActive(false);
        this.cue(CARD);
        this.playSplash(`${CARD_DRAWN_PREFIX}${label}`, done);
        return;
      }
    }

    if (log.handFull === true) {
      this.setEventActive(false);
      if (this.hand.panel.visible) this.setHandActive(false);
      if (this.status.panel.visible) this.setStatusActive(false);
      this.cue(CARD);
      this.playSplash(HAND_FULL_SPLASH, done);
      return;
    }

    if (log.event === null) {
      this.setEventActive(false);
      this.finishTurn();
      done();
      return;
    }

    this.renderEventContent(log, state);

    if (revealStep(log) >= 2) {
      this.setEventActive(false);
      this.finishTurn();
      done();
      return;
    }

    this.setEventActive(true);
    const tier = dealtTier(log, STAGES[state.stage].board[log.to]);
    this.event.burst(tier);
    this.cue(eventCue(log, tier));
    done();
  }

  private renderEventContent(log: TurnLog, state: LifeState): void {
    const square = STAGES[state.stage].board[log.to];
    this.showEventOwner(state, log.player);
    this.event.showLanding({
      tier: dealtTier(log, square),
      stressNote: luckDowngraded(log, square),
      label: log.event?.label ?? '',
    });
    this.event.showStats(state.players[log.player].stats, log.event ?? null);
    this.renderEventPanel(log);
  }

  private showEventOwner(state: LifeState, player: number): void {
    const seat = seatOfPlayer(this.room, player) ?? player;
    this.event.showOwner(this.eventOwnerText(state, player), PLAYER_TEXT_CSS[seat]);
  }

  private renderEventPanel(log: TurnLog, phase: TapPhase = 'ready'): void {
    this.event.showPhase(eventPanel(revealStep(log), log.player === this.myPlayerIndex(), phase));
  }

  private playStageAdvance(state: LifeState, done: () => void): void {
    this.cue(GOAL_FANFARE);
    const splash = splashText(this, `${STAGE_NAMES[state.stage]}！`, { size: 40, depth: 0 });
    holdSplash(
      this,
      splash,
      () => this.halted,
      {
        cut: done,
        held: () => this.returnHome(state),
        faded: () => {
          this.syncTokens(state);
          this.finishTurn();
          done();
        },
      },
      STAGE_RETURN_DURATION,
    );
  }

  private returnHome(state: LifeState): void {
    this.renderStage(state);
    const home = tileCenter(0);
    this.board.ring.setRotation(tileAngle(0));
    this.tweens.add({
      targets: this.board.ring,
      x: home.x,
      y: home.y,
      duration: STAGE_RETURN_DURATION,
      ease: 'Sine.easeInOut',
    });
    state.players.forEach((_, index) => {
      const { x, y } = tokenCenter(0, index);
      this.tweens.add({
        targets: this.board.tokens[index],
        x,
        y,
        duration: STAGE_RETURN_DURATION,
        ease: 'Sine.easeInOut',
      });
    });
  }

  private playJobChosen(log: TurnLog, state: LifeState, done: () => void): void {
    this.setJobActive(false);
    this.setEventActive(false);
    if (this.hand.panel.visible) this.setHandActive(false);
    if (this.status.panel.visible) this.setStatusActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const player = state.players[log.player];
    const label = jobById(log.job)?.label ?? '';
    this.cue(TIER_STINGER.great);
    const text = `${player?.name ?? ''}は\n${label}${BECAME_SUFFIX}`;
    this.holdTurnSplash(splashText(this, text, { size: 30, depth: SPLASH_DEPTH }), done);
  }

  private holdTurnSplash(splash: SplashTarget, done: () => void): void {
    holdSplash(this, splash, () => this.halted, {
      cut: done,
      faded: () => {
        this.finishTurn();
        done();
      },
    });
  }

  private playSplash(text: string, done: () => void): void {
    this.holdSplash(text, (halted) => {
      if (!halted) this.finishTurn();
      done();
    });
  }

  private holdSplash(text: string, resume: (halted: boolean) => void): void {
    holdSplash(this, splashText(this, text, { size: 28, depth: SPLASH_DEPTH }), () => this.halted, {
      cut: () => resume(true),
      faded: () => resume(this.halted),
    });
  }

  private playCardUsed(log: TurnLog, state: LifeState, done: () => void): void {
    this.setEventActive(false);
    if (this.hand.panel.visible) this.setHandActive(false);
    if (this.status.panel.visible) this.setStatusActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const player = state.players[log.player];
    const label = cardById(log.card?.id)?.label ?? '';
    const target = log.card?.target;
    const victim = target != null ? state.players[target] : undefined;
    const aimed = victim === undefined ? '' : `\n${CARD_TARGET_ARROW}${victim.name}`;

    this.cue(CARD);
    this.playSplash(`${player?.name ?? ''}が\n${label}${CARD_USED_SUFFIX}${aimed}`, done);
  }

  private playRested(log: TurnLog, state: LifeState, done: () => void): void {
    this.setEventActive(false);
    if (this.hand.panel.visible) this.setHandActive(false);
    if (this.status.panel.visible) this.setStatusActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const player = state.players[log.player];
    const shed = log.rest?.stress ?? 0;
    this.playSplash(
      `${player?.name ?? ''}${REST_SPLASH_SUFFIX}\n${STAT_LABELS.stress} ${signed(-shed)}`,
      done,
    );
  }

  private playCardBought(log: TurnLog, state: LifeState, done: () => void): void {
    this.setEventActive(false);
    if (this.hand.panel.visible) this.setHandActive(false);
    if (log.player === this.myPlayerIndex()) this.cue(CARD);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);
    this.finishTurn();
    done();
  }

  private playExamResult(log: TurnLog, state: LifeState, done: () => void): void {
    this.setExamActive(false);
    this.setEventActive(false);
    if (this.hand.panel.visible) this.setHandActive(false);
    if (this.status.panel.visible) this.setStatusActive(false);
    this.state = state;
    this.renderStage(state);
    this.syncTokens(state);

    const exam = log.exam;
    if (exam === undefined) {
      this.finishTurn();
      done();
      return;
    }

    this.throwDie(exam.roll, () => {
      if (this.halted) {
        done();
        return;
      }

      this.cue(exam.passed ? EXAM_PASS : EXAM_FAIL);
      const verdict = this.add
        .text(0, -22, exam.passed ? PASSED_TEXT : FAILED_TEXT, {
          ...TEXT_STYLE,
          fontSize: '38px',
          color: exam.passed ? ACCENT_CSS : DIM_FLOAT_CSS,
          stroke: FLOAT_STROKE_CSS,
          strokeThickness: floatStrokeWidth(38),
          align: 'center',
        })
        .setOrigin(0.5);
      const detail = this.add
        .text(0, 26, `${examBarLine(exam.required)}\n${examRollText(exam.roll)}`, {
          ...TEXT_STYLE,
          fontSize: '18px',
          color: DIM_FLOAT_CSS,
          stroke: FLOAT_STROKE_CSS,
          strokeThickness: floatStrokeWidth(18),
          align: 'center',
        })
        .setOrigin(0.5)
        .setLineSpacing(4);
      const splash = this.add
        .container(SPLASH_X, SPLASH_Y, [verdict, detail])
        .setAlpha(0)
        .setDepth(SPLASH_DEPTH);

      if (exam.passed) {
        const burst = starBurst(this, 0, -20);
        splash.add(burst);
        burst.explode(26);
      }
      this.holdTurnSplash(splash, done);
    });
  }

  private eventOwnerText(state: LifeState, player: number): string {
    if (player === this.myPlayerIndex()) return 'あなたのイベント';
    return `${state.players[player].name} のイベント`;
  }

  private advanceEvent(): void {
    if (this.halted) return;
    if (!canAdvance(this.room, this.clientId)) return;
    const log = this.state?.last;
    if (log != null) this.renderEventPanel(log, 'waiting');
    else this.event.disarmNext();

    this.commitOrRestore(applyAdvance(this.room), () => this.rearmNextButton());
  }

  private rearmNextButton(): void {
    if (!this.event.panel.visible) return;

    const log = this.state?.last;
    if (log != null) this.renderEventPanel(log, 'retry');
  }

  private finishTurn(): void {
    if (this.halted) return;

    this.renderStats();
    this.renderTurn();

    if (this.state?.finished) {
      this.showResult();
      return;
    }
    if (this.state !== null) this.renderStage(this.state);
    this.refreshSpin();
    this.refreshJobChoice();
    this.refreshExam();
  }

  private showResult(celebrate = true): void {
    const state = this.state;
    if (state === null) return;

    const mine = this.myPlayerIndex();
    const lines = resultLines(state, mine, (player) => seatOfPlayer(this.room, player) ?? player);
    const opening = !this.result.panel.visible;
    this.result.render(
      lines,
      mine === null ? '' : `ベスト ${saveBest(this.scene.key, totalOf(lines))}`,
    );
    this.setResultActive(true);
    if (celebrate && opening) this.result.celebrate(lines);
  }

  private refreshSpin(): void {
    if (
      this.halted ||
      this.event.panel.visible ||
      this.result.panel.visible ||
      this.status.panel.visible ||
      this.job.panel.visible ||
      this.exam.panel.visible ||
      this.hand.panel.visible ||
      this.pause.panel.visible
    ) {
      this.cancelTumble();
      this.setSpinMode('disabled');
      return;
    }
    if (!isMyTurn(this.room, this.clientId) || this.pending.length > 0) {
      this.cancelTumble();
      this.setSpinMode('disabled');
      return;
    }
    if (this.animating) {
      this.setSpinMode('disabled');
      return;
    }
    this.setSpinMode(this.tumbling ? 'throw' : 'roll');
  }

  private setSpinMode(mode: SpinMode): void {
    const control = spinControl(mode);
    this.spinButton.setTexture(
      buttonTexture(this, control.style, SPIN_BUTTON_WIDTH, TURN_BUTTON_HEIGHT),
    );
    this.spinLabel.setColor(BUTTON_LABEL_CSS[control.style]);
    repaintText(this.spinLabel, control.label);
    this.tweens.killTweensOf([this.spinButton, this.spinLabel]);
    this.spinButton.setScale(1);
    this.spinLabel.setScale(1);
    if (control.enabled) {
      this.spinButton.setInteractive({ useHandCursor: true });
      this.tweens.add({
        targets: [this.spinButton, this.spinLabel],
        scale: 1.04,
        duration: 460,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      this.spinButton.disableInteractive();
    }
  }

  private renderJobChoice(): void {
    const state = this.state;
    const mine = this.myPlayerIndex();
    if (state === null || mine === null || mine >= state.players.length) return;

    this.job.render(jobChoices(state.players[mine]));
  }

  private setJobActive(active: boolean): void {
    if (active) this.renderJobChoice();
    this.job.setActive(active);
    this.closeCoveredStatus(active);
    this.closeCoveredPause(active);
    this.refreshSpin();
    this.refreshBoardButtons();
  }

  private refreshJobChoice(): void {
    const open =
      !this.halted &&
      !this.animating &&
      this.pending.length === 0 &&
      !this.event.panel.visible &&
      !this.result.panel.visible &&
      !this.exam.panel.visible &&
      !this.hand.panel.visible &&
      mustChooseJob(this.room, this.clientId);
    if (open !== this.job.panel.visible) this.setJobActive(open);
    else if (open) this.renderJobChoice();
  }

  private onJobPressed(job: string): void {
    if (this.halted) return;
    if (!mustChooseJob(this.room, this.clientId)) return;

    this.job.disarm();
    this.commitOrRestore(applyChoose(this.room, job), () => this.refreshJobChoice());
  }

  private renderExam(): void {
    const state = this.state;
    const mine = this.myPlayerIndex();
    if (state === null || mine === null || mine >= state.players.length) return;

    this.exam.render(examBarText(state.players[mine].stats.smart));
  }

  private setExamActive(active: boolean): void {
    if (active) this.renderExam();
    this.exam.setActive(active);
    this.closeCoveredStatus(active);
    this.closeCoveredPause(active);
    this.refreshSpin();
    this.refreshBoardButtons();
  }

  private refreshExam(): void {
    const open =
      !this.halted &&
      !this.animating &&
      this.pending.length === 0 &&
      !this.event.panel.visible &&
      !this.result.panel.visible &&
      !this.job.panel.visible &&
      !this.hand.panel.visible &&
      mustExamNow(this.room, this.clientId);
    if (open !== this.exam.panel.visible) this.setExamActive(open);
    else if (open) this.renderExam();
  }

  private onExamPressed(): void {
    if (this.halted) return;
    if (!mustExamNow(this.room, this.clientId)) return;

    this.exam.disarm();
    const roll = rollRoulette(Math.random);
    this.commitOrRestore(applyExam(this.room, roll), () => this.refreshExam());
  }

  private commitReset(): void {
    this.session.commit(resetRoom(this.room), this.room.version);
  }

  private setStatusActive(active: boolean): void {
    if (active) this.renderStatus();
    this.status.panel.setActive(active);
    this.closeCoveredPause(active);
    this.refreshSpin();
    this.refreshBoardButtons();
    if (!active) this.refreshJobChoice();
    if (!active) this.refreshExam();
  }

  private setHandActive(active: boolean): void {
    this.hand.setActive(active);
    this.closeCoveredStatus(active);
    this.closeCoveredPause(active);
    this.refreshSpin();
    this.refreshBoardButtons();
    if (!active) {
      this.refreshJobChoice();
      this.refreshExam();
    }
  }

  private setPauseActive(active: boolean): void {
    this.pause.panel.setActive(active);
    this.refreshSpin();
    this.refreshBoardButtons();
  }

  private refreshCardsButton(): void {
    const mine = this.myPlayerIndex();
    const seated = mine !== null;
    this.cardsButton.setVisible(seated);
    this.cardsLabel.setVisible(seated);
    this.cardsCount.setVisible(seated);

    const state = this.state;
    const player =
      state !== null && mine !== null && mine < state.players.length ? state.players[mine] : null;
    this.cardsCount.setText(player === null ? '' : `${handOf(player).length}まい`);

    const covered =
      this.event.panel.visible ||
      this.result.panel.visible ||
      this.status.panel.visible ||
      this.job.panel.visible ||
      this.exam.panel.visible ||
      this.hand.panel.visible ||
      this.pause.panel.visible;
    const live =
      seated &&
      !this.halted &&
      !this.animating &&
      this.pending.length === 0 &&
      !covered &&
      canUseCards(this.room, this.clientId);

    this.cardsButton.setAlpha(live ? 1 : 0.4);
    this.cardsLabel.setAlpha(live ? 1 : 0.5);
    this.cardsCount.setAlpha(live ? 1 : 0.5);
    if (live) this.cardsButton.setInteractive({ useHandCursor: true });
    else this.cardsButton.disableInteractive();
  }

  private refreshRestButton(): void {
    const mine = this.myPlayerIndex();
    const state = this.state;
    const player =
      state !== null && mine !== null && mine < state.players.length ? state.players[mine] : null;
    const offered = player !== null && player.stats.stress >= REST_STRESS_MIN;
    this.restButton.setVisible(offered);
    this.restLabel.setVisible(offered);

    const covered =
      this.event.panel.visible ||
      this.result.panel.visible ||
      this.status.panel.visible ||
      this.job.panel.visible ||
      this.exam.panel.visible ||
      this.hand.panel.visible ||
      this.pause.panel.visible;
    const live =
      offered &&
      !this.halted &&
      !this.animating &&
      !this.tumbling &&
      this.pending.length === 0 &&
      !covered &&
      canRestNow(this.room, this.clientId);

    this.restButton.setAlpha(live ? 1 : 0.4);
    this.restLabel.setAlpha(live ? 1 : 0.5);
    if (live) this.restButton.setInteractive({ useHandCursor: true });
    else this.restButton.disableInteractive();
  }

  private onRestPressed(): void {
    if (this.halted) return;
    if (!canRestNow(this.room, this.clientId)) return;

    this.restButton.disableInteractive();
    this.cardsButton.disableInteractive();
    this.setSpinMode('disabled');
    this.commitOrRestore(applyRest(this.room), () => {
      this.refreshSpin();
      this.refreshRestButton();
      this.refreshCardsButton();
    });
  }

  private onCardsPressed(): void {
    if (this.halted) return;
    if (!canUseCards(this.room, this.clientId)) return;
    this.setHandActive(true);
  }

  private commitCard(next: Room): void {
    if (this.halted) return;
    if (!canUseCards(this.room, this.clientId)) return;

    this.setHandActive(false);
    this.cardsButton.disableInteractive();
    this.commitOrRestore(next, () => this.refreshCardsButton());
  }

  private refreshBoardButtons(): void {
    const live = boardButtons({
      event: this.event.panel.visible,
      result: this.result.panel.visible,
      status: this.status.panel.visible,
      job: this.job.panel.visible,
      exam: this.exam.panel.visible,
      hand: this.hand.panel.visible,
    });

    if (live.reset && this.pause.panel.visible) {
      this.pause.resetButton.setInteractive({ useHandCursor: true });
    } else {
      this.pause.resetButton.disableInteractive();
    }

    this.refreshCardsButton();
    this.refreshRestButton();

    if (live.status && !this.animating && !this.pause.panel.visible) {
      this.statusButton.setInteractive({ useHandCursor: true });
    } else {
      this.statusButton.disableInteractive();
    }
  }

  private setEventActive(active: boolean): void {
    this.event.setActive(active);
    this.closeCoveredStatus(active);
    this.closeCoveredHand(active);
    this.closeCoveredPause(active);
    this.refreshBoardButtons();
  }

  private setResultActive(active: boolean): void {
    if (active && !this.result.panel.visible) this.silenceBgm();
    this.result.setActive(active);
    this.closeCoveredStatus(active);
    this.closeCoveredHand(active);
    this.closeCoveredPause(active);
    this.refreshBoardButtons();
  }

  private closeCoveredStatus(active: boolean): void {
    if (active && this.status.panel.visible) this.setStatusActive(false);
  }

  private closeCoveredHand(active: boolean): void {
    if (active && this.hand.panel.visible) this.setHandActive(false);
  }

  private closeCoveredPause(active: boolean): void {
    if (active && this.pause.panel.visible) this.setPauseActive(false);
  }
}
