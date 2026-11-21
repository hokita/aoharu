import Phaser from 'phaser';

import { isDebug } from './core/debug';
import { LIFE_GLYPHS } from './core/life/board';
import { EXAM_GLYPHS } from './core/life/exam';
import { JOB_GLYPHS } from './core/life/jobs';
import { ROMANCE_GLYPHS } from './core/life/romance';
import { createLoopWatchdog } from './core/loopWatchdog';
import { HEIGHT, WIDTH } from './gameConfig';
import {
  BirdScene,
  REWARD_DISMISS_LABEL,
  REWARD_MESSAGE,
  REWARD_PROMPT_LABEL,
} from './scenes/BirdScene';
import { LifeLobbyScene } from './scenes/LifeLobbyScene';
import { LifeScene } from './scenes/LifeScene';
import { MenuScene } from './scenes/MenuScene';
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
    backgroundColor: '#8ed0ff',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
    scene: [MenuScene, BirdScene, LifeScene, LifeLobbyScene],
  });

  watchLoop(game);

  if (isDebug(window.location.search)) {
    (window as unknown as { game: Phaser.Game }).game = game;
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
            ? LIFE_GLYPHS + JOB_GLYPHS + EXAM_GLYPHS + ROMANCE_GLYPHS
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
