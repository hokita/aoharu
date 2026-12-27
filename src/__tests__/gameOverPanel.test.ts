import type { Entry } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { GameOverPanel } from '../ui/birdOverlays';

vi.mock('phaser', () => ({ default: {} }));

function fakeRow() {
  const row = {
    text: '',
    color: '',
    visible: false,
    setText(text: string) {
      row.text = text;
      return row;
    },
    setColor(color: string) {
      row.color = color;
      return row;
    },
    setVisible(visible: boolean) {
      row.visible = visible;
      return row;
    },
  };
  return row;
}

function fakeParts() {
  const names = Array.from({ length: 5 }, fakeRow);
  const scores = Array.from({ length: 5 }, fakeRow);
  return {
    ui: { setVisible: vi.fn() },
    retry: { setInteractive: vi.fn(), disableInteractive: vi.fn() },
    menu: { setInteractive: vi.fn(), disableInteractive: vi.fn() },
    score: { setText: vi.fn() },
    names,
    scores,
    status: { setText: vi.fn() },
  };
}

const entry = (name: string, score: number): Entry => ({ name, score, at: 0 });

describe('GameOverPanel', () => {
  it('lists the board with scores in their own column, marks my row, and dims the empty places', () => {
    const parts = fakeParts();

    new GameOverPanel(parts).render([entry('はる', 9), entry('とり', 5)], {
      name: 'とり',
      score: 5,
    });

    expect(parts.names.map((row) => [row.text, row.color])).toEqual([
      ['1  はる', '#e8f4ff'],
      ['2  とり', '#ffd76a'],
      ['3  ---', '#9fb4d8'],
      ['4  ---', '#9fb4d8'],
      ['5  ---', '#9fb4d8'],
    ]);
    expect(parts.scores.map((row) => row.text)).toEqual(['9', '5', '', '', '']);
    expect(parts.status.setText).toHaveBeenLastCalledWith('');
  });

  it('clears every row and the status line for the next run', () => {
    const parts = fakeParts();
    const panel = new GameOverPanel(parts);
    panel.render([entry('はる', 9)]);
    panel.status('とうろくに失敗しました');

    panel.clear();

    expect(parts.names.every((row) => row.text.endsWith('---') && row.color === '#9fb4d8')).toBe(
      true,
    );
    expect(parts.scores.every((row) => row.text === '')).toBe(true);
    expect(parts.status.setText).toHaveBeenLastCalledWith('');
  });

  it('arms もう一度 and メニューへ only while it is shown', () => {
    const parts = fakeParts();
    const panel = new GameOverPanel(parts);

    panel.setActive(true);
    expect(parts.ui.setVisible).toHaveBeenLastCalledWith(true);
    expect(parts.retry.setInteractive).toHaveBeenCalledWith({ useHandCursor: true });
    expect(parts.menu.setInteractive).toHaveBeenCalledWith({ useHandCursor: true });

    panel.setActive(false);
    expect(parts.ui.setVisible).toHaveBeenLastCalledWith(false);
    expect(parts.retry.disableInteractive).toHaveBeenCalled();
    expect(parts.menu.disableInteractive).toHaveBeenCalled();
  });

  it('shows the run’s score beside the best', () => {
    const parts = fakeParts();

    new GameOverPanel(parts).showScore(12, 30);

    expect(parts.score.setText).toHaveBeenCalledWith('スコア: 12　ベスト: 30');
  });
});
