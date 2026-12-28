import { START_STATS, type Stats } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { Header } from '../ui/life/hud/header';
import { STATUS_HINT, STRESS_HINT } from '../ui/life/hud/hudView';
import { StatCard } from '../ui/life/hud/statCard';
import { CARD_STRESS_WARN } from '../ui/life/layout';
import { PAWN_TEXTURES } from '../ui/lifeTextures';
import { PLAYER_COLORS } from '../ui/playerColors';
import { TYPE } from '../ui/typeScale';
import { fakeRowText, fakeText } from './support/lifeBuilders';

function headerRig() {
  const turn = fakeRowText();
  const stage = fakeText();
  const portrait = {
    texture: '',
    setTexture(key: string) {
      this.texture = key;
      return this;
    },
  };
  const ring = {
    stroke: [0, 0],
    setStrokeStyle(width: number, color: number) {
      this.stroke = [width, color];
      return this;
    },
  };
  return { turn, stage, portrait, ring, header: new Header({ turn, stage, portrait, ring }) };
}

describe('Header', () => {
  it('shows the turn line in its size, with the portrait and ring of the player’s seat', () => {
    const { turn, portrait, ring, header } = headerRig();

    header.showTurn({ text: 'ひろ のばん', size: TYPE.caption, portrait: 0 }, 2);

    expect([turn.text, turn.fontSize]).toEqual(['ひろ のばん', TYPE.caption]);
    expect(portrait.texture).toBe(PAWN_TEXTURES[2]);
    expect(ring.stroke[1]).toBe(PLAYER_COLORS[2]);
  });

  it('shows a notice in the large size', () => {
    const { turn, header } = headerRig();
    turn.setFontSize(TYPE.caption);

    header.notice('エラー');

    expect([turn.text, turn.fontSize]).toEqual(['エラー', TYPE.label]);
  });

  it('titles the stage', () => {
    const { stage, header } = headerRig();

    header.showStage('大学');

    expect(stage.text).toBe('大学');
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
