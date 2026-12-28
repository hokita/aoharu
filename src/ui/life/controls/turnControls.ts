import type Phaser from 'phaser';
import { repaintText } from '../../fontReady';
import { addPressEffect } from '../../lifeChrome';
import { type SpinMode, spinControl } from '../../lifeDice';
import { type ChipLook, chipLook } from '../../sheet/buttonChip';
import type { ButtonKind } from '../../sheet/layout';
import { sheetText } from '../../sheet/text';
import { TYPE } from '../../typeScale';
import type { FxTweens } from '../fxScene';
import {
  BUTTON_ROW_Y,
  CARDS_BUTTON_WIDTH,
  CARDS_BUTTON_X,
  HUD_BUTTON_HEIGHT,
  REST_BUTTON_WIDTH,
  REST_BUTTON_X,
  SPIN_BUTTON_WIDTH,
  SPIN_BUTTON_X,
} from '../layout';
import type { Hittable } from '../overlay';
import type { SideButtonView } from './controlsView';

const PULSE_SCALE = 1.04;
const PULSE_MS = 460;

type LookOf = (live: boolean) => ChipLook;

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
    private readonly look: LookOf,
  ) {}

  setMode(mode: SpinMode): void {
    const { button, label } = this.parts;
    const control = spinControl(mode);
    const look = this.look(control.enabled);
    button.setTexture(look.texture);
    label.setColor(look.ink);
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
}

interface SideParts {
  button: Hittable & Shown & { setTexture(key: string): unknown };
  label: Shown & { setText(value: string): unknown; setColor(color: string): unknown };
}

export class SideButton {
  constructor(
    private readonly parts: SideParts,
    private readonly look: LookOf,
  ) {}

  show({ visible, live, label }: SideButtonView): void {
    this.parts.button.setVisible(visible);
    this.parts.label.setVisible(visible);
    if (label !== undefined) this.parts.label.setText(label);
    this.arm(live);
  }

  disarm(): void {
    this.arm(false);
  }

  private arm(live: boolean): void {
    const { button, label } = this.parts;
    const look = this.look(live);
    button.setTexture(look.texture);
    label.setColor(look.ink);
    if (live) button.setInteractive({ useHandCursor: true });
    else button.disableInteractive();
  }
}

export interface TurnControlActions {
  spin(): void;
  cards(): void;
  rest(): void;
}

interface ChipSpec {
  x: number;
  width: number;
  kind: ButtonKind;
  label: string;
}

function buildChip(scene: Phaser.Scene, spec: ChipSpec, onPress: () => void) {
  const shape = {
    kind: spec.kind,
    surface: 'paper' as const,
    width: spec.width,
    height: HUD_BUTTON_HEIGHT,
  };
  const look: LookOf = (live) => chipLook(scene, shape, live);
  const resting = look(true);
  const image = scene.add.image(spec.x, BUTTON_ROW_Y, resting.texture).on('pointerdown', onPress);
  const label = sheetText(
    scene,
    spec.x,
    BUTTON_ROW_Y,
    spec.label,
    TYPE.body,
    resting.ink,
  ).setOrigin(0.5);
  return { image, label, look };
}

function buildSpin(scene: Phaser.Scene, onPress: () => void): SpinButton {
  const spin = buildChip(
    scene,
    {
      x: SPIN_BUTTON_X,
      width: SPIN_BUTTON_WIDTH,
      kind: 'primary',
      label: spinControl('roll').label,
    },
    onPress,
  );
  return new SpinButton({ button: spin.image, label: spin.label }, scene.tweens, spin.look);
}

function buildSide(scene: Phaser.Scene, spec: ChipSpec, onPress: () => void): SideButton {
  const chip = buildChip(scene, spec, onPress);
  chip.image.setVisible(false);
  chip.label.setVisible(false);
  addPressEffect(scene, chip);
  return new SideButton({ button: chip.image, label: chip.label }, chip.look);
}

export function buildTurnControls(scene: Phaser.Scene, actions: TurnControlActions) {
  return {
    spin: buildSpin(scene, actions.spin),
    cards: buildSide(
      scene,
      { x: CARDS_BUTTON_X, width: CARDS_BUTTON_WIDTH, kind: 'secondary', label: 'カード' },
      actions.cards,
    ),
    rest: buildSide(
      scene,
      { x: REST_BUTTON_X, width: REST_BUTTON_WIDTH, kind: 'secondary', label: 'やすむ' },
      actions.rest,
    ),
  };
}
