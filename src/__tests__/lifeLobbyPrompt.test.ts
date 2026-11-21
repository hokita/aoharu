import { describe, expect, it, vi } from 'vitest';

const promptName = vi.hoisted(() => vi.fn());
const savePlayerName = vi.hoisted(() => vi.fn());
const commitRoom = vi.hoisted(() => vi.fn(() => Promise.resolve(true)));

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ commitRoom, subscribeRoom: vi.fn() }));
vi.mock('../ui/nameInput', () => ({ promptName }));
vi.mock('../core/playerName', () => ({ loadPlayerName: () => '', savePlayerName }));

const { LifeLobbyScene } = await import('../scenes/LifeLobbyScene');
const { createRoom } = await import('../core/life/room');

function fakeScene() {
  return {
    room: createRoom(),
    clientId: 'cid-a',
    generation: 1,
    leaving: false,
    promptAbort: null as AbortController | null,
    commit: vi.fn(),
    toggleSeat: LifeLobbyScene.prototype['toggleSeat'],
    dismissPrompt: LifeLobbyScene.prototype['dismissPrompt'],
  };
}

describe('the lobby name prompt', () => {
  it('is dismissed when the scene that opened it goes away', () => {
    promptName.mockReturnValue(new Promise<string | null>(() => {}));
    const scene = fakeScene();

    void scene.toggleSeat(1);
    const { signal } = promptName.mock.calls[0][0];
    expect(signal.aborted).toBe(false);

    scene.dismissPrompt();

    expect(signal.aborted).toBe(true);
    expect(scene.promptAbort).toBeNull();
  });

  it('claims the seat when the prompt resolves in the same visit', async () => {
    promptName.mockResolvedValue('ひろ');
    const scene = fakeScene();

    await scene.toggleSeat(1);

    expect(scene.commit).toHaveBeenCalledTimes(1);
    expect(scene.commit.mock.calls[0][0].names).toEqual([null, 'ひろ', null, null]);
  });

  it('drops a claim whose prompt resolves into a later visit', async () => {
    let settle: (value: string | null) => void = () => {};
    promptName.mockReturnValue(
      new Promise<string | null>((resolve) => {
        settle = resolve;
      }),
    );
    const scene = fakeScene();

    const pending = scene.toggleSeat(1);
    scene.generation = 2;
    settle('ひろ');
    await pending;

    expect(scene.commit).not.toHaveBeenCalled();
  });
});

describe('commit', () => {
  function fakeCommitScene() {
    return {
      room: createRoom(),
      commit: LifeLobbyScene.prototype['commit'],
    };
  }

  it('writes a room that actually changed', () => {
    commitRoom.mockClear();
    const scene = fakeCommitScene();

    scene.commit({ ...scene.room, phase: 'playing' });

    expect(commitRoom).toHaveBeenCalledTimes(1);
  });

  it('writes nothing when the transition changed nothing', () => {
    commitRoom.mockClear();
    const scene = fakeCommitScene();

    scene.commit(scene.room);

    expect(commitRoom).not.toHaveBeenCalled();
  });
});
