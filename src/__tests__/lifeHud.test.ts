import { MAX_NAME_LENGTH, START_STATS, type Stats } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { Header } from '../ui/life/hud/header';
import { STATUS_HINT, STRESS_HINT } from '../ui/life/hud/hudView';
import { StatCard } from '../ui/life/hud/statCard';
import { CARD_STRESS_WARN, TURN_TEXT_WIDTH } from '../ui/life/layout';
import { PLAYER_COLORS } from '../ui/playerColors';
import { TYPE } from '../ui/typeScale';
import { fakeRowText, fakeText } from './support/lifeBuilders';

function headerRig() {
  const turn = fakeRowText();
  Object.defineProperty(turn, 'width', { get: () => turn.text.length * turn.fontSize });
  const stage = fakeText();
  const dot = {
    fill: 0,
    setFillStyle(color: number) {
      this.fill = color;
      return this;
    },
  };
  return { turn, stage, dot, header: new Header({ turn, stage, dot }) };
}

describe('Header', () => {
  it('shows the turn line in its size, marked in the colour of the player’s seat', () => {
    const { turn, dot, header } = headerRig();

    header.showTurn({ text: 'ひろ のばん', size: TYPE.caption, player: 0 }, 2);

    expect([turn.text, turn.fontSize]).toEqual(['ひろ のばん', TYPE.caption]);
    expect(dot.fill).toBe(PLAYER_COLORS[2]);
  });

  it('shrinks the turn line of the longest name until it fits beside the pause button', () => {
    const { turn, header } = headerRig();
    const longest = `${'Ｗ'.repeat(MAX_NAME_LENGTH)} のばん`;

    header.showTurn({ text: longest, size: TYPE.label, player: 0 }, 0);

    expect(turn.text).toBe(longest);
    expect(turn.fontSize).toBeLessThan(TYPE.label);
    expect(turn.width).toBeLessThanOrEqual(TURN_TEXT_WIDTH);
  });

  it('shows a notice in the large size', () => {
    const { turn, header } = headerRig();
    turn.setFontSize(TYPE.caption);

    header.notice('エラー');

    expect([turn.text, turn.fontSize]).toEqual(['エラー', TYPE.label]);
  });

  it('titles the stage under the game’s name', () => {
    const { stage, header } = headerRig();

    header.showStage('大学');

    expect(stage.text).toBe('青春 · 大学');
  });
});

function statRig() {
  const texts = {
    money: fakeRowText(),
    smart: fakeRowText(),
    beauty: fakeRowText(),
    art: fakeRowText(),
    sport: fakeRowText(),
    stress: fakeRowText(),
  };
  const stressLabel = fakeRowText();
  const hint = fakeRowText();
  const bar = {
    width: 0,
    fill: 0,
    setSize(width: number) {
      this.width = width;
      return this;
    },
    setFillStyle(fill: number) {
      this.fill = fill;
      return this;
    },
  };
  return {
    texts,
    bar,
    stressLabel,
    hint,
    card: new StatCard({ texts, stressBar: bar, stressLabel, hint }),
  };
}

describe('StatCard', () => {
  const stats: Stats = { ...START_STATS, money: 120, stress: 50 };
  const calm = { stats, stressRatio: 0.5, overLimit: false, hint: STATUS_HINT };
  const strained = { stats, stressRatio: 1, overLimit: true, hint: STRESS_HINT };

  it('writes every stat and fills the stress bar in proportion', () => {
    const { texts, bar, card } = statRig();

    card.render(calm);

    expect(texts.money.text).toBe('120');
    expect(texts.stress.text).toBe('50');
    expect(bar.width).toBe(19);
  });

  it('turns the stress figure and bar red at the limit, and back', () => {
    const { texts, bar, card } = statRig();

    card.render(strained);
    const warned = [texts.stress.color, bar.fill];
    card.render(calm);

    expect(warned).not.toEqual([texts.stress.color, bar.fill]);
  });

  it('labels the stress stat in the warning colour at the limit, and back', () => {
    const { stressLabel, card } = statRig();

    card.render(strained);
    const warned = stressLabel.color;
    card.render(calm);

    expect(warned).toBe(CARD_STRESS_WARN);
    expect(stressLabel.color).not.toBe(CARD_STRESS_WARN);
  });

  it('swaps the caption for the stress hint in the warning colour, and back', () => {
    const { hint, card } = statRig();

    card.render(strained);
    const warned = [hint.text, hint.color];
    card.render(calm);

    expect(warned).toEqual([STRESS_HINT, CARD_STRESS_WARN]);
    expect(hint.text).toBe(STATUS_HINT);
    expect(hint.color).not.toBe(CARD_STRESS_WARN);
  });
});
