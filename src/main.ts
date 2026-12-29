import { EXAM_GLYPHS, JOB_GLYPHS, LIFE_GLYPHS, ROMANCE_GLYPHS } from '@aoharu/life-core';
import Phaser from 'phaser';
import { isDebug } from './core/debug';
import { createLoopWatchdog } from './core/loopWatchdog';
import { SNOW_GLYPHS } from './core/snow/screens';
import { CANVAS_OPTIONS, HEIGHT, WIDTH } from './gameConfig';
import { BirdScene } from './scenes/BirdScene';
import { FriendsScene } from './scenes/FriendsScene';
import { LifeLobbyScene } from './scenes/LifeLobbyScene';
import { LifeRoomScene } from './scenes/LifeRoomScene';
import { LifeScene } from './scenes/LifeScene';
import { MenuScene } from './scenes/MenuScene';
import { RankingScene } from './scenes/RankingScene';
import { SnowScene } from './scenes/SnowScene';
import { REWARD_DISMISS_LABEL, REWARD_MESSAGE, REWARD_PROMPT_LABEL } from './ui/birdOverlays';
import { showCrashNotice } from './ui/crashNotice';
import { BOLD_FACE, FACE } from './ui/fontReady';

const LOOP_STALLED_MS = 3000;
const LOOP_CHECK_MS = 1000;

function watchLoop(game: Phaser.Game): void {
  const watchdog = createLoopWatchdog(LOOP_STALLED_MS);

  game.events.on(Phaser.Core.Events.POST_RENDER, () => watchdog.step(performance.now()));

  setInterval(() => {
    const shouldBeRunning = game.loop.running && document.visibilityState === 'visible';

    if (watchdog.check(performance.now(), shouldBeRunning)) {
      showCrashNotice();
    }
  }, LOOP_CHECK_MS);
}

function boot(): void {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'app',
    width: WIDTH,
    height: HEIGHT,
    ...CANVAS_OPTIONS,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
    scene: [
      MenuScene,
      BirdScene,
      LifeScene,
      LifeLobbyScene,
      LifeRoomScene,
      RankingScene,
      FriendsScene,
      SnowScene,
    ],
  });

  watchLoop(game);

  if (isDebug(window.location.search)) {
    Object.assign(window, { game });
  }
}

Promise.race([
  Promise.all([
    document.fonts
      .load(
        FACE,
        'あおはる青鳥空をとべ、どこまでもタップでスタートゲームオーバーベスト: 0123456789もう一度メニューへ' +
          'ランキング入り！なまえを入力とうろくキャンセルランキングを取得できませんでしたとうろくに失敗しました' +
          `${REWARD_DISMISS_LABEL}${REWARD_PROMPT_LABEL}${REWARD_MESSAGE}` +
          (isDebug(window.location.search)
            ? LIFE_GLYPHS + JOB_GLYPHS + EXAM_GLYPHS + ROMANCE_GLYPHS + SNOW_GLYPHS
            : ''),
      )
      .catch(() => undefined),
    isDebug(window.location.search)
      ? document.fonts.load(BOLD_FACE, '青春').catch(() => undefined)
      : undefined,
  ]),
  new Promise((resolve) => {
    setTimeout(resolve, 2000);
  }),
]).then(boot);
