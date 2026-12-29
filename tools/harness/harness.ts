import { EXAM_GLYPHS, JOB_GLYPHS, LIFE_GLYPHS, ROMANCE_GLYPHS } from '@aoharu/life-core';
import Phaser from 'phaser';
import { CANVAS_OPTIONS, HEIGHT, WIDTH } from '../../src/gameConfig';
import { BirdScene } from '../../src/scenes/BirdScene';
import { FriendsScene } from '../../src/scenes/FriendsScene';
import { LifeLobbyScene } from '../../src/scenes/LifeLobbyScene';
import { LifeRoomScene } from '../../src/scenes/LifeRoomScene';
import { LifeScene } from '../../src/scenes/LifeScene';
import { MenuScene } from '../../src/scenes/MenuScene';
import { RankingScene, type RankingSceneData } from '../../src/scenes/RankingScene';
import { SnowScene } from '../../src/scenes/SnowScene';
import { FACE } from '../../src/ui/fontReady';
import { eventPanelProblems } from './eventPanelLayout';
import { KitScene } from './KitScene';
import { RiderScene } from './RiderScene';
import { HARNESS_READY_ATTRIBUTE } from './ready';
import { RIDER_SHOTS } from './riderShots';
import { SlopeShotScene } from './SlopeShotScene';
import { parseScenarioName, type ScenarioName } from './scenarioNames';
import { HARNESS_NAME, HARNESS_ROOM_ID } from './scenarios';
import { SLOPE_SHOTS, SNOW_HOLD_MS, SNOW_SCENE_DATA } from './snowScenarios';
import { SCENARIO_TAPS, type Tap } from './taps';

const RANKING_SCENE_DATA: Partial<Record<ScenarioName, RankingSceneData>> = {
  'ranking-tabs': { debug: true, lastPlayed: 'bird' },
  'ranking-snow': { debug: true, lastPlayed: 'snow' },
  'ranking-tap-snow': { debug: true, lastPlayed: 'bird' },
  'ranking-tap-bird': { debug: true, lastPlayed: 'snow' },
};

const SCENE_OF: Record<ScenarioName, string> = {
  lobby: 'LifeLobby',
  'lobby-next': 'LifeLobby',
  room: 'LifeRoom',
  game: 'Life',
  event: 'Life',
  romance: 'Life',
  'romance-watch': 'Life',
  breakup: 'Life',
  'romance-stressed': 'Life',
  result: 'Life',
  'result-long': 'Life',
  job: 'Life',
  exam: 'Life',
  hand: 'Life',
  'hand-target': 'Life',
  status: 'Life',
  'status-long': 'Life',
  stressed: 'Life',
  menu: 'Menu',
  ranking: 'Ranking',
  bird: 'Bird',
  'ranking-tabs': 'Ranking',
  'ranking-snow': 'Ranking',
  'ranking-tap-snow': 'Ranking',
  'ranking-tap-bird': 'Ranking',
  friends: 'Friends',
  kit: 'Kit',
  'kit-paper': 'Kit',
  'snow-title': 'Snow',
  'snow-run': 'Snow',
  'snow-run-ratio1': 'Snow',
  'snow-result': 'Snow',
  'snow-result-prompt': 'Snow',
  'snow-failed': 'Snow',
  'snow-ramp': 'SlopeShot',
  'snow-air': 'SlopeShot',
  'snow-spin': 'SlopeShot',
  'snow-spin-safe': 'SlopeShot',
  'snow-landed': 'SlopeShot',
  'snow-result-tricks': 'SlopeShot',
  'snow-missed': 'SlopeShot',
  'snow-result-missed': 'SlopeShot',
  'snow-result-board-failed': 'SlopeShot',
  'snow-held-run': 'SlopeShot',
  'snow-held-air': 'SlopeShot',
  'snow-held-ratio1': 'SlopeShot',
  'snow-held-title': 'SlopeShot',
  'snow-rider-idle': 'Rider',
  'snow-rider-carve-right': 'Rider',
  'snow-rider-carve-left': 'Rider',
  'snow-rider-tuck': 'Rider',
  'snow-rider-crash': 'Rider',
  'snow-rider-result': 'Rider',
  'snow-rider-face-title': 'Rider',
  'snow-rider-face-result': 'Rider',
  'snow-rider-carve-spray': 'Rider',
  'snow-rider-crash-burst': 'Rider',
  'snow-rider-breath': 'Rider',
};

const TAP_SETTLE_MS = 300;

function tap(scene: Phaser.Scene, { x, y, wheel }: Tap): void {
  const pointer = scene.input.activePointer;
  pointer.x = x;
  pointer.y = y;
  if (wheel !== undefined) {
    scene.input.emit('wheel', pointer, [], 0, wheel, 0);
    return;
  }
  const [top] = scene.input.sortGameObjects(scene.input.hitTestPointer(pointer), pointer);
  top?.emit('pointerdown', pointer);
  top?.emit('pointerup', pointer);
}

const SCENES = {
  Menu: MenuScene,
  Bird: BirdScene,
  Life: LifeScene,
  LifeLobby: LifeLobbyScene,
  LifeRoom: LifeRoomScene,
  Kit: KitScene,
  Ranking: RankingScene,
  Friends: FriendsScene,
  Snow: SnowScene,
  Rider: RiderScene,
  SlopeShot: SlopeShotScene,
};

function startScene(game: Phaser.Game, key: string, taps: Tap[], data: object, holdMs = 0): void {
  game.scene.start(key, { roomId: HARNESS_ROOM_ID, ...data });
  const pending = [...taps];
  let nextTapAt = performance.now() + (pending[0]?.afterMs ?? 0);
  const tapThenMarkReady = () => {
    if (!game.scene.isActive(key) || performance.now() < nextTapAt) return;
    const next = pending.shift();
    if (next !== undefined) {
      tap(game.scene.getScene(key), next);
      const wait = pending.length === 0 ? holdMs : (pending[0]?.afterMs ?? 0);
      nextTapAt = performance.now() + TAP_SETTLE_MS + wait;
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
    ...CANVAS_OPTIONS,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.NO_CENTER },
  });
  Object.assign(window, {
    game,
    harnessEventLayout: () => eventPanelProblems(game.scene.getScene('Life')),
  });
  const scenario = parseScenarioName(new URLSearchParams(location.search).get('s'));
  game.events.once(Phaser.Core.Events.READY, () => {
    for (const [key, scene] of Object.entries(SCENES)) game.scene.add(key, scene, false);
    if (scenario === null) startScene(game, 'Menu', [], {});
    else {
      const taps = SCENARIO_TAPS[scenario] ?? [];
      const data =
        SNOW_SCENE_DATA[scenario] ??
        SLOPE_SHOTS[scenario] ??
        RIDER_SHOTS[scenario] ??
        RANKING_SCENE_DATA[scenario] ??
        {};
      startScene(game, SCENE_OF[scenario], taps, data, SNOW_HOLD_MS[scenario]);
    }
  });
}

localStorage.setItem('aoharu:life:name', HARNESS_NAME);
document.fonts
  .load(FACE, LIFE_GLYPHS + JOB_GLYPHS + EXAM_GLYPHS + ROMANCE_GLYPHS)
  .catch(() => undefined)
  .then(boot);
