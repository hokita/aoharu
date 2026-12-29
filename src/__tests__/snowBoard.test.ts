import type { Entry } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { formatMetres } from '../core/snow/metres';
import { RANKING_COLORS, RankingList } from '../ui/rankingList';
import { snowBoardView } from '../ui/snowBoard';

function fakeText() {
  const text = {
    text: '',
    color: '',
    visible: true,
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

const entry = (name: string, score: number): Entry => ({ name, score, at: 0 });
const top = [entry('ゆき', 2140), entry('そら', 1612), entry('あおはる', 193)];

function board() {
  const names = Array.from({ length: 5 }, fakeText);
  const scores = Array.from({ length: 5 }, fakeText);
  const status = fakeText();
  const view = snowBoardView(new RankingList(names, scores, formatMetres), status);
  return { names, scores, status, view };
}

describe('snowBoardView', () => {
  it('starts on numbered placeholders with no status line', () => {
    const { names, status } = board();

    expect(names.map((name) => name.text)).toEqual([
      '1  ...',
      '2  ...',
      '3  ...',
      '4  ...',
      '5  ...',
    ]);
    expect(status.visible).toBe(false);
  });

  it('paints rank, name and metres, and the own row in yellow', () => {
    const { names, scores, view } = board();

    view.render(top, { name: 'あおはる', score: 193 });

    expect(names.slice(0, 3).map((name) => name.text)).toEqual([
      '1  ゆき',
      '2  そら',
      '3  あおはる',
    ]);
    expect(scores.slice(0, 3).map((score) => score.text)).toEqual(['2,140 m', '1,612 m', '193 m']);
    expect(names.map((name) => name.color)).toEqual([
      RANKING_COLORS.entry,
      RANKING_COLORS.entry,
      RANKING_COLORS.mine,
      RANKING_COLORS.empty,
      RANKING_COLORS.empty,
    ]);
  });

  it('shows one status line in place of the rows', () => {
    const { names, scores, status, view } = board();

    view.status('ランキングを取得できませんでした');

    expect(status).toMatchObject({ text: 'ランキングを取得できませんでした', visible: true });
    expect([...names, ...scores].some((text) => text.visible)).toBe(false);
  });

  it('brings the rows back when a board arrives after a status', () => {
    const { names, status, view } = board();
    view.status('とうろくに失敗しました');

    view.render(top);

    expect(status.visible).toBe(false);
    expect(names.every((name) => name.visible)).toBe(true);
  });
});
