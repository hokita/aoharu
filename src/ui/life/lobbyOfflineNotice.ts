interface Shown {
  setVisible(visible: boolean): unknown;
}

interface Labelled extends Shown {
  setText(text: string): unknown;
}

export interface OfflineNoticeParts {
  message: Labelled;
  retry: { image: Shown; label: Labelled };
  setRetryLive(live: boolean): void;
}

export class LobbyOfflineNotice {
  constructor(private readonly parts: OfflineNoticeParts) {}

  show(notice: { text: string; retry: string } | null): void {
    const { message, retry, setRetryLive } = this.parts;
    const visible = notice !== null;
    message.setVisible(visible);
    retry.image.setVisible(visible);
    retry.label.setVisible(visible);
    if (notice) {
      message.setText(notice.text);
      retry.label.setText(notice.retry);
    }
    setRetryLive(visible);
  }
}
