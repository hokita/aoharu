import type { Entry } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { GAME_BOARDS } from '../core/gameBoards';
import { loadBoard, RANKING_ROWS, rankingView } from '../core/rankingView';

const entry = (name: string, score: number): Entry => ({ name, score, at: 0 });

describe('rankingView', () => {
  it('formats 白銀 rows as 2,140 m and 青鳥 rows as 42', () => {
    const snow = rankingView([entry('ゆき', 2140)], GAME_BOARDS.snow.format);
    const bird = rankingView([entry('そら', 42)], GAME_BOARDS.bird.format);

    expect([snow.rows[0].score, bird.rows[0].score]).toEqual(['2,140 m', '42']);
  });

  it('holds a placeholder in every row while the board loads', () => {
    const view = rankingView('loading', String);

    expect(view.rows).toEqual(
      Array.from({ length: RANKING_ROWS }, (_, i) => ({
        rank: `${i + 1}`,
        name: '...',
        score: '',
      })),
    );
    expect(view.status).toBeNull();
    expect(view.retry).toBe(false);
  });

  it('says the board could not be fetched and offers a retry', () => {
    const view = rankingView('failed', String);

    expect(view.rows).toEqual([]);
    expect(view.status).toBe('ランキングを取得できませんでした');
    expect(view.retry).toBe(true);
  });

  it('says nobody has a score yet on an empty board', () => {
    const view = rankingView([], String);

    expect(view.rows).toEqual([]);
    expect(view.status).toBe('まだ だれも とうろくしていません');
    expect(view.retry).toBe(false);
  });

  it('lists entries by rank, at most five', () => {
    const entries = ['あ', 'い', 'う', 'え', 'お', 'か'].map((name, i) => entry(name, 60 - i));

    const view = rankingView(entries, String);

    expect(view.rows).toHaveLength(RANKING_ROWS);
    expect(view.rows[0]).toEqual({ rank: '1', name: 'あ', score: '60' });
    expect(view.rows[4]).toEqual({ rank: '5', name: 'お', score: '56' });
    expect(view.status).toBeNull();
  });
});

describe('loadBoard', () => {
  it('shows the placeholder, then the entries', async () => {
    const show = vi.fn();

    await loadBoard(
      async () => [entry('そら', 42)],
      show,
      () => true,
    );

    expect(show.mock.calls.map(([state]) => state)).toEqual(['loading', [entry('そら', 42)]]);
  });

  it('shows the rows it was given, not the placeholder, while it reads again', async () => {
    const show = vi.fn();

    await loadBoard(
      async () => [entry('そら', 50)],
      show,
      () => true,
      [entry('そら', 42)],
    );

    expect(show.mock.calls.map(([state]) => state)).toEqual([
      [entry('そら', 42)],
      [entry('そら', 50)],
    ]);
  });

  it('shows the failure when the fetch throws', async () => {
    const show = vi.fn();

    await loadBoard(
      () => Promise.reject(new Error('offline')),
      show,
      () => true,
    );

    expect(show).toHaveBeenLastCalledWith('failed');
  });

  it('draws nothing once the scene has moved on', async () => {
    const show = vi.fn();
    let current = true;

    await loadBoard(
      async () => {
        current = false;
        return [entry('そら', 42)];
      },
      show,
      () => current,
    );

    expect(show.mock.calls.map(([state]) => state)).toEqual(['loading']);
  });

  it('draws no failure once the scene has moved on', async () => {
    const show = vi.fn();
    let current = true;

    await loadBoard(
      () => {
        current = false;
        return Promise.reject(new Error('offline'));
      },
      show,
      () => current,
    );

    expect(show.mock.calls.map(([state]) => state)).toEqual(['loading']);
  });
});
