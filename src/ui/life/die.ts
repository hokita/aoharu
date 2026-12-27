import { rollRoulette } from '@aoharu/life-core';
import { DIE_LAND, THROW, TICK } from '../../audio/lifeSfx';
import type { ToneSpec } from '../../audio/sfx';
import { type ThrowPose, TUMBLE_FLOOR_MS, throwPose } from '../lifeDice';
import { dieIcon } from '../lifeTheme';
import type { FxShape, FxSprite, FxTime, FxTweens, Removable } from './fxScene';

export const ICON_TEXTURE_SIZE = 96;
export const DIE_SIZE = 72;
export const DIE_SCALE = DIE_SIZE / ICON_TEXTURE_SIZE;
export const DIE_X = 210;
export const DIE_Y = 430;
export const DIE_SHADOW_ALPHA = 0.35;
const DIE_SHADOW_GAP = 8;
const DIE_SHADOW_HEIGHT = 18;
export const DIE_FOOT_Y = DIE_Y + DIE_SIZE / 2 + DIE_SHADOW_GAP;
export const DIE_SHADOW_DROP = DIE_SIZE / 2 + DIE_SHADOW_GAP + DIE_SHADOW_HEIGHT / 2;
export const DIE_DEPTH = 15;
const THROW_HEIGHT = 130;
const THROW_DURATION = 620;
export const TUMBLE_TICK = 90;
export const PRE_THROW_TUMBLE = TUMBLE_FLOOR_MS;
export const THROW_HOLD = 380;

interface DieScene<S extends FxSprite, H extends FxShape> {
  add: {
    image(x: number, y: number, texture: string): S;
    ellipse(x: number, y: number, width: number, height: number, color: number, alpha: number): H;
  };
  tweens: FxTweens;
  time: FxTime;
}

export interface ThrowHooks {
  landed(): void;
  done(): void;
}

export class LifeDie<S extends FxSprite = FxSprite, H extends FxShape = FxShape> {
  readonly sprite: S;
  readonly shadow: H;
  private ticker: Removable | null = null;

  constructor(
    private readonly scene: DieScene<S, H>,
    private readonly cue: (tones: ToneSpec[]) => void,
  ) {
    this.shadow = scene.add
      .ellipse(DIE_X, DIE_FOOT_Y, 64, DIE_SHADOW_HEIGHT, 0x000000, DIE_SHADOW_ALPHA)
      .setDepth(DIE_DEPTH)
      .setVisible(false);
    this.sprite = scene.add
      .image(DIE_X, DIE_Y, 'life-icon-die-cube-blank')
      .setScale(DIE_SCALE)
      .setDepth(DIE_DEPTH)
      .setVisible(false);
  }

  get visible(): boolean {
    return this.sprite.visible;
  }

  show(): void {
    if (this.sprite.visible) return;
    this.shadow.setVisible(true).setAlpha(DIE_SHADOW_ALPHA).setScale(1);
    this.sprite
      .setVisible(true)
      .setAlpha(1)
      .setY(DIE_Y)
      .setScale(DIE_SCALE * 0.3);
    this.scene.tweens.add({
      targets: this.sprite,
      scale: DIE_SCALE,
      duration: 180,
      ease: 'Back.easeOut',
    });
  }

  hide(): void {
    this.scene.tweens.killTweensOf([this.sprite, this.shadow]);
    this.sprite.setVisible(false).setAlpha(1).setRotation(0).setY(DIE_Y).setScale(DIE_SCALE);
    this.shadow.setVisible(false).setAlpha(DIE_SHADOW_ALPHA).setScale(1);
  }

  startTumble(): void {
    this.ticker?.remove();
    this.ticker = this.scene.time.addEvent({
      delay: TUMBLE_TICK,
      loop: true,
      callback: () => {
        this.sprite.setTexture(dieIcon(rollRoulette(Math.random)));
        this.sprite.setRotation((Math.random() - 0.5) * 0.5);
        this.cue(TICK);
      },
    });
  }

  stopTumble(): void {
    this.ticker?.remove();
    this.ticker = null;
  }

  throw(roll: number, hooks: ThrowHooks): void {
    const lead = this.sprite.visible ? 0 : PRE_THROW_TUMBLE;
    if (lead > 0) {
      this.show();
      this.startTumble();
    }
    this.scene.time.delayedCall(lead, () => this.toss(roll, hooks));
  }

  private toss(roll: number, hooks: ThrowHooks): void {
    this.stopTumble();
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.setTexture(dieIcon(roll)).setAlpha(1).setY(DIE_Y).setScale(DIE_SCALE);
    this.cue(THROW);
    this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: THROW_DURATION,
      onUpdate: (tween) => this.pose(throwPose(tween.getValue() ?? 1)),
      onComplete: () => this.land(hooks),
    });
  }

  private pose({ lift, angle, scale }: ThrowPose): void {
    this.sprite
      .setY(DIE_Y - lift * THROW_HEIGHT)
      .setRotation(angle)
      .setScale(DIE_SCALE * scale);
    this.shadow.setAlpha(DIE_SHADOW_ALPHA * (1 - lift * 0.7)).setScale(1 - lift * 0.45);
  }

  private land({ landed, done }: ThrowHooks): void {
    this.cue(DIE_LAND);
    landed();
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite
      .setY(DIE_Y)
      .setRotation(0)
      .setScale(DIE_SCALE * 1.3);
    this.scene.tweens.add({
      targets: this.sprite,
      scale: DIE_SCALE,
      duration: 160,
      ease: 'Back.easeOut',
    });
    this.scene.time.delayedCall(THROW_HOLD, () => {
      this.scene.tweens.add({
        targets: [this.sprite, this.shadow],
        alpha: 0,
        duration: 180,
        onComplete: () => this.hide(),
      });
      done();
    });
  }
}
