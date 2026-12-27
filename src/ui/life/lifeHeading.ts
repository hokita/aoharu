import type Phaser from 'phaser';
import { WIDTH } from '../../gameConfig';
import { DAY_INK_CSS, floatTextStyle } from '../lifeChrome';
import { px, TYPE } from '../typeScale';

const TITLE_Y = 128;
const SUBTITLE_Y = 184;

export function addLifeHeading(scene: Phaser.Scene, subtitle: string): void {
  scene.add
    .text(WIDTH / 2, TITLE_Y, '人生ゲーム', {
      fontFamily: '"Zen Maru Gothic", sans-serif',
      fontSize: px(TYPE.display),
      color: DAY_INK_CSS,
    })
    .setOrigin(0.5);
  scene.add.text(WIDTH / 2, SUBTITLE_Y, subtitle, floatTextStyle(TYPE.label)).setOrigin(0.5);
}
