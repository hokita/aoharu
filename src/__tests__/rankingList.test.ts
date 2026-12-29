import type { Entry } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { formatMetres } from '../core/snow/metres';
import { RANKING_COLORS, RankingList } from '../ui/rankingList';

function fakeText() {
  const text = {
    text: '',
    color: '',
    visible: false,
    setText(value: string) {
      text.text = value;
      return text;
    },
    setColor(value: string) {
      text.color = value;
      return text;
    },
    setVisible(value: boolean) {
      text.visible = value;
      return text;
    },
  };
  return text;
}

function list(rows = 3) {
  const names = Array.from({ length: rows }, fakeText);
  const scores = Array.from({ length: rows }, fakeText);
  return { names, scores, view: new RankingList(names, scores) };
}

const entry = (name: string, score: number): Entry => ({ name, score, at: 0 });

describe('RankingList', () => {
  it('writes rank and name on the left and the score in its own column', () => {
    const { names, scores, view } = list();

    view.render([entry('はる', 9), entry('とり', 5)]);

    expect(names.map((row) => [row.text, row.color])).toEqual([
      ['1  はる', RANKING_COLORS.entry],
      ['2  とり', RANKING_COLORS.entry],
      ['3  ---', RANKING_COLORS.empty],
    ]);
    expect(scores.map((row) => [row.text, row.color])).toEqual([
      ['9', RANKING_COLORS.entry],
      ['5', RANKING_COLORS.entry],
      ['', RANKING_COLORS.empty],
    ]);
  });

  it('marks the reader’s own row, name and score alike', () => {
    const { names, scores, view } = list();

    view.render([entry('はる', 9), entry('とり', 5)], 1);

    expect([names[1].color, scores[1].color]).toEqual([RANKING_COLORS.mine, RANKING_COLORS.mine]);
    expect(names[0].color).toBe(RANKING_COLORS.entry);
  });

  it('fills every row with a placeholder while the board loads', () => {
    const { names, scores, view } = list();

    view.placeholder();

    expect(names.map((row) => [row.text, row.color, row.visible])).toEqual([
      ['1  ...', RANKING_COLORS.empty, true],
      ['2  ...', RANKING_COLORS.empty, true],
      ['3  ...', RANKING_COLORS.empty, true],
    ]);
    expect(scores.every((row) => row.visible && row.text === '')).toBe(true);
  });

  it('updates hidden rows without showing them, leaving visibility to its owner', () => {
    const { names, scores, view } = list();
    view.hide();

    view.render([entry('はる', 9)]);

    expect([...names, ...scores].some((row) => row.visible)).toBe(false);
    expect([names[0].text, scores[0].text]).toEqual(['1  はる', '9']);
  });

  it('hides every row', () => {
    const { names, scores, view } = list();
    view.render([entry('はる', 9)]);

    view.hide();

    expect([...names, ...scores].some((row) => row.visible)).toBe(false);
  });

  it('lists its texts names first, then scores', () => {
    const { names, scores, view } = list();

    expect(view.texts).toEqual([...names, ...scores]);
  });
});

describe('RankingList with a score format', () => {
  it('formats board scores as metres: 2,140 m', () => {
    const names = [fakeText()];
    const scores = [fakeText()];
    new RankingList(names, scores, { format: formatMetres }).render([
      { name: 'ゆき', score: 2140, at: 0 },
    ]);

    expect(scores[0].text).toBe('2,140 m');
  });

  it('paints loading and empty rows in the colour its surface gives', () => {
    const names = [fakeText(), fakeText()];
    const scores = [fakeText(), fakeText()];
    const view = new RankingList(names, scores, { empty: '#d3ddf0' });

    view.placeholder();
    expect(names.map((name) => name.color)).toEqual(['#d3ddf0', '#d3ddf0']);

    view.render([{ name: 'ゆき', score: 5, at: 0 }]);
    expect(names.map((name) => name.color)).toEqual([RANKING_COLORS.entry, '#d3ddf0']);
  });
});
