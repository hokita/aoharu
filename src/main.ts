import Phaser from 'phaser';

import { isDebug } from './core/debug';
import { LIFE_GLYPHS } from './core/life/board';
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

function boot(): void {
  new Phaser.Game({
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
}

// Phaser paints text onto canvas, which never reflows when a webfont lands
// later — boot only after DotGothic16 is ready, or every label would keep
// the fallback font forever. The sample text matters: Google Fonts splits
// Japanese fonts into unicode-range subsets, and load() without text pulls
// only the subset covering " " — the kana/kanji the UI actually renders
// must appear here to force their subsets down. The race keeps an offline
// dev session (or a blocked fonts CDN) from bricking the game: after 2s we
// boot regardless.
Promise.race([
  document.fonts
    .load(
      '16px "DotGothic16"',
      'あおはる青鳥空をとべ、どこまでもタップでスタートゲームオーバーベスト: 0123456789もう一度メニューへ' +
        'ランキング入り！なまえを入力とうろくキャンセルランキングを取得できませんでしたとうろくに失敗しました' +
        `${REWARD_DISMISS_LABEL}${REWARD_PROMPT_LABEL}${REWARD_MESSAGE}` +
        // 人生ゲーム is unreleased: its glyphs cost every production visitor
        // font budget they can never spend on a game they cannot reach, and
        // that risk is exactly what this preload-before-boot race exists to
        // avoid. Only a debug load — the one path that can actually see the
        // board — pays for them.
        (isDebug(window.location.search) ? LIFE_GLYPHS : ''),
    )
    // A rejected load (stylesheet reachable, font files blocked) must not
    // win the race with a rejection — that would leave the app blank, the
    // exact failure the race exists to prevent.
    .catch(() => undefined),
  new Promise((resolve) => {
    setTimeout(resolve, 2000);
  }),
]).then(boot);
