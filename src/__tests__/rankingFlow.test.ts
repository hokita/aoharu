import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Entry } from '../core/leaderboard';

// runRankingFlow is scene glue, but its staleness rules are pure enough to
// exercise directly: call the prototype method against a stand-in scene.
const submitScoreOnline = vi.hoisted(() => vi.fn());
const promptName = vi.hoisted(() => vi.fn());
const fetchTop = vi.hoisted(() => vi.fn());

vi.mock('../firebase', () => ({ fetchTop, submitScoreOnline }));
vi.mock('../ui/nameInput', () => ({ promptName }));
// Touches document.fonts, which the node environment has no business owning.
vi.mock('../ui/fontReady', () => ({ ensureGlyphs: () => Promise.resolve() }));
vi.mock('phaser', () => ({ default: { Scene: class {} } }));

const { BirdScene } = await import('../scenes/BirdScene');

const entry = (name: string, score: number): Entry => ({ name, score, at: 0 });

/** A stand-in for the parts of BirdScene that runRankingFlow touches. */
function fakeScene(board: Entry[]) {
  return {
    phase: 'gameOver',
    runId: 1,
    topPromise: Promise.resolve(board),
    sys: { isActive: () => true },
    rankingStatus: { setText: vi.fn() },
    renderRanking: vi.fn(),
    stillCurrent: BirdScene.prototype['stillCurrent'],
    runRankingFlow: BirdScene.prototype['runRankingFlow'],
    armBoardFetch: BirdScene.prototype['armBoardFetch'],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('runRankingFlow submit caching', () => {
  it('caches the submitted board when the run is still current', async () => {
    const scene = fakeScene([]);
    promptName.mockResolvedValue('とり');
    submitScoreOnline.mockResolvedValue({ qualified: true, entries: [entry('とり', 5)] });

    await scene.runRankingFlow(5);

    expect(await scene.topPromise).toEqual([entry('とり', 5)]);
    expect(scene.renderRanking).toHaveBeenCalledWith([entry('とり', 5)], { name: 'とり', score: 5 });
  });

  it('leaves a newer run’s board alone when the submitting run went stale', async () => {
    const scene = fakeScene([]);
    const fresh = [entry('ハヤブサ', 99)];
    promptName.mockResolvedValue('とり');
    submitScoreOnline.mockImplementation(async () => {
      // While the submit was in flight the player left and re-entered: a new
      // episode started and replaced the cached board with its own fetch.
      scene.runId = 2;
      scene.topPromise = Promise.resolve(fresh);
      return { qualified: true, entries: [entry('とり', 5)] };
    });

    await scene.runRankingFlow(5);

    expect(await scene.topPromise).toEqual(fresh);
    expect(scene.renderRanking).not.toHaveBeenCalledWith(
      [entry('とり', 5)],
      expect.anything(),
    );
  });
});

describe('runRankingFlow fetch recovery', () => {
  it('arms a fresh fetch after a failure, so もう一度 can recover', async () => {
    const scene = fakeScene([]);
    const rejected = Promise.reject(new Error('offline'));
    rejected.catch(() => {}); // the scene swallows separately; keep node quiet
    scene.topPromise = rejected;
    const recovered = [entry('とり', 5)];
    fetchTop.mockReturnValue(Promise.resolve(recovered));

    await scene.runRankingFlow(3);

    expect(scene.rankingStatus.setText).toHaveBeenCalledWith('ランキングを取得できませんでした');
    expect(fetchTop).toHaveBeenCalled();
    // The next game over reads the new attempt, not the old rejection.
    await expect(scene.topPromise).resolves.toEqual(recovered);
  });
});
