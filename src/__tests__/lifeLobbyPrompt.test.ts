import { describe, expect, it, vi } from 'vitest';

// The name prompt outlives the tap that opened it, so its coordination with
// the scene — dismissal, and a resolve that lands in a later visit — is glue
// worth exercising directly: call the prototype methods against a stand-in.
const promptName = vi.hoisted(() => vi.fn());
const savePlayerName = vi.hoisted(() => vi.fn());
const commitRoom = vi.hoisted(() => vi.fn(() => Promise.resolve(true)));

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ commitRoom, subscribeRoom: vi.fn() }));
vi.mock('../ui/nameInput', () => ({ promptName }));
vi.mock('../core/playerName', () => ({ loadPlayerName: () => '', savePlayerName }));

const { LifeLobbyScene } = await import('../scenes/LifeLobbyScene');
const { createRoom } = await import('../core/life/room');

/** A stand-in for the parts of LifeLobbyScene that toggleSeat touches. */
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
  // Another client pressing スタート starts the board underneath an open
  // prompt. Its overlay is position:fixed over the whole viewport, so leaving
  // it mounted would swallow every tap on the scene that replaced the lobby.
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

  // Phaser reuses the scene instance, so a prompt still open when the player
  // leaves and comes back would otherwise claim a seat for the visit before.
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
  /** A stand-in for the parts of LifeLobbyScene that commit touches. */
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

  // Every transition returns the room unchanged rather than throwing when it
  // does not apply — and commitRoom bumps the version on whatever it is
  // handed, so writing a no-op would reject a legitimate claim or スタート
  // another client has in flight.
  it('writes nothing when the transition changed nothing', () => {
    commitRoom.mockClear();
    const scene = fakeCommitScene();

    scene.commit(scene.room);

    expect(commitRoom).not.toHaveBeenCalled();
  });
});
