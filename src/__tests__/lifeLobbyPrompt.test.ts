import { describe, expect, it, vi } from 'vitest';

const promptName = vi.hoisted(() => vi.fn());
const savePlayerName = vi.hoisted(() => vi.fn());

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ roomBackend: { subscribe: vi.fn(), commit: vi.fn() } }));
vi.mock('../ui/nameInput', () => ({ promptName }));
vi.mock('../core/playerName', () => ({ loadPlayerName: () => '', savePlayerName }));

const { LobbyController } = await import('../ui/life/lobbyController');
const { createRoom } = await import('@aoharu/life-core');
const { hostedRoom } = await import('./support/fakeRoomBackend');

function seatedController() {
  const commit = vi.fn();
  const lobby = new LobbyController({ commit, render: vi.fn(), openBoard: vi.fn(), seen: vi.fn() });
  lobby.identify('cid-a');
  lobby.onRoom(hostedRoom(createRoom()));
  return { lobby, commit };
}

describe('the lobby name prompt', () => {
  it('is dismissed when the scene that opened it goes away', () => {
    promptName.mockReturnValue(new Promise<string | null>(() => {}));
    const { lobby } = seatedController();

    void lobby.toggleSeat(1);
    const { signal } = promptName.mock.calls[0][0];
    expect(signal.aborted).toBe(false);

    lobby.close();

    expect(signal.aborted).toBe(true);
  });

  it('claims the seat when the prompt resolves in the same visit', async () => {
    promptName.mockResolvedValue('ひろ');
    const { lobby, commit } = seatedController();

    await lobby.toggleSeat(1);

    expect(commit).toHaveBeenCalledWith(
      {
        type: 'join',
        code: 'ABC234',
        seat: 1,
        name: 'ひろ',
      },
      0,
    );
  });

  it('drops a claim whose prompt resolves into a later visit', async () => {
    let settle: (value: string | null) => void = () => {};
    promptName.mockReturnValue(
      new Promise<string | null>((resolve) => {
        settle = resolve;
      }),
    );
    const { lobby, commit } = seatedController();

    const pending = lobby.toggleSeat(1);
    lobby.close();
    settle('ひろ');
    await pending;

    expect(commit).not.toHaveBeenCalled();
  });
});
