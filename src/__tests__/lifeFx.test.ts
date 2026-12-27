import type { Tier } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { WIDTH } from '../gameConfig';
import { DIE_FOOT_Y, DIE_X } from '../ui/life/die';
import { LifeFx } from '../ui/life/fx';
import type { FxCue } from '../ui/life/fxPlan';
import { statSpot } from '../ui/life/hud/statCard';
import { GAIN, LOSS } from '../ui/life/panelStyle';
import { statCellCenter } from '../ui/life/panels/event';
import { tileCenter } from '../ui/lifeLayout';
import { TIER_GLOW } from '../ui/lifeTheme';
import { FakeSprite, fakeFxScene } from './support/fakeFxScene';

interface Drawn {
  kind: 'dust' | 'glow' | 'chip' | 'wipe';
  sprite: FakeSprite;
  color?: number | string;
  text?: string;
}

function setup(live = 0) {
  const fx = fakeFxScene();
  const drawn: Drawn[] = [];
  const draw = (kind: Drawn['kind'], x: number, y: number, extra: Partial<Drawn> = {}) => {
    const sprite = new FakeSprite(x, y);
    drawn.push({ kind, sprite, ...extra });
    return sprite;
  };
  const painter = {
    shake: vi.fn(),
    dust: (x: number, y: number) => draw('dust', x, y),
    glow: (x: number, y: number, color: number) => draw('glow', x, y, { color }),
    chip: (x: number, y: number, text: string, color: string) =>
      draw('chip', x, y, { text, color }),
    wipe: (stage: number) => draw('wipe', 0, 0, { color: stage }),
  };
  const card = { flip: vi.fn(), burst: vi.fn() };
  const lifeFx = new LifeFx(fx.scene, painter, card, () => live);
  const play = (cues: FxCue[], square = 5) => lifeFx.play(cues, square);
  return { fx, drawn, painter, card, play, lifeFx };
}

const of = (drawn: Drawn[], kind: Drawn['kind']) => drawn.filter((mark) => mark.kind === kind);

describe('LifeFx', () => {
  it('plays nothing for no cues', () => {
    const { fx, drawn, painter, card, play } = setup();
    play([]);
    expect(drawn).toEqual([]);
    expect(painter.shake).not.toHaveBeenCalled();
    expect(card.flip).not.toHaveBeenCalled();
    expect(fx.liveTweens()).toBe(0);
  });

  it('shakes the camera briefly', () => {
    const { painter, play } = setup();
    play([{ kind: 'shake' }]);
    expect(painter.shake).toHaveBeenCalledTimes(1);
    const [duration, intensity] = painter.shake.mock.calls[0];
    expect(duration).toBeGreaterThan(0);
    expect(intensity).toBeGreaterThan(0);
  });

  it('spreads dust rings from the foot of the die, then clears them', () => {
    const { fx, drawn, play } = setup();
    play([{ kind: 'dust' }]);
    const dust = of(drawn, 'dust');
    expect(dust.length).toBeGreaterThan(0);
    for (const { sprite } of dust) expect([sprite.x, sprite.y]).toEqual([DIE_X, DIE_FOOT_Y]);

    fx.finishTweens();
    expect(dust.every(({ sprite }) => sprite.destroyed)).toBe(true);
  });

  it.each([
    ['terrible', 0xe8695f],
    ['great', 0xf6c344],
  ] as const)('glows the landing square in the %s colour, then clears it', (tier, color) => {
    const { fx, drawn, play } = setup();
    play([{ kind: 'glow', tier }], 7);
    const [glow] = of(drawn, 'glow');
    const center = tileCenter(7);
    expect([glow.sprite.x, glow.sprite.y]).toEqual([center.x, center.y]);
    expect(glow.color).toBe(color);
    expect(TIER_GLOW[tier]).toBe(color);

    fx.finishTweens();
    expect(glow.sprite.destroyed).toBe(true);
  });

  it('flies each stat chip from its cell on the event card to its spot on the stat card, one after another', () => {
    const { fx, drawn, play } = setup();
    play([
      { kind: 'deltaChip', stat: 'sport', amount: -25, slot: 0 },
      { kind: 'deltaChip', stat: 'art', amount: 5, slot: 2 },
    ]);
    const chips = of(drawn, 'chip');
    expect(chips.map(({ text, color }) => [text, color])).toEqual([
      ['運動 -25', LOSS],
      ['芸術 +5', GAIN],
    ]);
    const delays = chips.map(({ sprite }) => {
      const flight = fx.tweens.find((tween) => tween.config.targets === sprite);
      return Number(flight?.config.delay ?? 0);
    });
    expect(delays[1]).toBeGreaterThan(delays[0]);

    expect([chips[1].sprite.x, chips[1].sprite.y]).toEqual([
      statCellCenter(2).x,
      statCellCenter(2).y,
    ]);
    const sport = fx.tweens.find((tween) => tween.config.targets === chips[0].sprite);
    expect([sport?.config.x, sport?.config.y]).toEqual([statSpot('sport').x, statSpot('sport').y]);

    fx.finishTweens();
    expect(chips.every(({ sprite }) => sprite.destroyed)).toBe(true);
  });

  it('colours a stress rise as a loss', () => {
    const { drawn, play } = setup();
    play([{ kind: 'deltaChip', stat: 'stress', amount: 10, slot: 0 }]);
    expect(of(drawn, 'chip')[0].color).toBe(LOSS);
  });

  it('hands the flip to the event card with its tier', () => {
    const { card, play } = setup();
    play([{ kind: 'flip', tier: 'bad' }]);
    expect(card.flip).toHaveBeenCalledExactlyOnceWith('bad');
  });

  it.each([
    [0, 50, 50],
    [100, 50, 20],
    [130, 50, 0],
  ])('bursts within the live particle budget (%i live, %i asked → %i)', (live, asked, granted) => {
    const { card, play } = setup(live);
    play([{ kind: 'burst', tier: 'great' satisfies Tier }]);
    const [tier, cap] = card.burst.mock.calls[0];
    expect(tier).toBe('great');
    expect(cap(asked)).toBe(granted);
  });
});

describe('LifeFx.cover', () => {
  it('sweeps the new stage in from the left until it covers the screen', () => {
    const { fx, drawn, lifeFx } = setup();
    lifeFx.cover(2);
    const [wipe] = of(drawn, 'wipe');
    expect(wipe.color).toBe(2);
    expect(wipe.sprite.x).toBe(-WIDTH);

    fx.finishTweens();
    expect(wipe.sprite.x).toBe(0);
    expect(wipe.sprite.destroyed).toBe(false);
  });

  it('sweeps off to the right when lifted, then clears itself', () => {
    const { fx, drawn, lifeFx } = setup();
    const cover = lifeFx.cover(3);
    fx.finishTweens();

    cover.lift();
    fx.finishTweens();

    const [wipe] = of(drawn, 'wipe');
    expect(wipe.sprite.x).toBe(WIDTH);
    expect(wipe.sprite.destroyed).toBe(true);
  });

  it('lifts from wherever it is if the sweep in is cut short', () => {
    const { fx, drawn, lifeFx } = setup();
    const cover = lifeFx.cover(1);

    cover.lift();
    fx.finishTweens();

    const [wipe] = of(drawn, 'wipe');
    expect(wipe.sprite.x).toBe(WIDTH);
    expect(wipe.sprite.destroyed).toBe(true);
  });
});
