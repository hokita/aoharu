import Phaser from 'phaser';
import { PLAYER_PORT, SnowAudio } from '../audio/snowAudio';
import { GAME_BOARDS } from '../core/gameBoards';
import { loadBest, saveBest } from '../core/highScore';
import { saveLastPlayed } from '../core/lastGame';
import { visibleChunks } from '../core/snow/course';
import { debugReadout, FPS_START, stepFps } from '../core/snow/debugStats';
import { flow, initialFlow, type SnowEvent, type SnowFlow, steerFrom } from '../core/snow/flow';
import { formatMetres } from '../core/snow/metres';
import { scoreOf } from '../core/snow/ride';
import { type ScreenAction, screenFor } from '../core/snow/screens';
import { type TrickReadout, trickReadout } from '../core/snow/tricks';
import type { createSlopeView, SlopeView } from '../snow3d/slopeView';
import { reducedMotionReader } from '../ui/reducedMotion';
import { repaintWhenLoaded } from '../ui/sheet/text';
import { addDebugHud, addDistanceHud, addTrickHud } from '../ui/snowHud';
import { trickHudPainter } from '../ui/snowHudLook';
import { SnowRanking } from '../ui/snowRanking';
import { buildSnowSheet, type SnowSheet } from '../ui/snowSheets';
import { blockTouchSelection } from '../ui/touchSelection';
import { bindSnowKeys } from './snowKeys';
import { trackTouches } from './snowTouches';

export type SlopeLoader = () => Promise<{ createSlopeView: typeof createSlopeView }>;

export interface SnowSceneData {
  seed?: number;
  loadSlope?: SlopeLoader;
  pixelRatio?: number;
}

const SNOW_KEY = 'snow';
const SEED_RANGE = 2 ** 31;
const importSlope: SlopeLoader = () => import('../snow3d/slopeView');

export class SnowScene extends Phaser.Scene {
  private state: SnowFlow = initialFlow(null);
  private view: SlopeView | null = null;
  private sheet: SnowSheet | null = null;
  private hud!: Phaser.GameObjects.Text;
  private showTrick!: (readout: TrickReadout | null) => void;
  private touchPoints: () => { x: number }[] = () => [];
  private heldKeys: () => { left: boolean; right: boolean } = () => ({ left: false, right: false });
  private seed: number | undefined;
  private loadSlope: SlopeLoader = importSlope;
  private pixelRatio: number | undefined;
  private debugHud: Phaser.GameObjects.Text | null = null;
  private fps = FPS_START;
  private readonly audio = new SnowAudio(PLAYER_PORT);
  private generation = 0;
  private readonly reducedMotion = reducedMotionReader(window);
  private ranking!: SnowRanking;

  constructor() {
    super('Snow');
  }

  init(data: SnowSceneData): void {
    this.seed = data.seed;
    this.loadSlope = data.loadSlope ?? importSlope;
    this.pixelRatio = data.pixelRatio;
  }

  create(): void {
    this.generation += 1;
    saveLastPlayed(GAME_BOARDS.snow.gameKey);
    this.state = initialFlow(loadBest(SNOW_KEY));
    this.view = null;
    this.sheet = null;
    const generation = this.generation;
    this.ranking = new SnowRanking(
      (ms, run) => this.time.delayedCall(ms, run),
      () => this.isCurrent(generation),
    );
    this.hud = addDistanceHud(this);
    this.showTrick = trickHudPainter(addTrickHud(this));
    this.fps = FPS_START;
    this.debugHud = null;
    const touches = trackTouches(this.game.canvas, (pageX) => this.scale.transformX(pageX));
    this.touchPoints = touches.points;
    const root = this.game.canvas.parentElement;
    const releaseSelection = root === null ? null : blockTouchSelection(root);
    this.bindKeys();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') this.dispatch({ type: 'hidden' });
    };
    document.addEventListener('visibilitychange', onVisibility);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      touches.release();
      releaseSelection?.();
      this.audio.shutdown();
      document.removeEventListener('visibilitychange', onVisibility);
      this.view?.dispose();
      this.view = null;
    });
    this.showScreen();
    void this.mountSlope(this.generation);
  }

  update(_time: number, delta: number): void {
    const steer = this.steer();
    if (this.state.phase === 'riding') {
      this.dispatch({ type: 'tick', steer, dtMs: delta });
      this.hud.setText(formatMetres(scoreOf(this.state.ride)));
    }
    this.showTrick(this.state.phase === 'riding' ? trickReadout(this.state.ride) : null);
    this.audio.frame(this.state);
    if (this.state.phase === 'failed') return;
    const { phase, ride } = this.state;
    this.view?.render(
      {
        phase,
        ride,
        steer,
        dtMs: delta,
        frameMs: this.game.loop.rawDelta,
        still: this.reducedMotion(),
      },
      visibleChunks(ride.seed, ride.z),
    );
    this.showStats(this.game.loop.rawDelta);
  }

  private showStats(frameMs: number): void {
    this.fps = stepFps(this.fps, frameMs);
    if (this.view === null) return;
    const text = debugReadout(window.location.search, this.fps, this.view.stats());
    if (text === null) return;
    this.debugHud ??= addDebugHud(this);
    this.debugHud.setText(text);
  }

  private async mountSlope(generation: number): Promise<void> {
    const host = this.game.canvas.parentElement;
    let slope: Awaited<ReturnType<SlopeLoader>>;
    try {
      slope = await this.loadSlope();
    } catch {
      if (this.isCurrent(generation)) this.dispatch({ type: 'loadFailed' });
      return;
    }
    if (!this.isCurrent(generation)) return;
    try {
      if (host === null) throw new Error('the game canvas has no parent element');
      this.view = slope.createSlopeView(
        host,
        this.game.canvas,
        {
          onLost: () => this.dispatch({ type: 'lost' }),
        },
        this.pixelRatio,
        window.location.search,
      );
    } catch {
      this.dispatch({ type: 'unsupported' });
      return;
    }
    this.dispatch({ type: 'loaded' });
  }

  private isCurrent(generation: number): boolean {
    return this.sys.isActive() && generation === this.generation;
  }

  private dispatch(event: SnowEvent): void {
    const before = this.state;
    this.state = flow(this.state, event);
    if (this.state.phase === before.phase) return;
    this.audio.phaseChanged(before, this.state);
    if (this.state.phase === 'result') saveBest(SNOW_KEY, this.state.score);
    this.showScreen();
  }

  private showScreen(): void {
    this.sheet?.container.destroy();
    this.sheet = null;
    this.ranking.sheetClosed();
    this.hud.setVisible(this.state.phase === 'riding');
    const screen = screenFor(this.state);
    if (screen === null) return;
    this.sheet = buildSnowSheet(this, screen, (action) => this.act(action));
    const generation = this.generation;
    repaintWhenLoaded(this.sheet.texts, () => this.isCurrent(generation));
    if (this.sheet.board !== null) this.ranking.resultShown(this.sheet.board, this.state.score);
  }

  private act(action: ScreenAction): void {
    this.audio.action(action);
    if (action === 'start') this.start();
    else if (action === 'resume') this.dispatch({ type: 'resume' });
    else if (action === 'reload') window.location.reload();
    else this.scene.start('Menu');
  }

  private start(): void {
    this.hud.setText(formatMetres(0));
    this.ranking.rideStarted();
    this.dispatch({ type: 'start', seed: this.seed ?? Math.floor(Math.random() * SEED_RANGE) });
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;
    if (keyboard === null) return;
    this.heldKeys = bindSnowKeys(keyboard, () => {
      if (this.state.phase === 'paused') this.act('resume');
      else if (this.state.phase === 'title' || this.state.phase === 'result') this.act('start');
    });
  }

  private steer() {
    const mouse = this.input.mousePointer;
    const pressed = mouse?.isDown ? [...this.touchPoints(), mouse] : this.touchPoints();
    return steerFrom(pressed, this.heldKeys());
  }
}
