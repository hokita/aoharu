import { HEIGHT, WIDTH } from '../../gameConfig';
import { ACCENT_CSS, FLOAT_STROKE_CSS, floatStrokeWidth } from '../lifeChrome';
import { px, type TypeStep } from '../typeScale';
import type { FxTime, FxTweens } from './fxScene';

export const SPLASH_HOLD = 900;
export const SPLASH_X = WIDTH / 2;
export const SPLASH_Y = HEIGHT / 2 - 60;
export const SPLASH_DEPTH = 19;
const POP_DURATION = 350;
const FADE_DURATION = 300;

export interface SplashEnd {
  cut(): void;
  held?(): void;
  faded(): void;
}

export interface SplashTarget {
  destroy(): void;
}

interface SplashText extends SplashTarget {
  setOrigin(origin: number): this;
  setAlpha(alpha: number): this;
  setDepth(depth: number): this;
}

export interface TextScene {
  add: {
    text(x: number, y: number, text: string, style: Record<string, unknown>): SplashText;
  };
}

export function splashText(
  scene: TextScene,
  text: string,
  { size, depth }: { size: TypeStep; depth: number },
): SplashText {
  return scene.add
    .text(SPLASH_X, SPLASH_Y, text, {
      fontFamily: '"Zen Maru Gothic", sans-serif',
      fontSize: px(size),
      color: ACCENT_CSS,
      stroke: FLOAT_STROKE_CSS,
      strokeThickness: floatStrokeWidth(size),
      align: 'center',
    })
    .setOrigin(0.5)
    .setAlpha(0)
    .setDepth(depth);
}

export function holdSplash(
  scene: { tweens: FxTweens; time: FxTime },
  target: SplashTarget,
  isHalted: () => boolean,
  end: SplashEnd,
  fadeDelay = 0,
): void {
  const fade = (): void => {
    scene.tweens.add({
      targets: target,
      alpha: 0,
      duration: FADE_DURATION,
      delay: fadeDelay,
      onComplete: () => {
        target.destroy();
        end.faded();
      },
    });
  };

  scene.tweens.add({
    targets: target,
    alpha: { from: 0, to: 1 },
    scale: { from: 0.6, to: 1 },
    duration: POP_DURATION,
    ease: 'Back.easeOut',
    onComplete: () => {
      scene.time.delayedCall(SPLASH_HOLD, () => {
        if (isHalted()) {
          target.destroy();
          end.cut();
          return;
        }
        end.held?.();
        fade();
      });
    },
  });
}
