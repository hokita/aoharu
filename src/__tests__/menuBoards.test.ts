import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Entry } from '../core/leaderboard';

const fetchTop = vi.hoisted(() => vi.fn());

vi.mock('../firebase', () => ({ fetchTop }));
vi.mock('../ui/fontReady', () => ({ ensureGlyphs: () => Promise.resolve() }));
vi.mock('phaser', () => ({ default: { Scene: class {} } }));

const { MenuScene } = await import('../scenes/MenuScene');

const entry = (name: string, score: number): Entry => ({ name, score, at: 0 });

function fakeScene() {
  return {
    boards: new Map<string, Promise<Entry[]>>(),
    loadBoard: MenuScene.prototype['loadBoard'],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('loadBoard', () => {
  it('fetches a game’s board once, however often the card is reopened', async () => {
    const scene = fakeScene();
    fetchTop.mockResolvedValue([entry('とり', 5)]);

    await scene.loadBoard('bird');
    await scene.loadBoard('bird');

    expect(fetchTop).toHaveBeenCalledTimes(1);
  });

  it('keeps each game’s board apart', async () => {
    const scene = fakeScene();
    fetchTop.mockImplementation((key: string) =>
      Promise.resolve(key === 'bird' ? [entry('とり', 5)] : [entry('はな', 9)]),
    );

    await expect(scene.loadBoard('bird')).resolves.toEqual([entry('とり', 5)]);
    await expect(scene.loadBoard('flower')).resolves.toEqual([entry('はな', 9)]);
  });

  it('drops a failed board so reopening the card retries it', async () => {
    const scene = fakeScene();
    fetchTop.mockRejectedValueOnce(new Error('offline'));

    await expect(scene.loadBoard('bird')).rejects.toThrow('offline');

    fetchTop.mockResolvedValueOnce([entry('とり', 5)]);
    await expect(scene.loadBoard('bird')).resolves.toEqual([entry('とり', 5)]);
    expect(fetchTop).toHaveBeenCalledTimes(2);
  });
});
