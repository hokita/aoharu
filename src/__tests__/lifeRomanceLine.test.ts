import {
  PARTNER_NAMES,
  partnerNameAfter,
  ROMANCE_GLYPHS,
  ROMANCE_STAGES,
  type RomanceEvent,
  romanceLine,
  TIERS,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';

const allEvents: RomanceEvent[] = ROMANCE_STAGES.flatMap((stage) =>
  TIERS.flatMap((tier) => stage[tier]),
);

function romance(label: string): RomanceEvent {
  const event = allEvents.find((candidate) => candidate.label === label);
  if (event === undefined) throw new Error(`no romance event ${label}`);
  return event;
}

const fresh = () => 'なつき';

describe('romanceLine', () => {
  it.each([
    ['初めての恋人', 'みずき と つきあうことに'],
    ['はじめてのデート', 'みずき と はじめてのデート'],
    ['初恋やぶれる', 'みずき に ふられた'],
    ['運命の出会い', 'みずき と であった'],
    ['文化祭をふたりで', 'みずき と 文化祭をまわった'],
    ['大失恋', 'みずき に ふられた'],
    ['卒業式で告白される', 'みずき に 告白された'],
    ['いっしょに勉強する', 'みずき と いっしょに勉強'],
    ['受験前に破局', 'みずき と わかれた'],
    ['キャンパスで恋におちる', 'みずき と 恋におちた'],
    ['デートがうまくいく', 'みずき と のデート、大成功'],
    ['大失恋する', 'みずき に ふられた'],
    ['運命の人に出会う', 'みずき と であった'],
    ['プロポーズ成功、結婚！', 'みずき と 結婚！'],
    ['赤ちゃんが生まれる', 'みずき との 赤ちゃん'],
    ['破局してしまう', 'みずき と わかれた'],
  ])('reads %s as %s', (label, line) => {
    expect(romanceLine(label, 'みずき')).toBe(line);
  });

  it('has a line for every romance event', () => {
    for (const event of allEvents) expect(romanceLine(event.label, 'みずき')).not.toBeNull();
  });

  it('has no line for an event that is not romance', () => {
    expect(romanceLine('おこづかい', 'みずき')).toBeNull();
  });
});

describe('partnerNameAfter', () => {
  it('names a new partner', () => {
    expect(partnerNameAfter(romance('初めての恋人'), null, fresh)).toBe('なつき');
  });

  it('keeps the name through a date, a wedding and a baby', () => {
    for (const label of ['はじめてのデート', 'プロポーズ成功、結婚！', '赤ちゃんが生まれる']) {
      expect(partnerNameAfter(romance(label), 'みずき', fresh)).toBe('みずき');
    }
  });

  it('clears the name on a break-up', () => {
    expect(partnerNameAfter(romance('初恋やぶれる'), 'みずき', fresh)).toBeNull();
  });

  it('names a partner from before names existed at their next event', () => {
    expect(partnerNameAfter(romance('赤ちゃんが生まれる'), null, fresh)).toBe('なつき');
  });
});

describe('ROMANCE_GLYPHS', () => {
  it('covers every character of every line and every name', () => {
    const lines = allEvents.flatMap((event) =>
      PARTNER_NAMES.map((name) => romanceLine(event.label, name) ?? ''),
    );
    const missing = [...new Set(lines.join(''))].filter((char) => !ROMANCE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
});
