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
import { HARNESS_CLIENT_ID, HARNESS_NAME } from './scenarios';

const SCENE_OF: Record<ScenarioName, string> = {
  lobby: 'LifeLobby',
  game: 'Life',
  event: 'Life',
  result: 'Life',
};

function startScene(game: Phaser.Game, key: string): void {
  game.scene.stop('Menu');
  game.scene.start(key);
  const markReady = () => {
    if (!game.scene.isActive(key)) return;
    document.documentElement.setAttribute(HARNESS_READY_ATTRIBUTE, key);
    game.events.off(Phaser.Core.Events.POST_RENDER, markReady);
  };
  game.events.on(Phaser.Core.Events.POST_RENDER, markReady);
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
    startScene(game, scenario === null ? 'Menu' : SCENE_OF[scenario]);
  });
}

localStorage.setItem('aoharu:clientId', HARNESS_CLIENT_ID);
localStorage.setItem('aoharu:life:name', HARNESS_NAME);
document.fonts
  .load(FACE, LIFE_GLYPHS + JOB_GLYPHS + EXAM_GLYPHS + ROMANCE_GLYPHS)
  .catch(() => undefined)
  .then(boot);
