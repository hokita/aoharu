import { describe, expect, it, vi } from 'vitest';
import { COMMIT_STALLED_MS } from '../net/roomSession';
import { RETRY_LABEL } from '../ui/lifeEvent';
import { played } from './support/fakePlayback';
import { settle } from './support/fakeRoomBackend';
import { fakeErrorScene, stateAt } from './support/lifeStatusFixtures';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ roomBackend: { subscribe: vi.fn(), commit: vi.fn() } }));
vi.mock('../core/highScore', () => ({ saveBest: (_key: string, total: number) => total }));
vi.mock('../audio/player', () => ({
  playSfx: vi.fn(),
  startBgm: vi.fn(),
  stopBgm: vi.fn(),
  stopSfx: vi.fn(),
  unlockAudio: vi.fn(),
  audioReady: () => true,
}));

describe('advanceEvent, when the write never lands', () => {
  function open(clientId: string) {
    const scene = fakeErrorScene(clientId);
    scene.eventUi.visible = true;
    scene.nextButton.setVisible(true).setInteractive();
    return scene;
  }

  it('turns the ring on とじる while the write is in flight', () => {
    const scene = open('cid-a');

    scene.actions.advanceEvent();

    expect(scene.eventSpinner.visible).toBe(true);
    expect(scene.nextLabel.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('takes the ring down and closes the popup once the closed step arrives', () => {
    const scene = open('cid-a');
    scene.actions.advanceEvent();

    played(scene).playTurn(stateAt(2), vi.fn());

    expect(scene.eventSpinner.visible).toBe(false);
    expect(scene.eventUi.visible).toBe(false);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('takes the ring down when the popup is retired mid-write', () => {
    const scene = open('cid-a');
    scene.actions.advanceEvent();

    scene.setEventActive(false);

    expect(scene.eventSpinner.visible).toBe(false);
  });

  it('puts とじる back after a rejected write', async () => {
    const scene = open('cid-a');
    scene.backend.commit.mockRejectedValue(new Error('offline'));

    scene.actions.advanceEvent();
    await settle();

    expect(scene.nextButton.interactive).toBe(true);
    expect(scene.nextLabel.text).toBe(RETRY_LABEL);
    expect(scene.eventSpinner.visible).toBe(false);
  });

  it('puts とじる back after a write the version guard refused', async () => {
    const scene = open('cid-a');
    scene.backend.commit.mockResolvedValue(false);

    scene.actions.advanceEvent();
    await settle();

    expect(scene.nextButton.interactive).toBe(true);
    expect(scene.nextLabel.text).toBe(RETRY_LABEL);
    expect(scene.eventSpinner.visible).toBe(false);
  });

  it('leaves とじる down when the board halted before the refusal answered', async () => {
    const scene = open('cid-a');
    scene.backend.commit.mockResolvedValue(false);

    scene.actions.advanceEvent();
    scene.halted = true;
    await settle();

    expect(scene.nextButton.interactive).toBe(false);
  });

  it('leaves とじる down when the scene is leaving at the stall', () => {
    const scene = open('cid-a');

    scene.actions.advanceEvent();
    scene.leaving = true;
    scene.clock.advance(COMMIT_STALLED_MS);

    expect(scene.nextButton.interactive).toBe(false);
  });

  it('puts とじる back when the write is still in flight at the stall', async () => {
    const scene = open('cid-a');

    scene.actions.advanceEvent();
    expect(scene.nextButton.interactive).toBe(false);
    scene.clock.advance(COMMIT_STALLED_MS);

    expect(scene.nextButton.interactive).toBe(true);
    expect(scene.nextLabel.text).toBe(RETRY_LABEL);
  });

  it('leaves the button alone when the stall finds a room that moved on', () => {
    const scene = open('cid-a');

    scene.actions.advanceEvent();
    scene.backend.push({ ...scene.room, version: scene.room.version + 1 });
    scene.clock.advance(COMMIT_STALLED_MS);

    expect(scene.nextButton.interactive).toBe(false);
  });

  it('ignores a superseded attempt answering while the retry is in flight', async () => {
    const scene = open('cid-a');
    let refuseFirst = (_landed: boolean) => {};
    scene.backend.commit.mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        refuseFirst = resolve;
      }),
    );

    scene.actions.advanceEvent();
    scene.clock.advance(COMMIT_STALLED_MS);
    scene.actions.advanceEvent();
    expect(scene.eventSpinner.visible).toBe(true);

    refuseFirst(false);
    await settle();

    expect(scene.eventSpinner.visible).toBe(true);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('cancels the stall watchdog once the write lands', async () => {
    const scene = open('cid-a');
    scene.backend.commit.mockResolvedValue(true);

    scene.actions.advanceEvent();
    await settle();
    scene.clock.advance(COMMIT_STALLED_MS);

    expect(scene.clock.pending()).toBe(0);
    expect(scene.nextButton.interactive).toBe(false);
  });

  it('re-arms ルーレット after a spin the version guard refused', async () => {
    const scene = fakeErrorScene('cid-a');
    scene.room = { ...scene.room, state: { ...stateAt(2), turn: 0 } };
    scene.state = { ...stateAt(2), turn: 0 };
    scene.backend.commit.mockResolvedValue(false);

    scene.tumble.start();
    scene.actions.spinPressed();
    expect(scene.spin.mode).toBe('disabled');
    await settle();

    expect(scene.spin.mode).toBe('throw');
  });

  it('takes カード down with the die when a spin is minted', () => {
    const scene = fakeErrorScene('cid-a');
    scene.room = { ...scene.room, state: { ...stateAt(2), turn: 0 } };
    scene.state = { ...stateAt(2), turn: 0 };
    scene.cardsButton.interactive = true;

    scene.tumble.start();
    scene.actions.spinPressed();

    expect(scene.cardsButton.interactive).toBe(false);
  });

  it('takes やすむ down with the die when a spin is minted', () => {
    const scene = fakeErrorScene('cid-a');
    scene.room = { ...scene.room, state: { ...stateAt(2), turn: 0 } };
    scene.state = { ...stateAt(2), turn: 0 };
    scene.restButton.interactive = true;

    scene.tumble.start();
    scene.actions.spinPressed();

    expect(scene.restButton.interactive).toBe(false);
  });
});
