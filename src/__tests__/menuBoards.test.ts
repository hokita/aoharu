import type { Entry } from '@aoharu/life-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchTop = vi.hoisted(() => vi.fn());

vi.mock('../firebase', () => ({ fetchTop }));
vi.mock('phaser', () => ({ default: {} }));

const { BoardCache, RankingBoard } = await import('../ui/menuRanking');

const entry = (name: string, score: number): Entry => ({ name, score, at: 0 });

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
    setAlpha() {
      return text;
    },
  };
  return text;
}

function fakeRanking() {
  const parts = {
    arrow: fakeText(),
    names: [fakeText(), fakeText(), fakeText()],
    scores: [fakeText(), fakeText(), fakeText()],
    status: fakeText(),
  };
  return { parts, board: new RankingBoard(parts) };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('BoardCache', () => {
  it('fetches a game’s board once, however often the card is reopened', async () => {
    const boards = new BoardCache();
    fetchTop.mockResolvedValue([entry('とり', 5)]);

    await boards.load('bird');
    await boards.load('bird');

    expect(fetchTop).toHaveBeenCalledTimes(1);
  });

  it('keeps each game’s board apart', async () => {
    const boards = new BoardCache();
    fetchTop.mockImplementation((key: string) =>
      Promise.resolve(key === 'bird' ? [entry('とり', 5)] : [entry('はな', 9)]),
    );

    await expect(boards.load('bird')).resolves.toEqual([entry('とり', 5)]);
    await expect(boards.load('flower')).resolves.toEqual([entry('はな', 9)]);
  });

  it('drops a failed board so reopening the card retries it', async () => {
    const boards = new BoardCache();
    fetchTop.mockRejectedValueOnce(new Error('offline'));

    await expect(boards.load('bird')).rejects.toThrow('offline');

    fetchTop.mockResolvedValueOnce([entry('とり', 5)]);
    await expect(boards.load('bird')).resolves.toEqual([entry('とり', 5)]);
    expect(fetchTop).toHaveBeenCalledTimes(2);
  });
});

describe('RankingBoard', () => {
  it('shows a placeholder in every row while the board loads', () => {
    const { parts, board } = fakeRanking();
    parts.status.setText('ランキングを取得できませんでした');

    board.reset();

    expect(parts.names.map((row) => [row.text, row.visible])).toEqual([
      ['1  ...', true],
      ['2  ...', true],
      ['3  ...', true],
    ]);
    expect(parts.scores.every((row) => row.visible && row.text === '')).toBe(true);
    expect(parts.status.text).toBe('');
  });

  it('fills the rows it has entries for and dashes out the rest', () => {
    const { parts, board } = fakeRanking();
    board.render([entry('はな', 9), entry('かぜ', 7)]);

    board.render([entry('とり', 5)]);

    expect(parts.names.map((row) => [row.text, row.color])).toEqual([
      ['1  とり', '#e8f4ff'],
      ['2  ---', '#9fb4d8'],
      ['3  ---', '#9fb4d8'],
    ]);
    expect(parts.scores.map((row) => row.text)).toEqual(['5', '', '']);
  });

  it('keeps the rows hidden when the board arrives after the card has closed', () => {
    const { parts, board } = fakeRanking();
    board.reset();
    for (const text of board.body) text.setVisible(false);

    board.render([entry('とり', 5)]);

    expect([...parts.names, ...parts.scores].some((row) => row.visible)).toBe(false);
    expect(parts.names[0].text).toBe('1  とり');
  });

  it('hides the rows and says so when the board cannot be fetched', () => {
    const { parts, board } = fakeRanking();
    board.reset();

    board.fail();

    expect([...parts.names, ...parts.scores].some((row) => row.visible)).toBe(false);
    expect(parts.status.text).toBe('ランキングを取得できませんでした');
  });

  it('fades the rows and the status line together when the card opens', () => {
    const { parts, board } = fakeRanking();

    expect(board.body).toEqual([...parts.names, ...parts.scores, parts.status]);
    expect(board.arrow).toBe(parts.arrow);
  });
});
