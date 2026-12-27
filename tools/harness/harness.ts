import Phaser from 'phaser';
import { LIFE_GLYPHS } from '../../src/core/life/board';
import { EXAM_GLYPHS } from '../../src/core/life/exam';
import { JOB_GLYPHS } from '../../src/core/life/jobs';
import { ROMANCE_GLYPHS } from '../../src/core/life/romance';
import { HEIGHT, WIDTH } from '../../src/gameConfig';
import { BirdScene } from '../../src/scenes/BirdScene';
import { LifeLobbyScene } from '../../src/scenes/LifeLobbyScene';
import { LifeScene } from '../../src/scenes/LifeScene';
import { MenuScene } from '../../src/scenes/MenuScene';
import { FACE } from '../../src/ui/fontReady';
import { HARNESS_READY_ATTRIBUTE } from './ready';
import { parseScenarioName, type ScenarioName } from './scenarioNames';
import { HARNESS_NAME } from './scenarios';
import { SCENARIO_TAPS, type Tap } from './taps';

const SCENE_OF: Record<ScenarioName, string> = {
  lobby: 'LifeLobby',
  game: 'Life',
  event: 'Life',
  result: 'Life',
  job: 'Life',
  exam: 'Life',
  hand: 'Life',
  'hand-target': 'Life',
};

const TAP_SETTLE_MS = 300;

function tap(scene: Phaser.Scene, { x, y }: Tap): void {
  const pointer = scene.input.activePointer;
  pointer.x = x;
  pointer.y = y;
  const [top] = scene.input.sortGameObjects(scene.input.hitTestPointer(pointer), pointer);
  top?.emit('pointerdown', pointer);
}

function startScene(game: Phaser.Game, key: string, taps: Tap[]): void {
  game.scene.stop('Menu');
  game.scene.start(key);
  const pending = [...taps];
  let nextTapAt = 0;
  const tapThenMarkReady = () => {
    if (!game.scene.isActive(key) || performance.now() < nextTapAt) return;
    const next = pending.shift();
    if (next !== undefined) {
      tap(game.scene.getScene(key), next);
      nextTapAt = performance.now() + TAP_SETTLE_MS;
      return;
    }
    document.documentElement.setAttribute(HARNESS_READY_ATTRIBUTE, key);
    game.events.off(Phaser.Core.Events.POST_RENDER, tapThenMarkReady);
  };
  game.events.on(Phaser.Core.Events.POST_RENDER, tapThenMarkReady);
}

function boot(): void {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'app',
    width: WIDTH,
    height: HEIGHT,
    backgroundColor: '#8ed0ff',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.NO_CENTER },
    scene: [MenuScene, BirdScene, LifeScene, LifeLobbyScene],
  });
  const scenario = parseScenarioName(new URLSearchParams(location.search).get('s'));
  game.events.once(Phaser.Core.Events.READY, () => {
    if (scenario === null) startScene(game, 'Menu', []);
    else startScene(game, SCENE_OF[scenario], SCENARIO_TAPS[scenario] ?? []);
  });
}

localStorage.setItem('aoharu:life:name', HARNESS_NAME);
document.fonts
  .load(FACE, LIFE_GLYPHS + JOB_GLYPHS + EXAM_GLYPHS + ROMANCE_GLYPHS)
  .catch(() => undefined)
  .then(boot);
