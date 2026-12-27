import { examBarLine, examRollText, FAILED_TEXT, PASSED_TEXT } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { ACCENT_CSS, DIM_FLOAT_CSS, FLOAT_STROKE_CSS, floatStrokeWidth } from '../../lifeChrome';
import { px, TYPE, type TypeStep } from '../../typeScale';
import { TEXT_STYLE } from '../panelStyle';
import { starBurst } from '../particles';
import { SPLASH_DEPTH, SPLASH_X, SPLASH_Y } from '../splash';
import type { ExamOutcome } from './turnSplash';

const VERDICT_SIZE = TYPE.display;
const DETAIL_SIZE = TYPE.label;
const PASS_STARS = 26;

function floatText(scene: Phaser.Scene, y: number, text: string, size: TypeStep, color: string) {
  return scene.add
    .text(0, y, text, {
      ...TEXT_STYLE,
      fontSize: px(size),
      color,
      stroke: FLOAT_STROKE_CSS,
      strokeThickness: floatStrokeWidth(size),
      align: 'center',
    })
    .setOrigin(0.5);
}

export function examSplash(scene: Phaser.Scene, exam: ExamOutcome): Phaser.GameObjects.Container {
  const verdict = floatText(
    scene,
    -22,
    exam.passed ? PASSED_TEXT : FAILED_TEXT,
    VERDICT_SIZE,
    exam.passed ? ACCENT_CSS : DIM_FLOAT_CSS,
  );
  const detail = floatText(
    scene,
    26,
    `${examBarLine(exam.required)}\n${examRollText(exam.roll)}`,
    DETAIL_SIZE,
    DIM_FLOAT_CSS,
  ).setLineSpacing(4);
  const splash = scene.add
    .container(SPLASH_X, SPLASH_Y, [verdict, detail])
    .setAlpha(0)
    .setDepth(SPLASH_DEPTH);
  if (exam.passed) {
    const burst = starBurst(scene, 0, -20);
    splash.add(burst);
    burst.explode(PASS_STARS);
  }
  return splash;
}
