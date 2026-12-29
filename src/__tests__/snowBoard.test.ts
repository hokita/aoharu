import type { Entry } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { RANKING_COLORS, RankingList } from '../ui/rankingList';
import { SURFACES } from '../ui/sheet/surface';
import { SNOW_BOARD_LOOK, snowBoardView } from '../ui/snowBoard';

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
  const view = snowBoardView(new RankingList(names, scores, SNOW_BOARD_LOOK), status);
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
      SURFACES.glass.mute,
      SURFACES.glass.mute,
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

  it('paints placeholder and empty rows at 4.5:1 or more on the sheet over snow', () => {
    const { names } = board();
    const SHEET_OVER_SNOW = [76, 85, 106];
    const channel = (value: number) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ([r, g, b]: number[]) =>
      0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    const rgb = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
    const contrast = (hex: string) =>
      (luminance(rgb(hex)) + 0.05) / (luminance(SHEET_OVER_SNOW) + 0.05);

    expect(names.map((name) => contrast(name.color)).every((ratio) => ratio >= 4.5)).toBe(true);
  });
});
