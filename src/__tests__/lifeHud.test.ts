import { START_STATS, type Stats } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { Header } from '../ui/life/hud/header';
import { StatCard } from '../ui/life/hud/statCard';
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
  return { texts, bar, card: new StatCard({ texts, stressBar: bar }) };
}

describe('StatCard', () => {
  const stats: Stats = { ...START_STATS, money: 120, stress: 50 };

  it('writes every stat and fills the stress bar in proportion', () => {
    const { texts, bar, card } = statRig();

    card.render({ stats, stressRatio: 0.5, overLimit: false });

    expect(texts.money.text).toBe('120');
    expect(texts.stress.text).toBe('50');
    expect(bar.width).toBe(19);
  });

  it('turns the stress figure and bar red at the limit, and back', () => {
    const { texts, bar, card } = statRig();

    card.render({ stats, stressRatio: 1, overLimit: true });
    const warned = [texts.stress.color, bar.fill];
    card.render({ stats, stressRatio: 0.5, overLimit: false });

    expect(warned).not.toEqual([texts.stress.color, bar.fill]);
  });
});
