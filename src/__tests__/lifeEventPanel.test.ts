import { applyEffects, START_STATS, STAT_KEYS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { OverlayPanel } from '../ui/life/overlay';
import { GAIN, LOSS } from '../ui/life/panelStyle';
import { EventPanel, statCellCenter } from '../ui/life/panels/event';
import { DAY_INK_CSS, DIM_INK_CSS } from '../ui/lifeChrome';
import { TIER_GLOW, TIER_THEME } from '../ui/lifeTheme';
import { fakeFxScene } from './support/fakeFxScene';
import { fakeEventParts, fakeOverlayParts } from './support/lifeBuilders';

function setup() {
  const fx = fakeFxScene();
  const overlay = fakeOverlayParts();
  const parts = fakeEventParts();
  const event = new EventPanel(
    new OverlayPanel(fx.scene, overlay, []),
    parts,
    fx.scene.tweens,
    (tier) => `band-${tier}`,
  );
  return { fx, overlay, parts, event };
}

describe('EventPanel.showStats', () => {
  it('draws all six stats, not only the ones the event touched', () => {
    const { parts, event } = setup();

    event.showStats(applyEffects(START_STATS, { money: 300 }), {
      label: 'x',
      effects: { money: 300 },
    });

    expect(parts.statCells.map((cell) => cell.value.text)).toEqual([
      'お金 400',
      '賢さ 0',
      '美容 0',
      '芸術 0',
      '運動 0',
      'ストレス 0',
    ]);
  });

  it('hangs a signed delta off the stats the event moved, and nothing off the rest', () => {
    const { parts, event } = setup();

    event.showStats(applyEffects(START_STATS, { money: 300, stress: -10 }), {
      label: 'x',
      effects: { money: 300, stress: -10 },
    });

    expect(parts.statCells[0].delta).toMatchObject({ text: '+300', visible: true });
    expect(parts.statCells[5].delta.text).toBe('-10');
    expect(parts.statCells[1].delta).toMatchObject({ text: '', visible: false });
  });

  it('colours a delta by whether it is good news, not by its sign', () => {
    const { parts, event } = setup();

    event.showStats(applyEffects(START_STATS, { money: -40, stress: -10 }), {
      label: 'x',
      effects: { money: -40, stress: -10 },
    });

    expect(parts.statCells[0].delta.color).toBe(LOSS);
    expect(parts.statCells[5].delta.color).toBe(GAIN);
  });

  it('dims the stats the event left alone', () => {
    const { parts, event } = setup();

    event.showStats(applyEffects(START_STATS, { money: 300 }), {
      label: 'x',
      effects: { money: 300 },
    });

    expect(parts.statCells[0].value.color).toBe(DAY_INK_CSS);
    expect(parts.statCells[1].value.color).toBe(DIM_INK_CSS);
  });

  it('rewrites every cell on a second event', () => {
    const { parts, event } = setup();

    event.showStats(applyEffects(START_STATS, { money: 300 }), {
      label: 'x',
      effects: { money: 300 },
    });
    event.showStats(applyEffects(START_STATS, { smart: 25 }), {
      label: 'x',
      effects: { smart: 25 },
    });

    expect(parts.statCells[0].delta).toMatchObject({ text: '', visible: false });
    expect(parts.statCells[1].delta.text).toBe('+25');
  });

  it('writes the crowd line for an interaction event, and blanks it otherwise', () => {
    const { parts, event } = setup();

    event.showStats(applyEffects(START_STATS, { money: 60 }), {
      label: 'x',
      effects: { money: 60 },
      others: { money: -20 },
    });
    expect(parts.others.text).toBe('みんな お金 -20');

    event.showStats(applyEffects(START_STATS, { smart: 25 }), {
      label: 'x',
      effects: { smart: 25 },
    });
    expect(parts.others.text).toBe('');
  });
});

describe('EventPanel.showLanding', () => {
  it('shows the tier icon and band, the label and the stress note', () => {
    const { parts, event } = setup();

    event.showLanding({ tier: 'great', stressNote: true, label: 'たからくじ' });

    expect(parts.icon).toMatchObject({
      texture: TIER_THEME.great.icon,
      tint: TIER_THEME.great.iconTint,
      visible: true,
    });
    expect(parts.band).toMatchObject({ texture: 'band-great', visible: true });
    expect(parts.label.text).toBe('たからくじ');
    expect(parts.stressNote.visible).toBe(true);
  });

  it('hides the icon and band for a square with no tier', () => {
    const { parts, event } = setup();
    event.showLanding({ tier: 'good', stressNote: false, label: 'a' });

    event.showLanding({ tier: null, stressNote: false, label: 'b' });

    expect([parts.icon.visible, parts.band.visible, parts.stressNote.visible]).toEqual([
      false,
      false,
      false,
    ]);
  });
});

describe('EventPanel.showOwner', () => {
  it('names the owner in their seat colour', () => {
    const { parts, event } = setup();

    event.showOwner('さくら のイベント', '#006edd');

    expect(parts.owner).toMatchObject({ text: 'さくら のイベント', color: '#006edd' });
  });
});

describe('EventPanel.showPhase', () => {
  it('hides the stats before the reveal and shows them after, with their deltas', () => {
    const { parts, event } = setup();
    event.showStats(applyEffects(START_STATS, { money: 60 }), {
      label: 'x',
      effects: { money: 60 },
      others: { money: -20 },
    });

    event.showPhase({ showStats: false, button: null });
    expect(parts.statCells[0].value.visible).toBe(false);
    expect(parts.others.visible).toBe(false);

    event.showPhase({ showStats: true, button: null });
    expect(parts.statCells[0].value.visible).toBe(true);
    expect(parts.statCells[0].delta.visible).toBe(true);
    expect(parts.statCells[1].delta.visible).toBe(false);
    expect(parts.others.visible).toBe(true);
  });

  it('hides and disarms the button when there is none', () => {
    const { parts, event } = setup();
    event.showPhase({ showStats: true, button: { label: 'つぎへ', spinner: false } });

    event.showPhase({ showStats: true, button: null });

    expect([parts.next.visible, parts.next.interactive, parts.nextLabel.visible]).toEqual([
      false,
      false,
      false,
    ]);
    expect(parts.spinner.visible).toBe(false);
  });

  it('arms a labelled button', () => {
    const { parts, event } = setup();

    event.showPhase({ showStats: true, button: { label: 'とじる', spinner: false } });

    expect([parts.next.visible, parts.next.interactive, parts.next.cursor]).toEqual([
      true,
      true,
      true,
    ]);
    expect(parts.nextLabel).toMatchObject({ text: 'とじる', visible: true });
    expect(parts.spinner.visible).toBe(false);
  });

  it('swaps the label for a turning spinner while the write is in flight', () => {
    const { fx, parts, event } = setup();

    event.showPhase({ showStats: true, button: { label: null, spinner: true } });

    expect([parts.next.visible, parts.next.interactive, parts.nextLabel.visible]).toEqual([
      true,
      false,
      false,
    ]);
    expect(parts.spinner.visible).toBe(true);
    expect(fx.liveTweens()).toBe(1);
  });
});

describe('EventPanel.setActive', () => {
  it('opens with nothing armed until a phase is shown', () => {
    const { overlay, parts, event } = setup();

    event.setActive(true);

    expect(overlay.ui.visible).toBe(true);
    expect(parts.next.interactive).toBe(false);
  });

  it('disarms the button and stops the spinner when it closes', () => {
    const { fx, overlay, parts, event } = setup();
    event.setActive(true);
    event.showPhase({ showStats: true, button: { label: null, spinner: true } });

    event.setActive(false);

    expect(overlay.ui.visible).toBe(false);
    expect([parts.next.interactive, parts.spinner.visible]).toEqual([false, false]);
    expect(fx.liveTweens()).toBe(0);
  });
});

describe('EventPanel.burst', () => {
  const whole = (requested: number) => requested;

  it('throws stars for a great square and a puff for a terrible one', () => {
    const { parts, event } = setup();

    event.burst('great', whole);
    event.burst('terrible', whole);
    event.burst('good', whole);

    expect(parts.star.explode).toHaveBeenCalledExactlyOnceWith(26);
    expect(parts.puff.explode).toHaveBeenCalledExactlyOnceWith(18);
  });

  it('throws only what the particle cap grants', () => {
    const { parts, event } = setup();

    event.burst('great', (requested) => requested - 20);

    expect(parts.star.explode).toHaveBeenCalledExactlyOnceWith(6);
  });

  it('throws nothing when the cap grants nothing', () => {
    const { parts, event } = setup();

    event.burst('terrible', () => 0);

    expect(parts.puff.explode).not.toHaveBeenCalled();
  });
});

describe('statCellCenter', () => {
  it('puts each stat in its own cell of the two-column grid on the card', () => {
    const centers = STAT_KEYS.map((key) => statCellCenter(key));
    expect(new Set(centers.map(({ x, y }) => `${x},${y}`)).size).toBe(STAT_KEYS.length);
    expect(centers[0].y).toBe(centers[1].y);
    expect(centers[0].x).toBeLessThan(centers[1].x);
    expect(centers[2].y).toBeGreaterThan(centers[0].y);
  });
});

describe('EventPanel.flip', () => {
  it('swings the card in from a tilt to upright, haloed in the tier colour', () => {
    const { fx, parts, event } = setup();

    event.flip('terrible');
    expect(parts.frame.angle).toBeLessThan(0);
    expect(parts.halo.color).toBe(TIER_GLOW.terrible);

    fx.finishTweens();
    expect(parts.frame.angle).toBe(0);
  });

  it('rests the card upright with no halo when the panel closes mid-swing', () => {
    const { fx, parts, event } = setup();
    event.setActive(true);
    event.flip('great');

    event.setActive(false);

    expect(parts.frame.angle).toBe(0);
    expect(parts.halo.color).toBeNull();
    expect(
      fx.tweens.filter((tween) => !tween.removed && tween.config.targets === parts.frame),
    ).toEqual([]);
  });
});
