import { applyEffects, START_STATS, STAT_KEYS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { HEIGHT } from '../gameConfig';
import { OverlayPanel } from '../ui/life/overlay';
import { GAIN, LOSS } from '../ui/life/panelStyle';
import {
  EVENT_TEXT_Y,
  EventPanel,
  GRID_ROW_Y,
  STRESS_NOTE_Y,
  statCellCenter,
} from '../ui/life/panels/event';
import { DAY_INK_CSS } from '../ui/lifeChrome';
import { TIER_GLOW, TIER_THEME } from '../ui/lifeTheme';
import { TYPE } from '../ui/typeScale';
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
  it('draws only the stats the event moved, each with its value after the event', () => {
    const { parts, event } = setup();

    event.showStats(applyEffects(START_STATS, { smart: 25, stress: 10 }), {
      label: 'x',
      effects: { smart: 25, stress: 10 },
    });

    expect(parts.statCells.map((cell) => [cell.value.text, cell.delta.text])).toEqual([
      ['賢さ 25', '+25'],
      ['ストレス 10', '+10'],
      ['', ''],
      ['', ''],
      ['', ''],
      ['', ''],
    ]);
  });

  it('keeps a stat the event named even when it did not move', () => {
    const { parts, event } = setup();

    event.showStats(START_STATS, { label: 'x', effects: { smart: 0 } });

    expect([parts.statCells[0].value.text, parts.statCells[0].delta.text]).toEqual(['賢さ 0', '0']);
  });

  it('draws every moved stat in ink', () => {
    const { parts, event } = setup();

    event.showStats(applyEffects(START_STATS, { money: 300 }), {
      label: 'x',
      effects: { money: 300 },
    });

    expect(parts.statCells[0].value.color).toBe(DAY_INK_CSS);
  });

  it('colours a delta by whether it is good news, not by its sign', () => {
    const { parts, event } = setup();

    event.showStats(applyEffects(START_STATS, { money: -40, stress: -10 }), {
      label: 'x',
      effects: { money: -40, stress: -10 },
    });

    expect(parts.statCells[0].delta.color).toBe(LOSS);
    expect(parts.statCells[1].delta.color).toBe(GAIN);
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

    expect([parts.statCells[0].value.text, parts.statCells[0].delta.text]).toEqual([
      '賢さ 25',
      '+25',
    ]);
    expect(parts.statCells[1].value.text).toBe('');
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

    event.showLanding({ tier: 'great', stressNote: true, label: 'たからくじ', line: null });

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
    event.showLanding({ tier: 'good', stressNote: false, label: 'a', line: null });

    event.showLanding({ tier: null, stressNote: false, label: 'b', line: null });

    expect([parts.icon.visible, parts.band.visible, parts.stressNote.visible]).toEqual([
      false,
      false,
      false,
    ]);
  });
});

describe('event panel text layout', () => {
  it('keeps the partner line clear of the label and further from the stats', () => {
    const labelToLine = EVENT_TEXT_Y.line - EVENT_TEXT_Y.label;
    const lineToStats = GRID_ROW_Y[0] - EVENT_TEXT_Y.line;

    expect(labelToLine).toBeGreaterThanOrEqual((TYPE.label + TYPE.body) / 2 + 6);
    expect(lineToStats).toBeGreaterThanOrEqual(TYPE.body + 12);
  });

  it('starts the stat fx at the stat cells it flies from', () => {
    expect(statCellCenter(0).y).toBe(HEIGHT / 2 + GRID_ROW_Y[0]);
  });
});

describe('EventPanel.showLanding with a partner line', () => {
  const romance = { tier: 'great' as const, label: '初めての恋人' };

  it('shows the partner line under the label', () => {
    const { parts, event } = setup();

    event.showLanding({ ...romance, stressNote: false, line: 'みずき と つきあうことに' });

    expect(parts.line).toMatchObject({ text: 'みずき と つきあうことに', visible: true });
  });

  it('hides the line when there is none', () => {
    const { parts, event } = setup();
    event.showLanding({ ...romance, stressNote: false, line: 'みずき と つきあうことに' });

    event.showLanding({ ...romance, stressNote: false, line: null });

    expect(parts.line.visible).toBe(false);
  });

  it('keeps the stress note under the label when there is no line', () => {
    const { parts, event } = setup();

    event.showLanding({ ...romance, stressNote: true, line: null });

    expect(parts.stressNote.y).toBe(STRESS_NOTE_Y.underLabel);
  });

  it('moves the stress note under the stats when the line takes its place', () => {
    const { parts, event } = setup();

    event.showLanding({ ...romance, stressNote: true, line: 'みずき と つきあうことに' });

    expect(parts.stressNote).toMatchObject({ visible: true, y: STRESS_NOTE_Y.underStats });
  });
});

describe('EventPanel.showOwner', () => {
  it('names the owner in their seat colour', () => {
    const { parts, event } = setup();

    event.showOwner('さくら のイベント', '#006edd');

    expect(parts.owner).toMatchObject({ text: 'さくら のイベント', color: '#006edd' });
  });
});

describe('EventPanel.showStats visibility', () => {
  it('shows the moved stats with their deltas and the others line at once', () => {
    const { parts, event } = setup();

    event.showStats(applyEffects(START_STATS, { money: 60 }), {
      label: 'x',
      effects: { money: 60 },
      others: { money: -20 },
    });

    expect(parts.statCells[0].value.visible).toBe(true);
    expect(parts.statCells[0].delta.visible).toBe(true);
    expect(parts.statCells[1].value.visible).toBe(false);
    expect(parts.statCells[1].delta.visible).toBe(false);
    expect(parts.others.visible).toBe(true);
  });

  it('hides the others line when the event touches nobody else', () => {
    const { parts, event } = setup();

    event.showStats(applyEffects(START_STATS, { money: 60 }), {
      label: 'x',
      effects: { money: 60 },
    });

    expect(parts.others.visible).toBe(false);
  });
});

describe('EventPanel.showButton', () => {
  it('hides and disarms the button when there is none', () => {
    const { parts, event } = setup();
    event.showButton({ label: 'とじる', spinner: false });

    event.showButton(null);

    expect([parts.next.visible, parts.next.interactive, parts.nextLabel.visible]).toEqual([
      false,
      false,
      false,
    ]);
    expect(parts.spinner.visible).toBe(false);
  });

  it('arms a labelled button', () => {
    const { parts, event } = setup();

    event.showButton({ label: 'とじる', spinner: false });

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

    event.showButton({ label: null, spinner: true });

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
    event.showButton({ label: null, spinner: true });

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
  it('gives each slot its own cell of the two-column grid, filling across then down', () => {
    const centers = STAT_KEYS.map((_, slot) => statCellCenter(slot));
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
