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

/**
 * How long a visible page may go without a finished frame before the loop is
 * called dead. Three seconds is ~180 frames — far past any hitch a phone can
 * produce, and short enough that nobody keeps tapping a dead screen for long.
 */
const LOOP_STALLED_MS = 3000;
const LOOP_CHECK_MS = 1000;

/**
 * Watches the loop from outside it.
 *
 * `setInterval` is not a detail here, it is the mechanism: it keeps firing
 * after `requestAnimationFrame` has stopped, which is exactly the state being
 * watched for. Anything hung off the game — an update hook, a Phaser timer —
 * would die with the thing it is supposed to report. POST_RENDER rather than
 * a step event because only a frame that finished rendering proves the whole
 * loop ran, not just the half before a throw.
 *
 * Silence only counts against a loop that is supposed to be running, and that
 * is Phaser's own answer rather than ours: `loop.running` is false while the
 * game is stopped or destroyed, whatever the page thinks. A loop killed by a
 * throw never clears it — nothing runs to — so the failure this exists for
 * still reports. `visibilityState` still has to be asked separately: a hidden
 * tab keeps `running` true and simply stops being given frames by the browser.
 */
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
      // #app already flex-centers the canvas. Phaser's autoCenter centers by
      // writing margin-left/margin-top equal to the full gap to the parent —
      // and flexbox then centers that *margin box*, so the offsets compound
      // and the canvas lands half a gutter right of and below center. On a
      // phone, where FIT leaves only a thin gutter, that pushes the play area
      // against one edge. CSS is the better half of the pair to keep: it
      // re-centers on the same frame the viewport changes, whereas Phaser
      // only re-checks its parent's size every 500ms.
      autoCenter: Phaser.Scale.NO_CENTER,
    },
    scene: [MenuScene, BirdScene, LifeScene, LifeLobbyScene],
  });

  watchLoop(game);

  // The browser-automation harness drives game.step() by hand — a hidden
  // tab's rAF never fires — so a debug load leaves the instance reachable.
  if (isDebug(window.location.search)) {
    (window as unknown as { game: Phaser.Game }).game = game;
  }
}

// Phaser paints text onto canvas, which never reflows when a webfont lands
// later — boot only after Zen Maru Gothic is ready, or every label would keep
// the fallback font forever. The sample text matters: Google Fonts splits
// Japanese fonts into unicode-range subsets, and load() without text pulls
// only the subset covering " " — the kana/kanji the UI actually renders
// must appear here to force their subsets down. The race keeps an offline
// dev session (or a blocked fonts CDN) from bricking the game: after 2s we
// boot regardless.
Promise.race([
  Promise.all([
    document.fonts
      .load(
        FACE,
        'あおはる青鳥空をとべ、どこまでもタップでスタートゲームオーバーベスト: 0123456789もう一度メニューへ' +
          'ランキング入り！なまえを入力とうろくキャンセルランキングを取得できませんでしたとうろくに失敗しました' +
          `${REWARD_DISMISS_LABEL}${REWARD_PROMPT_LABEL}${REWARD_MESSAGE}` +
          // 人生ゲーム is unreleased: its glyphs cost every production visitor
          // font budget they can never spend on a game they cannot reach, and
          // that risk is exactly what this preload-before-boot race exists to
          // avoid. Only a debug load — the one path that can actually see the
          // board — pays for them.
          (isDebug(window.location.search)
            ? LIFE_GLYPHS + JOB_GLYPHS + EXAM_GLYPHS + ROMANCE_GLYPHS
            : ''),
      )
      // A rejected load (stylesheet reachable, font files blocked) must not
      // win the race with a rejection — that would leave the app blank, the
      // exact failure the race exists to prevent.
      .catch(() => undefined),
    // 青春 — LifeScene's wordmark, the one label anywhere that draws this
    // weight (`fontStyle: 'bold'`) — is itself behind isDebug the same as
    // the rest of 人生ゲーム, so production never pays for a bold subset it
    // can never draw. Loaded regardless of debug when non-empty: an empty
    // `text` pulls Google Fonts' default subset instead of skipping the
    // request, which would cost the same budget this gate exists to spend
    // only behind isDebug.
    isDebug(window.location.search)
      ? document.fonts.load(BOLD_FACE, '青春').catch(() => undefined)
      : undefined,
  ]),
  new Promise((resolve) => {
    setTimeout(resolve, 2000);
  }),
]).then(boot);
