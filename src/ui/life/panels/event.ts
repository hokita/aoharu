import type { LifeEvent, Tier } from '@aoharu/life-core';
import { isGain, STAT_KEYS, STAT_LABELS, type Stats, statLines } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { HEIGHT, WIDTH } from '../../../gameConfig';
import { type Repaintable, repaintText } from '../../fontReady';
import { addPressEffect, DAY_INK_CSS, makeButton, type OverlayTweens } from '../../lifeChrome';
import { type EventButton, othersLine, STRESS_NOTE, signed } from '../../lifeEvent';
import { ensureRoundedRect, SPINNER_TEXTURE } from '../../lifeTextures';
import { TIER_GLOW, TIER_THEME } from '../../lifeTheme';
import { px, TYPE } from '../../typeScale';
import type { Removable } from '../fxScene';
import { glowHalo, type Halo } from '../halo';
import { buildOverlay, type Hittable, OverlayPanel } from '../overlay';
import { DIM, GAIN, LOSS, TEXT_STYLE } from '../panelStyle';
import { puffBurst, starBurst } from '../particles';

const SPINNER_TURN = 900;
const BURSTS: Partial<Record<Tier, { emitter: 'star' | 'puff'; count: number }>> = {
  great: { emitter: 'star', count: 26 },
  terrible: { emitter: 'puff', count: 18 },
};
const GRID_COLUMNS = 2;
const GRID_LABEL_X = [-150, 10];
const GRID_DELTA_X = [-10, 150];
export const GRID_ROW_Y = [-12, 18, 48];
const ICON_Y = -116;
export const EVENT_TEXT_Y = { label: -66, line: -42 } as const;
export const STRESS_NOTE_Y = { underLabel: -38, underStats: 78 } as const;
const FLIP_TILT = -10;
const FLIP_DURATION = 420;

export function statCellCenter(slot: number): { x: number; y: number } {
  const column = slot % GRID_COLUMNS;
  return {
    x: WIDTH / 2 + (GRID_LABEL_X[column] + GRID_DELTA_X[column]) / 2,
    y: HEIGHT / 2 + GRID_ROW_Y[Math.floor(slot / GRID_COLUMNS)],
  };
}

interface Showable {
  setVisible(visible: boolean): unknown;
}

interface Label extends Repaintable {
  setText(value: string): Label;
  setColor(color: string): Label;
  setVisible(visible: boolean): Label;
}

interface Icon extends Showable {
  setTexture(key: string): Icon;
  setTint(tint: number): Icon;
}

interface Movable extends Showable {
  setY(y: number): Movable;
}

interface Spinner extends Showable {
  setAngle(angle: number): Showable;
}

export interface EventParts {
  owner: Label;
  icon: Icon;
  band: Icon;
  label: Label;
  line: Label;
  stressNote: Movable;
  statCells: { value: Label; delta: Label }[];
  others: Label;
  next: Hittable & Showable;
  nextLabel: Label;
  spinner: Spinner;
  star: { explode(count: number): unknown };
  puff: { explode(count: number): unknown };
  frame: { setAngle(angle: number): unknown };
  halo: Halo;
}

export interface LandingView {
  tier: Tier | null;
  stressNote: boolean;
  label: string;
  line: string | null;
}

export class EventPanel {
  private swing: Removable | null = null;

  constructor(
    readonly panel: OverlayPanel,
    private readonly parts: EventParts,
    private readonly tweens: OverlayTweens,
    private readonly bandTexture: (tier: Tier) => string,
  ) {}

  showOwner(text: string, color: string): void {
    repaintText(this.parts.owner, text);
    this.parts.owner.setColor(color);
  }

  showLanding({ tier, stressNote, label, line }: LandingView): void {
    const { icon, band } = this.parts;
    if (tier) {
      icon.setTexture(TIER_THEME[tier].icon).setTint(TIER_THEME[tier].iconTint).setVisible(true);
      band.setTexture(this.bandTexture(tier)).setVisible(true);
    } else {
      icon.setVisible(false);
      band.setVisible(false);
    }
    this.parts.stressNote
      .setY(line === null ? STRESS_NOTE_Y.underLabel : STRESS_NOTE_Y.underStats)
      .setVisible(stressNote);
    this.parts.label.setText(label);
    this.parts.line.setText(line ?? '').setVisible(line !== null);
  }

  showStats(stats: Stats, event: LifeEvent | null): void {
    const moved = statLines(stats, event?.effects ?? {}).filter((line) => line.delta !== null);
    this.parts.statCells.forEach((cell, slot) => {
      const line = moved[slot];
      if (line?.delta == null) {
        cell.value.setText('').setVisible(false);
        cell.delta.setText('').setVisible(false);
        return;
      }
      cell.value
        .setText(`${STAT_LABELS[line.key]} ${line.value}`)
        .setColor(DAY_INK_CSS)
        .setVisible(true);
      cell.delta
        .setText(signed(line.delta))
        .setColor(isGain(line.key, line.delta) ? GAIN : LOSS)
        .setVisible(true);
    });
    const others = othersLine(event);
    this.parts.others.setText(others ?? '').setVisible(others !== null);
  }

  showButton(button: EventButton | null): void {
    const { next, nextLabel } = this.parts;
    if (button === null) {
      next.setVisible(false);
      next.disableInteractive();
      nextLabel.setVisible(false);
      this.setSpinnerActive(false);
      return;
    }
    next.setVisible(true);
    this.setSpinnerActive(button.spinner);
    if (button.spinner) next.disableInteractive();
    else next.setInteractive({ useHandCursor: true });

    nextLabel.setVisible(button.label !== null);
    if (button.label !== null) repaintText(nextLabel, button.label);
  }

  setActive(active: boolean): void {
    this.panel.setActive(active);
    if (active) return;
    this.disarmNext();
    this.setSpinnerActive(false);
    this.settle();
  }

  disarmNext(): void {
    this.parts.next.disableInteractive();
  }

  burst(tier: Tier, cap: (requested: number) => number): void {
    const burst = BURSTS[tier];
    if (burst === undefined) return;
    const granted = cap(burst.count);
    if (granted > 0) this.parts[burst.emitter].explode(granted);
  }

  flip(tier: Tier): void {
    const { frame, halo } = this.parts;
    this.swing?.remove();
    frame.setAngle(FLIP_TILT);
    halo.show(TIER_GLOW[tier]);
    this.swing = this.tweens.add({
      targets: frame,
      angle: 0,
      duration: FLIP_DURATION,
      ease: 'Back.easeOut',
    });
  }

  private settle(): void {
    this.swing?.remove();
    this.swing = null;
    this.parts.frame.setAngle(0);
    this.parts.halo.hide();
  }

  private setSpinnerActive(active: boolean): void {
    const { spinner } = this.parts;
    this.tweens.killTweensOf(spinner);
    spinner.setAngle(0).setVisible(active);
    if (!active) return;
    this.tweens.add({
      targets: spinner,
      angle: 360,
      duration: SPINNER_TURN,
      repeat: -1,
      ease: 'Linear',
    });
  }
}

function bandTextureOf(scene: Phaser.Scene): (tier: Tier) => string {
  return (tier) => {
    const theme = TIER_THEME[tier];
    return ensureRoundedRect(scene, `life-band-${tier}`, 320, 84, 16, {
      fill: theme.fill,
      stroke: theme.stroke,
      shadow: false,
    });
  };
}

function buildStatCells(scene: Phaser.Scene) {
  return STAT_KEYS.map((_, index) => {
    const column = index % GRID_COLUMNS;
    const y = GRID_ROW_Y[Math.floor(index / GRID_COLUMNS)];
    const text = (x: number) =>
      scene.add.text(x, y, '', { ...TEXT_STYLE, fontSize: px(TYPE.body) });
    return {
      value: text(GRID_LABEL_X[column]).setOrigin(0, 0.5),
      delta: text(GRID_DELTA_X[column]).setOrigin(1, 0.5),
    };
  });
}

function buildHeading(scene: Phaser.Scene, bandTexture: (tier: Tier) => string) {
  return {
    band: scene.add.image(0, -124, bandTexture('good')),
    owner: scene.add.text(0, -152, '', { ...TEXT_STYLE, fontSize: px(TYPE.label) }).setOrigin(0.5),
    icon: scene.add.image(0, ICON_Y, TIER_THEME.good.icon).setDisplaySize(44, 44),
    label: scene.add
      .text(0, EVENT_TEXT_Y.label, '', { ...TEXT_STYLE, fontSize: px(TYPE.label), align: 'center' })
      .setOrigin(0.5),
    line: scene.add
      .text(0, EVENT_TEXT_Y.line, '', { ...TEXT_STYLE, fontSize: px(TYPE.body), align: 'center' })
      .setOrigin(0.5)
      .setVisible(false),
    stressNote: scene.add
      .text(0, STRESS_NOTE_Y.underLabel, STRESS_NOTE, { ...TEXT_STYLE, fontSize: px(TYPE.caption) })
      .setOrigin(0.5)
      .setColor(LOSS)
      .setVisible(false),
  };
}

export function buildEventPanel(scene: Phaser.Scene, onNext: () => void): EventPanel {
  const bandTexture = bandTextureOf(scene);
  const heading = buildHeading(scene, bandTexture);
  const statCells = buildStatCells(scene);
  const others = scene.add
    .text(0, 78, '', { ...TEXT_STYLE, fontSize: px(TYPE.body), color: DIM })
    .setOrigin(0.5)
    .setVisible(false);
  const next = makeButton(scene, 0, 118, 220, 52, 'とじる', 'primary', TYPE.label);
  next.image.on('pointerdown', onNext);
  addPressEffect(scene, next);
  const spinner = scene.add.image(0, 118, SPINNER_TEXTURE).setVisible(false);
  const star = starBurst(scene, 0, ICON_Y);
  const puff = puffBurst(scene, 0, ICON_Y);

  const overlay = buildOverlay(scene, { key: 'life-panel-event', width: WIDTH - 80, height: 340 }, [
    heading.band,
    heading.owner,
    heading.icon,
    heading.label,
    heading.line,
    heading.stressNote,
    ...statCells.flatMap((cell) => [cell.value, cell.delta]),
    others,
    next.image,
    next.label,
    spinner,
    star,
    puff,
  ]);
  const parts = {
    ...heading,
    statCells,
    others,
    next: next.image,
    nextLabel: next.label,
    spinner,
    star,
    puff,
    frame: overlay.inner,
    halo: glowHalo(overlay.panel),
  };
  return new EventPanel(new OverlayPanel(scene, overlay, []), parts, scene.tweens, bandTexture);
}
