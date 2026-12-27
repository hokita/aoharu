import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Entry } from '../core/leaderboard';

const submitScoreOnline = vi.hoisted(() => vi.fn());
const promptName = vi.hoisted(() => vi.fn());
const fetchTop = vi.hoisted(() => vi.fn());
const playerName = vi.hoisted(() => ({ stored: '', saved: [] as string[] }));

vi.mock('../firebase', () => ({ fetchTop, submitScoreOnline }));
vi.mock('../ui/nameInput', () => ({ promptName }));
vi.mock('../core/playerName', () => ({
  loadPlayerName: () => playerName.stored,
  savePlayerName: (name: string) => playerName.saved.push(name),
}));
vi.mock('../ui/fontReady', () => ({ ensureGlyphs: () => Promise.resolve() }));
vi.mock('phaser', () => ({ default: { Scene: class {} } }));

const { BirdScene } = await import('../scenes/BirdScene');

const entry = (name: string, score: number): Entry => ({ name, score, at: 0 });

function fakeScene(board: Entry[]) {
  return {
    phase: 'gameOver',
    runId: 1,
    topPromise: Promise.resolve(board),
    runs: { current: () => Promise.resolve({ uid: 'me', runId: 'run-1' }) },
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
  playerName.stored = '';
  playerName.saved = [];
});

describe('runRankingFlow submit caching', () => {
  it('caches the submitted board when the run is still current', async () => {
    const scene = fakeScene([]);
    promptName.mockResolvedValue('とり');
    submitScoreOnline.mockResolvedValue({ qualified: true, entries: [entry('とり', 5)] });

    await scene.runRankingFlow(5);

    expect(await scene.topPromise).toEqual([entry('とり', 5)]);
    expect(scene.renderRanking).toHaveBeenCalledWith([entry('とり', 5)], {
      name: 'とり',
      score: 5,
    });
  });

  it('leaves a newer run’s board alone when the submitting run went stale', async () => {
    const scene = fakeScene([]);
    const fresh = [entry('ハヤブサ', 99)];
    promptName.mockResolvedValue('とり');
    submitScoreOnline.mockImplementation(async () => {
      scene.runId = 2;
      scene.topPromise = Promise.resolve(fresh);
      return { qualified: true, entries: [entry('とり', 5)] };
    });

    await scene.runRankingFlow(5);

    expect(await scene.topPromise).toEqual(fresh);
    expect(scene.renderRanking).not.toHaveBeenCalledWith([entry('とり', 5)], expect.anything());
  });
});

describe('runRankingFlow fetch recovery', () => {
  it('arms a fresh fetch after a failure, so もう一度 can recover', async () => {
    const scene = fakeScene([]);
    const rejected = Promise.reject(new Error('offline'));
    rejected.catch(() => {});
    scene.topPromise = rejected;
    const recovered = [entry('とり', 5)];
    fetchTop.mockReturnValue(Promise.resolve(recovered));

    await scene.runRankingFlow(3);

    expect(scene.rankingStatus.setText).toHaveBeenCalledWith('ランキングを取得できませんでした');
    expect(fetchTop).toHaveBeenCalled();
    await expect(scene.topPromise).resolves.toEqual(recovered);
  });
});

describe('runRankingFlow stale fetch re-arm', () => {
  it('does not replace a newer fetch when an old run’s request fails late', async () => {
    const scene = fakeScene([]);
    const failing = new Promise<Entry[]>((_, reject) => {
      setTimeout(() => reject(new Error('offline')), 5);
    });
    failing.catch(() => {});
    scene.topPromise = failing;

    const flow = scene.runRankingFlow(3);

    const fresh = Promise.resolve([entry('とり', 5)]);
    scene.runId = 2;
    scene.topPromise = fresh;

    await flow;

    expect(scene.topPromise).toBe(fresh);
    expect(fetchTop).not.toHaveBeenCalled();
  });
});

describe('runRankingFlow records every valid run', () => {
  const full = [80, 70, 60, 50, 40].map((score, i) => entry(`p${i}`, score));

  it('submits a run below the top five under the stored name without prompting', async () => {
    const scene = fakeScene(full);
    playerName.stored = 'とり';
    submitScoreOnline.mockResolvedValue({ qualified: false, entries: full, best: 25 });

    await scene.runRankingFlow(25);

    expect(promptName).not.toHaveBeenCalled();
    expect(submitScoreOnline).toHaveBeenCalledWith('bird', 25, 'とり', 'run-1');
  });

  it('prompts on the first run when no name is stored, then saves it', async () => {
    const scene = fakeScene(full);
    promptName.mockResolvedValue('あお');
    submitScoreOnline.mockResolvedValue({ qualified: false, entries: full, best: 25 });

    await scene.runRankingFlow(25);

    expect(promptName).toHaveBeenCalledWith({ label: 'なまえを入力', value: '' });
    expect(playerName.saved).toEqual(['あお']);
    expect(submitScoreOnline).toHaveBeenCalledWith('bird', 25, 'あお', 'run-1');
  });

  it('offers the stored name in the prompt for a top-five run', async () => {
    const scene = fakeScene(full);
    playerName.stored = 'とり';
    promptName.mockResolvedValue('とり');
    submitScoreOnline.mockResolvedValue({ qualified: true, entries: full, best: 90 });

    await scene.runRankingFlow(90);

    expect(promptName).toHaveBeenCalledWith({ value: 'とり' });
  });

  it('keeps quiet when a background save fails, but reports a failed prompted one', async () => {
    const quiet = fakeScene(full);
    playerName.stored = 'とり';
    submitScoreOnline.mockRejectedValue(new Error('offline'));

    await quiet.runRankingFlow(25);
    expect(quiet.rankingStatus.setText).not.toHaveBeenCalled();

    const prompted = fakeScene(full);
    promptName.mockResolvedValue('とり');
    await prompted.runRankingFlow(90);
    expect(prompted.rankingStatus.setText).toHaveBeenCalledWith('とうろくに失敗しました');
  });

  it('saves quietly a run below my own best on a board with fewer than five players', async () => {
    const small = [{ ...entry('とり', 30), uid: 'me' }, entry('p1', 20)];
    const scene = fakeScene(small);
    playerName.stored = 'とり';
    submitScoreOnline.mockResolvedValue({ qualified: false, entries: small, best: 30 });

    await scene.runRankingFlow(12);

    expect(promptName).not.toHaveBeenCalled();
    expect(submitScoreOnline).toHaveBeenCalledWith('bird', 12, 'とり', 'run-1');
  });

  it('records nothing when the run never got a token', async () => {
    const scene = {
      ...fakeScene([]),
      runs: { current: () => Promise.reject(new Error('offline')) },
    };
    playerName.stored = 'とり';

    await scene.runRankingFlow(5);

    expect(promptName).not.toHaveBeenCalled();
    expect(submitScoreOnline).not.toHaveBeenCalled();
  });

  it('submits once a slow token arrives after the run has already ended', async () => {
    let arrive: (run: { uid: string; runId: string }) => void = () => {};
    const late = new Promise<{ uid: string; runId: string }>((resolve) => (arrive = resolve));
    const scene = { ...fakeScene(full), runs: { current: () => late } };
    playerName.stored = 'とり';
    submitScoreOnline.mockResolvedValue({ qualified: false, entries: full, best: 25 });

    const flow = scene.runRankingFlow(25);
    await Promise.resolve();
    expect(submitScoreOnline).not.toHaveBeenCalled();
    arrive({ uid: 'me', runId: 'run-late' });
    await flow;

    expect(submitScoreOnline).toHaveBeenCalledWith('bird', 25, 'とり', 'run-late');
  });
});
