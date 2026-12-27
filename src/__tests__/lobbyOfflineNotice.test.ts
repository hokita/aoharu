import { describe, expect, it, vi } from 'vitest';
import { LobbyOfflineNotice, type OfflineNoticeParts } from '../ui/life/lobbyOfflineNotice';
import { OFFLINE_TEXT, RECONNECTING_TEXT, RETRY_TEXT } from '../ui/life/lobbyRows';

function shown() {
  return {
    visible: true,
    text: '',
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
    setText(text: string) {
      this.text = text;
      return this;
    },
  };
}

function setup() {
  const parts = {
    message: shown(),
    retry: { image: shown(), label: shown() },
    setRetryLive: vi.fn(),
  } satisfies OfflineNoticeParts;
  return { parts, notice: new LobbyOfflineNotice(parts) };
}

describe('LobbyOfflineNotice', () => {
  it('shows the problem and a live retry while offline', () => {
    const { parts, notice } = setup();

    notice.show({ text: OFFLINE_TEXT, retry: RETRY_TEXT, retryLive: true });

    expect(parts.message).toMatchObject({ visible: true, text: OFFLINE_TEXT });
    expect(parts.retry.label).toMatchObject({ visible: true, text: RETRY_TEXT });
    expect(parts.retry.image.visible).toBe(true);
    expect(parts.setRetryLive).toHaveBeenLastCalledWith(true);
  });

  it('shows the pending retry without letting it be tapped again', () => {
    const { parts, notice } = setup();

    notice.show({ text: RECONNECTING_TEXT, retry: RETRY_TEXT, retryLive: false });

    expect(parts.message).toMatchObject({ visible: true, text: RECONNECTING_TEXT });
    expect(parts.retry.image.visible).toBe(true);
    expect(parts.setRetryLive).toHaveBeenLastCalledWith(false);
  });

  it('hides everything and stops the retry taking taps while online', () => {
    const { parts, notice } = setup();

    notice.show(null);

    expect(parts.message.visible).toBe(false);
    expect(parts.retry.image.visible).toBe(false);
    expect(parts.retry.label.visible).toBe(false);
    expect(parts.setRetryLive).toHaveBeenLastCalledWith(false);
  });
});
