import { isGain, STAT_LABELS, type Tier } from '@aoharu/life-core';
import { WIDTH } from '../../gameConfig';
import { signed } from '../lifeEvent';
import { tileCenter } from '../lifeLayout';
import { TIER_GLOW } from '../lifeTheme';
import { DIE_FOOT_Y, DIE_X } from './die';
import { type FxCue, particleBudget } from './fxPlan';
import type { FxTweens } from './fxScene';
import { statSpot } from './hud/statCard';
import { GAIN, LOSS } from './panelStyle';
import { statCellCenter } from './panels/event';

const SHAKE_DURATION = 260;
const WIPE_DURATION = 340;
const SHAKE_INTENSITY = 0.008;
const DUST_RINGS = 2;
const DUST_STAGGER = 90;
const DUST_SPREAD = 2.2;
const DUST_DURATION = 380;
const GLOW_SWELL = 1.25;
const GLOW_DURATION = 560;
const CHIP_LEAD = 150;
const CHIP_STAGGER = 140;
const CHIP_FLIGHT = 520;
const CHIP_FADE = 180;

export interface FxMark {
  x: number;
  y: number;
  destroy(): void;
}

export interface FxPainter<M extends FxMark> {
  shake(duration: number, intensity: number): void;
  dust(x: number, y: number): M;
  glow(x: number, y: number, color: number): M;
  chip(x: number, y: number, text: string, color: string): M;
  wipe(stage: number): M;
}

export interface Cover {
  lift(): void;
}

export interface FxCard {
  flip(tier: Tier): void;
  burst(tier: Tier, cap: (requested: number) => number): void;
}

type ChipCue = Extract<FxCue, { kind: 'deltaChip' }>;

export class LifeFx<M extends FxMark> {
  constructor(
    private readonly scene: { tweens: FxTweens },
    private readonly painter: FxPainter<M>,
    private readonly card: FxCard,
    private readonly liveParticles: () => number,
  ) {}

  play(cues: FxCue[], square: number): void {
    const chips = cues.filter((cue): cue is ChipCue => cue.kind === 'deltaChip');
    chips.forEach((chip, index) => {
      this.chip(chip, index);
    });
    for (const cue of cues) this.playMark(cue, square);
  }

  private playMark(cue: FxCue, square: number): void {
    switch (cue.kind) {
      case 'shake':
        this.painter.shake(SHAKE_DURATION, SHAKE_INTENSITY);
        return;
      case 'dust':
        this.dust();
        return;
      case 'glow':
        this.glow(square, cue.tier);
        return;
      case 'flip':
        this.card.flip(cue.tier);
        return;
      case 'burst':
        this.card.burst(cue.tier, (requested) => particleBudget(this.liveParticles(), requested));
        return;
      case 'deltaChip':
      case 'stageWipe':
        return;
    }
  }

  cover(stage: number): Cover {
    const mark = this.painter.wipe(stage);
    mark.x = -WIDTH;
    const sweepIn = this.scene.tweens.add({
      targets: mark,
      x: 0,
      duration: WIPE_DURATION,
      ease: 'Cubic.easeOut',
    });
    let lifted = false;
    return {
      lift: () => {
        if (lifted) return;
        lifted = true;
        sweepIn.remove();
        this.scene.tweens.add({
          targets: mark,
          x: WIDTH,
          duration: WIPE_DURATION,
          ease: 'Cubic.easeIn',
          onComplete: () => mark.destroy(),
        });
      },
    };
  }

  private dust(): void {
    for (let ring = 0; ring < DUST_RINGS; ring++) {
      this.fadeOut(this.painter.dust(DIE_X, DIE_FOOT_Y), {
        scale: DUST_SPREAD,
        delay: ring * DUST_STAGGER,
        duration: DUST_DURATION,
        ease: 'Cubic.easeOut',
      });
    }
  }

  private glow(square: number, tier: Tier): void {
    const { x, y } = tileCenter(square);
    this.fadeOut(this.painter.glow(x, y, TIER_GLOW[tier]), {
      scale: GLOW_SWELL,
      duration: GLOW_DURATION,
      ease: 'Sine.easeOut',
    });
  }

  private chip({ stat, amount, slot }: ChipCue, index: number): void {
    const start = statCellCenter(slot);
    const color = isGain(stat, amount) ? GAIN : LOSS;
    const mark = this.painter.chip(
      start.x,
      start.y,
      `${STAT_LABELS[stat]} ${signed(amount)}`,
      color,
    );
    const spot = statSpot(stat);
    this.scene.tweens.add({
      targets: mark,
      x: spot.x,
      y: spot.y,
      delay: CHIP_LEAD + index * CHIP_STAGGER,
      duration: CHIP_FLIGHT,
      ease: 'Cubic.easeIn',
      onComplete: () => this.fadeOut(mark, { duration: CHIP_FADE }),
    });
  }

  private fadeOut(mark: M, motion: Record<string, number | string>): void {
    this.scene.tweens.add({
      targets: mark,
      alpha: 0,
      ...motion,
      onComplete: () => mark.destroy(),
    });
  }
}
