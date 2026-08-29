import Phaser from 'phaser';

import { HEIGHT, WIDTH } from './gameConfig';
import { BirdScene } from './scenes/BirdScene';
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
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [MenuScene, BirdScene],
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
    .load('16px "DotGothic16"', 'あおはる青鳥空をとべ、どこまでもタップでスタートゲームオーバーベスト: 0123456789もう一度メニューへ' +
      'ランキング入り！なまえを入力とうろくキャンセルランキングを取得できませんでしたとうろくに失敗しました')
    // A rejected load (stylesheet reachable, font files blocked) must not
    // win the race with a rejection — that would leave the app blank, the
    // exact failure the race exists to prevent.
    .catch(() => undefined),
  new Promise((resolve) => {
    setTimeout(resolve, 2000);
  }),
]).then(boot);
