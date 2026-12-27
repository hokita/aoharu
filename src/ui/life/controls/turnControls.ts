import type Phaser from 'phaser';
import { repaintText } from '../../fontReady';
import { addPressEffect, BUTTON_LABEL_CSS, buttonTexture, makeButton } from '../../lifeChrome';
import { type SpinControl, type SpinMode, spinControl } from '../../lifeDice';
import { px, TYPE } from '../../typeScale';
import type { FxTweens } from '../fxScene';
import {
  CARDS_BUTTON_X,
  REST_BUTTON_X,
  SMALL_BUTTON_WIDTH,
  SPIN_BUTTON_WIDTH,
  SPIN_BUTTON_X,
  SPIN_BUTTON_Y,
  TURN_BUTTON_HEIGHT,
} from '../layout';
import type { Hittable } from '../overlay';
import { DIM, TEXT_STYLE } from '../panelStyle';
import type { SideButtonView } from './controlsView';

const PULSE_SCALE = 1.04;
const PULSE_MS = 460;
const LIVE_ALPHA = 1;
const DEAD_BUTTON_ALPHA = 0.4;
const DEAD_LABEL_ALPHA = 0.5;

interface Scalable {
  setScale(scale: number): unknown;
}

interface SpinParts {
  button: Hittable & Scalable & { setTexture(key: string): unknown };
  label: Scalable & {
    readonly text: string;
    setText(value: string): unknown;
    setColor(color: string): unknown;
  };
}

export class SpinButton {
  constructor(
    private readonly parts: SpinParts,
    private readonly tweens: Pick<FxTweens, 'add' | 'killTweensOf'>,
    private readonly texture: (style: SpinControl['style']) => string,
  ) {}

  setMode(mode: SpinMode): void {
    const { button, label } = this.parts;
    const control = spinControl(mode);
    button.setTexture(this.texture(control.style));
    label.setColor(BUTTON_LABEL_CSS[control.style]);
    repaintText(label, control.label);
    this.tweens.killTweensOf([button, label]);
    button.setScale(1);
    label.setScale(1);
    if (!control.enabled) {
      button.disableInteractive();
      return;
    }
    button.setInteractive({ useHandCursor: true });
    this.tweens.add({
      targets: [button, label],
      scale: PULSE_SCALE,
      duration: PULSE_MS,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
}

interface Shown {
  setVisible(visible: boolean): unknown;
  setAlpha(alpha: number): unknown;
}

interface SideParts {
  button: Hittable & Shown;
  label: Shown;
  count?: Shown & { setText(value: string): unknown };
}

export class SideButton {
  constructor(private readonly parts: SideParts) {}

  show({ visible, live, count }: SideButtonView): void {
    const { button, label, count: countText } = this.parts;
    for (const part of [button, label, countText]) part?.setVisible(visible);
    if (count !== undefined) countText?.setText(count);
    this.arm(live);
  }

  disarm(): void {
    this.arm(false);
  }

  private arm(live: boolean): void {
    const { button, label, count } = this.parts;
    button.setAlpha(live ? LIVE_ALPHA : DEAD_BUTTON_ALPHA);
    label.setAlpha(live ? LIVE_ALPHA : DEAD_LABEL_ALPHA);
    count?.setAlpha(live ? LIVE_ALPHA : DEAD_LABEL_ALPHA);
    if (live) button.setInteractive({ useHandCursor: true });
    else button.disableInteractive();
  }
}

export interface TurnControlActions {
  spin(): void;
  cards(): void;
  rest(): void;
}

function buildSpin(scene: Phaser.Scene, onPress: () => void): SpinButton {
  const spin = makeButton(
    scene,
    SPIN_BUTTON_X,
    SPIN_BUTTON_Y,
    SPIN_BUTTON_WIDTH,
    TURN_BUTTON_HEIGHT,
    'サイコロを振る',
    'primary',
    TYPE.label,
  );
  spin.image.on('pointerdown', onPress);
  const texture = (style: SpinControl['style']) =>
    buttonTexture(scene, style, SPIN_BUTTON_WIDTH, TURN_BUTTON_HEIGHT);
  return new SpinButton({ button: spin.image, label: spin.label }, scene.tweens, texture);
}

function buildCards(scene: Phaser.Scene, onPress: () => void): SideButton {
  const cards = makeButton(
    scene,
    CARDS_BUTTON_X,
    SPIN_BUTTON_Y,
    SMALL_BUTTON_WIDTH,
    TURN_BUTTON_HEIGHT,
    'カード',
    'ghost',
    TYPE.body,
  );
  const button = cards.image.setVisible(false).on('pointerdown', onPress);
  const label = cards.label.setY(SPIN_BUTTON_Y - 12).setVisible(false);
  const count = scene.add
    .text(CARDS_BUTTON_X, SPIN_BUTTON_Y + 14, '', {
      ...TEXT_STYLE,
      fontSize: px(TYPE.caption),
      color: DIM,
    })
    .setOrigin(0.5)
    .setVisible(false);
  addPressEffect(scene, cards);
  return new SideButton({ button, label, count });
}

function buildRest(scene: Phaser.Scene, onPress: () => void): SideButton {
  const rest = makeButton(
    scene,
    REST_BUTTON_X,
    SPIN_BUTTON_Y,
    SMALL_BUTTON_WIDTH,
    TURN_BUTTON_HEIGHT,
    'やすむ',
    'rest',
    TYPE.body,
  );
  const button = rest.image.setVisible(false).on('pointerdown', onPress);
  const label = rest.label.setVisible(false);
  addPressEffect(scene, rest);
  return new SideButton({ button, label });
}

export function buildTurnControls(scene: Phaser.Scene, actions: TurnControlActions) {
  return {
    spin: buildSpin(scene, actions.spin),
    cards: buildCards(scene, actions.cards),
    rest: buildRest(scene, actions.rest),
  };
}
