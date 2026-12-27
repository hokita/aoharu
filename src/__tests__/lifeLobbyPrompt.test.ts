import { describe, expect, it, vi } from 'vitest';

const promptName = vi.hoisted(() => vi.fn());
const savePlayerName = vi.hoisted(() => vi.fn());

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ roomBackend: { subscribe: vi.fn(), commit: vi.fn() } }));
vi.mock('../ui/nameInput', () => ({ promptName }));
vi.mock('../core/playerName', () => ({ loadPlayerName: () => '', savePlayerName }));

const { LifeLobbyScene } = await import('../scenes/LifeLobbyScene');
const { createRoom } = await import('@aoharu/life-core');
const { hostedRoom } = await import('./support/fakeRoomBackend');

function fakeScene() {
  return {
    room: createRoom(),
    hosted: hostedRoom(createRoom()),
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

    expect(scene.commit).toHaveBeenCalledWith({
      type: 'join',
      code: 'ABC234',
      seat: 1,
      name: 'ひろ',
    });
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
