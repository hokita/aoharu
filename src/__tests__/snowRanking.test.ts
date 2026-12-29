import type { Entry } from '@aoharu/life-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RESULT_AFTER_CRASH_MS } from '../core/snow/riderPose';
import { SnowRanking } from '../ui/snowRanking';

const submitScoreOnline = vi.hoisted(() => vi.fn());
const startRunOnline = vi.hoisted(() => vi.fn());
const promptName = vi.hoisted(() => vi.fn());
const fetchTop = vi.hoisted(() => vi.fn());
const playerName = vi.hoisted(() => ({ stored: '' }));
const saveLastPlayed = vi.hoisted(() => vi.fn());

vi.mock('../firebase', () => ({ fetchTop, submitScoreOnline, startRunOnline }));
vi.mock('../ui/nameInput', () => ({ promptName }));
vi.mock('../core/lastGame', () => ({ saveLastPlayed }));
vi.mock('../core/playerName', () => ({
  loadPlayerName: () => playerName.stored,
  savePlayerName: (name: string) => {
    playerName.stored = name;
  },
}));
vi.mock('../ui/fontReady', () => ({ ensureGlyphs: async () => undefined }));

const entry = (name: string, score: number): Entry => ({ name, score, at: 0 });
const TOP = [2140, 1612, 1205, 640, 420].map((score, i) => entry(`p${i}`, score));
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function ranking(active = () => true) {
  const waiting: { ms: number; run: () => void }[] = [];
  const later = (ms: number, run: () => void) => waiting.push({ ms, run });
  const view = () => ({ render: vi.fn(), status: vi.fn() });
  const elapse = async () => {
    for (const wait of waiting.splice(0)) wait.run();
    await settle();
  };
  return { ranking: new SnowRanking(later, active), waiting, view, elapse };
}

beforeEach(() => {
  vi.resetAllMocks();
  playerName.stored = 'あおはる';
  fetchTop.mockResolvedValue(TOP);
  startRunOnline.mockResolvedValue({ uid: 'me', runId: 'run-1' });
  submitScoreOnline.mockResolvedValue({ qualified: false, entries: TOP, best: 193 });
});

describe('SnowRanking', () => {
  it('fetches the snow board once and remembers 白銀 as played last, when the scene opens', () => {
    ranking();

    expect(saveLastPlayed.mock.calls).toEqual([['snow']]);
    expect(fetchTop.mock.calls).toEqual([['snow']]);
  });

  it('asks for a snow token when a run starts and a new one on retry', () => {
    const { ranking: snow } = ranking();

    snow.rideStarted();
    snow.rideStarted();

    expect(startRunOnline.mock.calls).toEqual([['snow'], ['snow']]);
  });

  it('waits out the crash tumble before the board and the name prompt', async () => {
    const { ranking: snow, waiting, view, elapse } = ranking();
    const sheet = view();
    snow.rideStarted();

    snow.resultShown(sheet, 193);
    await settle();

    expect(waiting.map((wait) => wait.ms)).toEqual([RESULT_AFTER_CRASH_MS]);
    expect(sheet.render).not.toHaveBeenCalled();

    await elapse();

    expect(sheet.render).toHaveBeenCalledWith(TOP, undefined);
    expect(submitScoreOnline).toHaveBeenCalledWith('snow', 193, 'あおはる', 'run-1');
  });

  it('shows the top 5 and highlights the own row after a ranked submit', async () => {
    const { ranking: snow, view, elapse } = ranking();
    const ranked = [...TOP.slice(0, 4), entry('あおはる', 500)];
    promptName.mockResolvedValue('あおはる');
    submitScoreOnline.mockResolvedValue({ qualified: true, entries: ranked, best: 500 });
    const sheet = view();
    snow.rideStarted();

    snow.resultShown(sheet, 500);
    await elapse();

    expect(promptName).toHaveBeenCalledWith({ value: 'あおはる', placement: 'top', theme: 'day' });
    expect(sheet.render).toHaveBeenLastCalledWith(ranked, { name: 'あおはる', score: 500 });
  });

  it('shows the status line when the run token fails', async () => {
    const { ranking: snow, view, elapse } = ranking();
    startRunOnline.mockRejectedValue(new Error('offline'));
    const sheet = view();
    snow.rideStarted();

    snow.resultShown(sheet, 193);
    await elapse();

    expect(sheet.status).toHaveBeenCalledWith('ランキングを取得できませんでした');
    expect(submitScoreOnline).not.toHaveBeenCalled();
  });

  it('drops a late board when the result sheet has closed', async () => {
    const { ranking: snow, view, elapse } = ranking();
    const sheet = view();
    snow.rideStarted();
    snow.resultShown(sheet, 193);

    snow.sheetClosed();
    await elapse();

    expect(sheet.render).not.toHaveBeenCalled();
    expect(submitScoreOnline).not.toHaveBeenCalled();
  });

  it('paints only the sheet that is showing after a retry', async () => {
    let release: (entries: Entry[]) => void = () => undefined;
    fetchTop.mockReturnValue(
      new Promise<Entry[]>((resolve) => {
        release = resolve;
      }),
    );
    const { ranking: snow, view, elapse } = ranking();
    const first = view();
    const second = view();
    snow.rideStarted();
    snow.resultShown(first, 193);
    await elapse();
    snow.sheetClosed();
    snow.rideStarted();
    snow.resultShown(second, 250);
    await elapse();

    release(TOP);
    await settle();
    await settle();

    expect(first.render).not.toHaveBeenCalled();
    expect(second.render).toHaveBeenCalledWith(TOP, undefined);
  });

  it('shows the board but does not submit a run of 0 m', async () => {
    const { ranking: snow, view, elapse } = ranking();
    const sheet = view();
    snow.rideStarted();

    snow.resultShown(sheet, 0);
    await elapse();

    expect(sheet.render).toHaveBeenCalledWith(TOP, undefined);
    expect(submitScoreOnline).not.toHaveBeenCalled();
  });

  it('stops when the scene is no longer active', async () => {
    let active = true;
    const { ranking: snow, view, elapse } = ranking(() => active);
    const sheet = view();
    snow.rideStarted();
    snow.resultShown(sheet, 193);

    active = false;
    await elapse();

    expect(sheet.render).not.toHaveBeenCalled();
  });
});
