import type { Entry } from '@aoharu/life-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GAME_BOARDS, type GameBoard } from '../core/gameBoards';
import type { StartedRun } from '../firebase';
import { gameRanking, RankingFlow } from '../ui/gameRanking';

const submitScoreOnline = vi.hoisted(() => vi.fn());
const promptName = vi.hoisted(() => vi.fn());
const fetchTop = vi.hoisted(() => vi.fn());
const playerName = vi.hoisted(() => ({ stored: '', saved: [] as string[] }));
const ensureGlyphs = vi.hoisted(() => vi.fn());

const startRunOnline = vi.hoisted(() => vi.fn());
const saveLastPlayed = vi.hoisted(() => vi.fn());

vi.mock('../firebase', () => ({ fetchTop, submitScoreOnline, startRunOnline }));
vi.mock('../ui/nameInput', () => ({ promptName }));
vi.mock('../core/lastGame', () => ({ saveLastPlayed }));
vi.mock('../core/playerName', () => ({
  loadPlayerName: () => playerName.stored,
  savePlayerName: (name: string) => playerName.saved.push(name),
}));
vi.mock('../ui/fontReady', () => ({ ensureGlyphs }));

const entry = (name: string, score: number): Entry => ({ name, score, at: 0 });
const token = { uid: 'me', runId: 'run-1' };
const always = () => true;

function rejected(): Promise<Entry[]> {
  const failed = Promise.reject(new Error('offline'));
  failed.catch(() => {});
  return failed;
}

function flowOver(
  board: Promise<Entry[]>,
  current: () => Promise<StartedRun> = async () => token,
  game: GameBoard = GAME_BOARDS.bird,
) {
  fetchTop.mockReturnValueOnce(board);
  const view = { render: vi.fn(), status: vi.fn() };
  return { flow: new RankingFlow(game, view, { current }), view };
}

beforeEach(() => {
  vi.resetAllMocks();
  ensureGlyphs.mockResolvedValue(undefined);
  playerName.stored = '';
  playerName.saved = [];
});

describe('RankingFlow submit caching', () => {
  it('shows the submitted board, and opens the next run on it without fetching again', async () => {
    const { flow, view } = flowOver(Promise.resolve([]));
    promptName.mockResolvedValue('とり');
    submitScoreOnline.mockResolvedValue({ qualified: true, entries: [entry('とり', 5)] });

    await flow.run(5, always);

    expect(view.render).toHaveBeenLastCalledWith([entry('とり', 5)], { name: 'とり', score: 5 });

    playerName.stored = 'とり';
    await flow.run(1, () => false);
    await flow.run(1, always);

    expect(view.render).toHaveBeenCalledWith([entry('とり', 5)]);
    expect(fetchTop).toHaveBeenCalledTimes(1);
  });

  it('keeps the old board when the submitting run went stale', async () => {
    const board = [entry('ハヤブサ', 99)];
    const { flow, view } = flowOver(Promise.resolve(board));
    let live = true;
    promptName.mockResolvedValue('とり');
    submitScoreOnline.mockImplementationOnce(async () => {
      live = false;
      return { qualified: true, entries: [entry('とり', 5)] };
    });

    await flow.run(5, () => live);

    expect(view.render).not.toHaveBeenCalledWith([entry('とり', 5)], expect.anything());

    view.render.mockClear();
    submitScoreOnline.mockResolvedValue({ qualified: false, entries: board });
    await flow.run(1, always);
    expect(view.render).toHaveBeenNthCalledWith(1, board);
  });
});

describe('RankingFlow fetch recovery', () => {
  it('arms a fresh fetch after a failure, so もう一度 can recover', async () => {
    const recovered = [entry('とり', 5)];
    const { flow, view } = flowOver(rejected());
    fetchTop.mockReturnValueOnce(Promise.resolve(recovered));

    await flow.run(3, always);

    expect(view.status).toHaveBeenCalledWith('ランキングを取得できませんでした');
    expect(fetchTop).toHaveBeenCalledTimes(2);

    await flow.run(0, always);
    expect(view.render).toHaveBeenCalledWith(recovered);
  });

  it('says nothing about a failure once the run is no longer on screen', async () => {
    const { flow, view } = flowOver(rejected());
    fetchTop.mockReturnValueOnce(Promise.resolve([]));

    await flow.run(3, () => false);

    expect(view.status).not.toHaveBeenCalled();
  });

  it('re-arms once when two runs fail on the same request', async () => {
    const { flow } = flowOver(rejected());
    fetchTop.mockReturnValue(Promise.resolve([]));

    await Promise.all([flow.run(3, () => false), flow.run(4, always)]);

    expect(fetchTop).toHaveBeenCalledTimes(2);
  });
});

describe('RankingFlow on a run that leaves the screen', () => {
  it('loads no glyphs and draws nothing once the board arrives too late', async () => {
    const { flow, view } = flowOver(Promise.resolve([entry('とり', 5)]));

    await flow.run(5, () => false);

    expect(ensureGlyphs).not.toHaveBeenCalled();
    expect(view.render).not.toHaveBeenCalled();
  });

  it('draws nothing when the run leaves while the glyphs load', async () => {
    const { flow, view } = flowOver(Promise.resolve([entry('とり', 5)]));
    let live = true;
    ensureGlyphs.mockImplementation(async () => {
      live = false;
    });

    await flow.run(5, () => live);

    expect(view.render).not.toHaveBeenCalled();
  });

  it('neither saves nor submits a name typed after the run left', async () => {
    const { flow } = flowOver(Promise.resolve([]));
    let live = true;
    promptName.mockImplementation(async () => {
      live = false;
      return 'とり';
    });

    await flow.run(5, () => live);

    expect(playerName.saved).toEqual([]);
    expect(submitScoreOnline).not.toHaveBeenCalled();
  });
});

describe('RankingFlow records every valid run', () => {
  const full = [80, 70, 60, 50, 40].map((score, i) => entry(`p${i}`, score));

  it('submits a run below the top five under the stored name without prompting', async () => {
    const { flow } = flowOver(Promise.resolve(full));
    playerName.stored = 'とり';
    submitScoreOnline.mockResolvedValue({ qualified: false, entries: full, best: 25 });

    await flow.run(25, always);

    expect(promptName).not.toHaveBeenCalled();
    expect(submitScoreOnline).toHaveBeenCalledWith('bird', 25, 'とり', 'run-1');
  });

  it('prompts on the first run when no name is stored, then saves it', async () => {
    const { flow } = flowOver(Promise.resolve(full));
    promptName.mockResolvedValue('あお');
    submitScoreOnline.mockResolvedValue({ qualified: false, entries: full, best: 25 });

    await flow.run(25, always);

    expect(promptName).toHaveBeenCalledWith({ label: 'なまえを入力', value: '' });
    expect(playerName.saved).toEqual(['あお']);
    expect(submitScoreOnline).toHaveBeenCalledWith('bird', 25, 'あお', 'run-1');
  });

  it('offers the stored name in the prompt for a top-five run', async () => {
    const { flow } = flowOver(Promise.resolve(full));
    playerName.stored = 'とり';
    promptName.mockResolvedValue('とり');
    submitScoreOnline.mockResolvedValue({ qualified: true, entries: full, best: 90 });

    await flow.run(90, always);

    expect(promptName).toHaveBeenCalledWith({ value: 'とり' });
  });

  it('keeps quiet when a background save fails, but reports a failed prompted one', async () => {
    playerName.stored = 'とり';
    submitScoreOnline.mockRejectedValue(new Error('offline'));

    const quiet = flowOver(Promise.resolve(full));
    await quiet.flow.run(25, always);
    expect(quiet.view.status).not.toHaveBeenCalled();

    const prompted = flowOver(Promise.resolve(full));
    promptName.mockResolvedValue('とり');
    await prompted.flow.run(90, always);
    expect(prompted.view.status).toHaveBeenCalledWith('とうろくに失敗しました');
  });

  it('saves quietly a run below my own best on a board with fewer than five players', async () => {
    const small = [{ ...entry('とり', 30), uid: 'me' }, entry('p1', 20)];
    const { flow } = flowOver(Promise.resolve(small));
    playerName.stored = 'とり';
    submitScoreOnline.mockResolvedValue({ qualified: false, entries: small, best: 30 });

    await flow.run(12, always);

    expect(promptName).not.toHaveBeenCalled();
    expect(submitScoreOnline).toHaveBeenCalledWith('bird', 12, 'とり', 'run-1');
  });

  it('records nothing when the run never got a token', async () => {
    const { flow } = flowOver(Promise.resolve([]), () => Promise.reject(new Error('offline')));
    fetchTop.mockReturnValue(Promise.resolve([]));
    playerName.stored = 'とり';

    await flow.run(5, always);

    expect(promptName).not.toHaveBeenCalled();
    expect(submitScoreOnline).not.toHaveBeenCalled();
  });

  it('submits once a slow token arrives after the run has already ended', async () => {
    let arrive: (run: StartedRun) => void = () => {};
    const late = new Promise<StartedRun>((resolve) => {
      arrive = resolve;
    });
    const { flow } = flowOver(Promise.resolve(full), () => late);
    playerName.stored = 'とり';
    submitScoreOnline.mockResolvedValue({ qualified: false, entries: full, best: 25 });

    const running = flow.run(25, always);
    await Promise.resolve();
    expect(submitScoreOnline).not.toHaveBeenCalled();
    arrive({ uid: 'me', runId: 'run-late' });
    await running;

    expect(submitScoreOnline).toHaveBeenCalledWith('bird', 25, 'とり', 'run-late');
  });
});

describe('RankingFlow for another game', () => {
  it('fetches and submits a snow run under snow, above the bird cap', async () => {
    const { flow, view } = flowOver(Promise.resolve([]), undefined, GAME_BOARDS.snow);
    promptName.mockResolvedValue('ゆき');
    submitScoreOnline.mockResolvedValue({ qualified: true, entries: [entry('ゆき', 1240)] });

    await flow.run(1240, always);

    expect(fetchTop).toHaveBeenCalledWith('snow');
    expect(submitScoreOnline).toHaveBeenCalledWith('snow', 1240, 'ゆき', 'run-1');
    expect(view.render).toHaveBeenLastCalledWith([entry('ゆき', 1240)], {
      name: 'ゆき',
      score: 1240,
    });
  });

  it('skips a bird score above 999', async () => {
    const { flow } = flowOver(Promise.resolve([]));

    await flow.run(1240, always);

    expect(submitScoreOnline).not.toHaveBeenCalled();
  });

  it('fetches the bird board under bird', () => {
    flowOver(Promise.resolve([]));

    expect(fetchTop).toHaveBeenCalledWith('bird');
  });
});

describe('gameRanking', () => {
  it.each([GAME_BOARDS.bird, GAME_BOARDS.snow])(
    'starts the run, fetches and submits under the one game it is given: $gameKey',
    async (game) => {
      fetchTop.mockResolvedValue([]);
      startRunOnline.mockResolvedValue(token);
      promptName.mockResolvedValue('あお');
      submitScoreOnline.mockResolvedValue({ qualified: true, entries: [entry('あお', 5)] });
      const { runs, flow } = gameRanking(game, { render: vi.fn(), status: vi.fn() });

      runs.next();
      await flow.run(5, always);

      expect(startRunOnline.mock.calls).toEqual([[game.gameKey]]);
      expect(fetchTop.mock.calls).toEqual([[game.gameKey]]);
      expect(submitScoreOnline).toHaveBeenCalledWith(game.gameKey, 5, 'あお', 'run-1');
    },
  );

  it.each([GAME_BOARDS.bird, GAME_BOARDS.snow])(
    'remembers $gameKey as the game played last when its scene sets up ranking',
    (game) => {
      fetchTop.mockResolvedValue([]);

      gameRanking(game, { render: vi.fn(), status: vi.fn() });

      expect(saveLastPlayed.mock.calls).toEqual([[game.gameKey]]);
    },
  );
});

describe('gameRanking with a prompt look', () => {
  it('opens the name prompt where and how the game asks', async () => {
    fetchTop.mockResolvedValue([]);
    startRunOnline.mockResolvedValue(token);
    promptName.mockResolvedValue(null);
    const look = { placement: 'top', theme: 'day' } as const;
    const { runs, flow } = gameRanking(
      GAME_BOARDS.snow,
      { render: vi.fn(), status: vi.fn() },
      look,
    );

    runs.next();
    await flow.run(5, always);

    expect(promptName).toHaveBeenCalledWith({ value: '', placement: 'top', theme: 'day' });
  });
});
