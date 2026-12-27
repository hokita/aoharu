import type { RoomSummary } from '../../core/lobbyView';

export interface LobbySource {
  watchLobby(
    onRooms: (rooms: RoomSummary[]) => void,
    onError: (error: Error) => void,
    now: number,
  ): () => void;
  currentUid(): Promise<string>;
  now(): number;
}

export interface LobbyListener {
  rooms(rooms: RoomSummary[]): void;
  uid(uid: string): void;
  offline(offline: boolean): void;
}

export class LobbyConnection {
  private attempt = 0;
  private stopWatch: (() => void) | null = null;

  constructor(
    private readonly source: LobbySource,
    private readonly listener: LobbyListener,
  ) {}

  connect(): void {
    this.stop();
    const attempt = this.attempt;
    const current = () => attempt === this.attempt;
    const fail = () => {
      if (!current()) return;
      this.stop();
      this.listener.offline(true);
    };
    this.listener.offline(false);
    this.stopWatch = this.source.watchLobby(
      (rooms) => {
        if (current()) this.listener.rooms(rooms);
      },
      fail,
      this.source.now(),
    );
    this.source.currentUid().then((uid) => {
      if (current()) this.listener.uid(uid);
    }, fail);
  }

  stop(): void {
    this.attempt += 1;
    this.stopWatch?.();
    this.stopWatch = null;
  }
}
