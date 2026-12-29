import { describe, expect, it } from 'vitest';
import { GAME_BOARDS } from '../../../src/core/gameBoards';
import { PIPE_SPACING_MIN, PIPE_SPEED } from '../../../src/core/tuning';
import { GAME_RULES, MIN_MS_PER_PIPE, runProblem } from '../runs';

const started = { uid: 'u1', startedAt: 1_000_000, used: false, gameKey: 'bird' } as const;
const snowRun = { ...started, gameKey: 'snow' } as const;
const bird = (uid: string, score: number) => ({ uid, gameKey: 'bird', score }) as const;
const snow = (score: number) => ({ uid: 'u1', gameKey: 'snow', score }) as const;
const after = (ms: number) => started.startedAt + ms;

describe('MIN_MS_PER_PIPE', () => {
  it('is the shortest time between two pipes in the game the client ships', () => {
    expect(MIN_MS_PER_PIPE).toBe(Math.floor((PIPE_SPACING_MIN / PIPE_SPEED) * 1000));
  });
});

describe('runProblem', () => {
  it('accepts a run that took long enough for its score', () => {
    expect(runProblem(started, bird('u1', 50), after(50 * MIN_MS_PER_PIPE))).toBeNull();
  });

  it('rejects a score of 50 two seconds after the run started', () => {
    expect(runProblem(started, bird('u1', 50), after(2000))).toBe('too fast');
  });

  it('rejects a submit the moment the run started', () => {
    expect(runProblem(started, bird('u1', 1), after(0))).toBe('too fast');
  });

  it('rejects a reused run', () => {
    expect(runProblem({ ...started, used: true }, bird('u1', 1), after(60_000))).toBe(
      'run already used',
    );
  });

  it('rejects a run that belongs to someone else', () => {
    expect(runProblem(started, bird('u2', 1), after(60_000))).toBe('not your run');
  });

  it('rejects an unknown run', () => {
    expect(runProblem(null, bird('u1', 1), after(60_000))).toBe('unknown run');
  });
});

describe('runProblem per game', () => {
  it('rejects a snow score of 2,400 at 50 s as too fast and accepts it at 110 s', () => {
    expect(runProblem(snowRun, snow(2400), after(50_000))).toBe('too fast');
    expect(runProblem(snowRun, snow(2400), after(110_000))).toBeNull();
  });

  it('accepts the furthest honest snow run when the token was stamped 10 s late', () => {
    expect(runProblem(snowRun, snow(2063 + 80 * 14), after(110_000))).toBeNull();
  });

  it('rejects a bird token used for snow, and a snow token used for bird', () => {
    expect(runProblem(started, snow(100), after(600_000))).toBe('wrong game');
    expect(runProblem(snowRun, bird('u1', 3), after(600_000))).toBe('wrong game');
  });

  it('knows the games the client ranks, with the same score caps', () => {
    const client = Object.values(GAME_BOARDS).map(({ gameKey, maxScore }) => [gameKey, maxScore]);
    const server = Object.entries(GAME_RULES).map(([gameKey, rule]) => [gameKey, rule.maxScore]);
    expect(server).toEqual(client);
  });

  it('caps bird at 999 and snow at 99,999', () => {
    expect([GAME_RULES.bird.maxScore, GAME_RULES.snow.maxScore]).toEqual([999, 99_999]);
  });
});
