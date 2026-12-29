import { beforeEach, describe, expect, it, vi } from 'vitest';

const startRunOnline = vi.hoisted(() => vi.fn());
const fetchTop = vi.hoisted(() => vi.fn());
const saveLastPlayed = vi.hoisted(() => vi.fn());

vi.mock('phaser', () => {
  const part: () => undefined = new Proxy(() => undefined, {
    get: (_target, key) => {
      if (key === 'then') return undefined;
      return key === Symbol.toPrimitive ? () => 0 : part;
    },
    apply: () => part,
  });
  class Scene {
    add = part;
    input = part;
    events = part;
    scene = part;
    sys = part;
    load = part;
    time = part;
    tweens = part;
    textures = part;
    cameras = part;
  }
  return { default: { Scene, Scenes: { Events: { SHUTDOWN: 'shutdown' } } } };
});
vi.mock('../firebase', () => ({ startRunOnline, fetchTop, submitScoreOnline: vi.fn() }));
vi.mock('../core/lastGame', () => ({ saveLastPlayed }));
vi.mock('../audio/player', () => ({
  playSfx: vi.fn(),
  startBgm: vi.fn(),
  stopBgm: vi.fn(),
  stopSfx: vi.fn(),
  unlockAudio: vi.fn(),
}));

const { BirdScene } = await import('../scenes/BirdScene');

beforeEach(() => {
  vi.clearAllMocks();
  fetchTop.mockResolvedValue([]);
  startRunOnline.mockResolvedValue({ uid: 'me', runId: 'run-1' });
});

describe('BirdScene', () => {
  it('opens, and asks for a bird run token for the first run', () => {
    const scene = new BirdScene();

    scene.create();

    expect(saveLastPlayed.mock.calls).toEqual([['bird']]);
    expect(startRunOnline.mock.calls).toEqual([['bird']]);
  });

  it('opens a second time, with a fresh token and a fresh board', () => {
    const scene = new BirdScene();
    scene.create();

    scene.create();

    expect(startRunOnline.mock.calls).toEqual([['bird'], ['bird']]);
    expect(fetchTop.mock.calls).toEqual([['bird'], ['bird']]);
  });

  it("readies each visit's token on that visit's ranking, not the one before", () => {
    const scene = new BirdScene();
    scene.create();

    scene.create();

    const boards = fetchTop.mock.invocationCallOrder;
    const tokens = startRunOnline.mock.invocationCallOrder;
    expect(boards[0]).toBeLessThan(tokens[0]);
    expect(boards[1]).toBeLessThan(tokens[1]);
  });
});
