import { type HostedRoom, STALE_ROOM_MS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { gatedHittable, resetShown } from '../ui/life/resetGate';
import { hostedRoom } from './support/fakeRoomBackend';
import { liveState, lobbyWith, playing } from './support/roomFixtures';

const lobby = (): HostedRoom => hostedRoom(lobbyWith([0, 'a', 'あか']), { updatedAt: 1000 });

describe('resetShown', () => {
  it('shows リセット to the host', () => {
    expect(resetShown(lobby(), 'a', 1000)).toBe(true);
  });

  it('hides it from others until the table has been quiet for over ten minutes', () => {
    expect(resetShown(lobby(), 'b', 1000)).toBe(false);
    expect(resetShown(lobby(), 'b', 1001 + STALE_ROOM_MS)).toBe(true);
  });

  it('hides it while there is no table', () => {
    expect(resetShown(null, 'a', 1000)).toBe(false);
  });

  it('shows it to everyone once the match has finished', () => {
    const started = playing([0, 'a'], [1, 'c']);
    const finished = { ...started, state: { ...liveState(started), finished: true } };
    expect(resetShown(hostedRoom(finished, { updatedAt: 1000 }), 'b', 1000)).toBe(true);
  });
});

describe('gatedHittable', () => {
  const piece = () => ({
    visible: true,
    interactive: false,
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
    setInteractive() {
      this.interactive = true;
      return this;
    },
    disableInteractive() {
      this.interactive = false;
      return this;
    },
  });

  it('shows and arms the button only while it is allowed', () => {
    const [button, label] = [piece(), piece()];
    const [refused, refusedLabel] = [piece(), piece()];

    gatedHittable(button, label, () => true).setInteractive({ useHandCursor: true });
    gatedHittable(refused, refusedLabel, () => false).setInteractive({ useHandCursor: true });

    expect([button.visible, label.visible, button.interactive]).toEqual([true, true, true]);
    expect([refused.visible, refusedLabel.visible, refused.interactive]).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('hides the button whenever it is disarmed, so it never shows dead', () => {
    const [button, label] = [piece(), piece()];
    const gated = gatedHittable(button, label, () => true);
    gated.setInteractive({ useHandCursor: true });

    gated.disableInteractive();

    expect([button.visible, label.visible, button.interactive]).toEqual([false, false, false]);
  });
});
