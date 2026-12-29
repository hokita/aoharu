import Phaser from 'phaser';
import { playSfx, setHiss, stopSfx, unlockAudio } from '../audio/player';
import { carveHiss, snowCues } from '../audio/snowSfx';
import { loadBest, saveBest } from '../core/highScore';
import { visibleChunks } from '../core/snow/course';
import { flow, initialFlow, type SnowEvent, type SnowFlow, steerFrom } from '../core/snow/flow';
import { formatMetres } from '../core/snow/metres';
import { scoreOf } from '../core/snow/ride';
import { type ScreenAction, screenFor } from '../core/snow/screens';
import type { createSlopeView, SlopeView } from '../snow3d/slopeView';
import { reducedMotionReader } from '../ui/reducedMotion';
import { repaintWhenLoaded } from '../ui/sheet/text';
import { addDistanceHud } from '../ui/snowHud';
import { buildSnowSheet, type SnowSheet } from '../ui/snowSheets';
import { bindSnowKeys } from './snowKeys';
import { trackTouches } from './snowTouches';

export type SlopeLoader = () => Promise<{ createSlopeView: typeof createSlopeView }>;

export interface SnowSceneData {
  seed?: number;
  loadSlope?: SlopeLoader;
}

const SNOW_KEY = 'snow';
const SEED_RANGE = 2 ** 31;
const importSlope: SlopeLoader = () => import('../snow3d/slopeView');

export class SnowScene extends Phaser.Scene {
  private state: SnowFlow = initialFlow(null);
  private view: SlopeView | null = null;
  private sheet: SnowSheet | null = null;
  private hud!: Phaser.GameObjects.Text;
  private touchPoints: () => { x: number }[] = () => [];
  private heldKeys: () => { left: boolean; right: boolean } = () => ({ left: false, right: false });
  private seed: number | undefined;
  private loadSlope: SlopeLoader = importSlope;
  private generation = 0;
  private readonly reducedMotion = reducedMotionReader(window);

  constructor() {
    super('Snow');
  }

  init(data: SnowSceneData): void {
    this.seed = data.seed;
    this.loadSlope = data.loadSlope ?? importSlope;
  }

  create(): void {
    this.generation += 1;
    this.state = initialFlow(loadBest(SNOW_KEY));
    this.view = null;
    this.sheet = null;
    this.hud = addDistanceHud(this);
    const touches = trackTouches(this.game.canvas, (pageX) => this.scale.transformX(pageX));
    this.touchPoints = touches.points;
    this.bindKeys();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') this.dispatch({ type: 'hidden' });
    };
    document.addEventListener('visibilitychange', onVisibility);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      touches.release();
      stopSfx();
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
    setHiss(carveHiss(this.state.phase === 'riding', this.state.ride.vx));
    if (this.state.phase === 'failed') return;
    const { phase, ride } = this.state;
    this.view?.render(
      { phase, ride, steer, dtMs: delta, still: this.reducedMotion() },
      visibleChunks(ride.seed, ride.z),
    );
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
      this.view = slope.createSlopeView(host, this.game.canvas, {
        onLost: () => this.dispatch({ type: 'lost' }),
      });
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
    for (const cue of snowCues(before, this.state)) playSfx(cue);
    if (this.state.phase === 'result') saveBest(SNOW_KEY, this.state.score);
    this.showScreen();
  }

  private showScreen(): void {
    this.sheet?.container.destroy();
    this.sheet = null;
    this.hud.setVisible(this.state.phase === 'riding');
    const screen = screenFor(this.state);
    if (screen === null) return;
    this.sheet = buildSnowSheet(this, screen, (action) => this.act(action));
    const generation = this.generation;
    repaintWhenLoaded(this.sheet.texts, () => this.isCurrent(generation));
  }

  private act(action: ScreenAction): void {
    if (action === 'start') this.start();
    else if (action === 'resume') this.dispatch({ type: 'resume' });
    else if (action === 'reload') window.location.reload();
    else this.scene.start('Menu');
  }

  private start(): void {
    unlockAudio();
    this.hud.setText(formatMetres(0));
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
