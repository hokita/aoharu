import { LIFE_GLYPHS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import {
  RESULT_COPY,
  RESULT_HEADING_BOTTOM,
  RESULT_HEADING_WIDTH,
  RESULT_ROW_LEFT,
  RESULT_ROWS_TOP,
} from '../ui/life/panels/result';
import { resultLines } from '../ui/life/panels/resultView';
import { TYPE } from '../ui/typeScale';
import { player, stateOf } from './support/lifeBuilders';
import { setup } from './support/resultRig';

describe('ResultPanel.render', () => {
  it('writes one row per player and hides the rest', () => {
    const { rows, medals, best, result, lines } = setup('ひろ', 'さくら');

    result.render(lines(), 'ベスト 100');

    expect(rows.map((row) => row.visible)).toEqual([true, true, false, false]);
    expect(rows[0].text).toMatch(/^1位/);
    expect([medals[0].visible, medals[3].visible]).toEqual([true, false]);
    expect(best.text).toBe('ベスト 100');
  });

  it('heads the sheet with the winner and their finish', () => {
    const { heading, caption, result, lines } = setup('ひろ', 'さくら');

    result.render(lines(), '');

    expect(heading.text).toBe('ひろ が 1位');
    expect(caption.text).toBe('ゴール');
  });

  it('fits a tie of the longest names inside the sheet, measuring the heading itself', () => {
    const { heading, result, lines } = setup('ひろ', 'さくら');
    const [first, second] = lines();
    const longest = 'Ｗ'.repeat(10);
    const tie = [
      { ...first, entry: { ...first.entry, name: longest } },
      { ...second, entry: { ...second.entry, name: longest, total: first.entry.total } },
    ];
    Object.defineProperty(heading, 'width', {
      get: () =>
        Math.max(...heading.text.split('\n').map((line) => line.length)) * heading.fontSize,
    });

    result.render(tie, '');

    expect(heading.text.split('\n')).toHaveLength(2);

    expect(heading.fontSize).toBe(TYPE.label);
    expect(heading.width).toBeLessThanOrEqual(RESULT_HEADING_WIDTH);
  });

  it('leaves room for a two-line heading above the ranking', () => {
    expect(RESULT_HEADING_BOTTOM).toBeLessThanOrEqual(RESULT_ROWS_TOP);
  });

  it('shrinks a row that would overflow the panel', () => {
    const { rows, result, state, lines } = setup('ひろ');
    state.players[0].name = 'な'.repeat(30);

    result.render(lines(), '');

    expect(rows[0].fontSize).toBeLessThan(20);
  });

  it('gives every row the same size, so a long 1st-place line never sits smaller than the rest', () => {
    const { rows, result, state, lines } = setup('ひろ', 'さくら', 'かい');
    state.players[0].name = 'な'.repeat(30);

    result.render(lines(), '');

    const sizes = rows.slice(0, 3).map((row) => row.fontSize);
    expect(new Set(sizes).size).toBe(1);
    expect(sizes[0]).toBeLessThan(TYPE.label);
  });

  it('never shrinks a row below the caption size', () => {
    const { rows, result, state, lines } = setup('ひろ');
    state.players[0].name = 'な'.repeat(60);

    result.render(lines(), '');

    expect(rows[0].fontSize).toBe(TYPE.caption);
  });

  it('draws each row’s badges under it from its left edge, and none for an empty row', () => {
    const married = { ...player('さくら'), partner: 'married' as const, children: 2 };
    const rig = setup();
    const state = stateOf(married, player('ひろ'));
    const lines = resultLines(state, 0, (index) => index);

    rig.result.render(lines, '');

    expect(rig.badges[0]).toMatchObject({
      shown: lines[0].entry.badges,
      x: RESULT_ROW_LEFT,
      visible: true,
    });
    expect([rig.badges[2].visible, rig.badges[3].visible]).toEqual([false, false]);
  });

  it('shows the rows outright for a result merely rendered on arrival', () => {
    const { fx, rows, result, lines } = setup('ひろ', 'さくら');

    result.render(lines(), '');

    expect(fx.timers).toEqual([]);
    expect(rows.slice(0, 2).map((row) => row.alpha)).toEqual([1, 1]);
  });
});

describe('the result sheet copy', () => {
  it('has every glyph preloaded', () => {
    const missing = [...RESULT_COPY.join('')].filter(
      (char) => char !== ' ' && !LIFE_GLYPHS.includes(char),
    );
    expect(missing).toEqual([]);
  });
});
