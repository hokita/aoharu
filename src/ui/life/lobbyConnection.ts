import type { RoomSummary } from '../../core/lobbyView';

export const CONNECT_TIMEOUT_MS = 15_000;

export type LobbyPhase = 'connecting' | 'reconnecting' | 'online' | 'offline';

export interface LobbySource {
  watchLobby(
    onRooms: (rooms: RoomSummary[]) => void,
    onError: (error: Error) => void,
    now: number,
  ): () => void;
  currentUid(): Promise<string>;
  now(): number;
  later(ms: number, fire: () => void): () => void;
}

export interface LobbyListener {
  rooms(rooms: RoomSummary[]): void;
  uid(uid: string): void;
  phase(phase: LobbyPhase): void;
}

export class LobbyConnection {
  private attempt = 0;
  private phase: LobbyPhase = 'connecting';
  private stopAttempt: (() => void) | null = null;

  constructor(
    private readonly source: LobbySource,
    private readonly listener: LobbyListener,
  ) {}

  connect(): void {
    const retrying = this.phase === 'offline' || this.phase === 'reconnecting';
    this.stop();
    const attempt = this.attempt;
    const current = () => attempt === this.attempt;
    let signedIn = false;
    let heard = false;
    const settle = () => {
      if (signedIn && heard && this.phase !== 'online') {
        cancelTimeout();
        this.enter('online');
      }
    };
    const fail = () => {
      if (!current()) return;
      this.stop();
      this.enter('offline');
    };
    this.enter(retrying ? 'reconnecting' : 'connecting');
    const cancelTimeout = this.source.later(CONNECT_TIMEOUT_MS, () => {
      if (current() && this.phase !== 'online') fail();
    });
    const stopWatch = this.source.watchLobby(
      (rooms) => {
        if (!current()) return;
        heard = true;
        this.listener.rooms(rooms);
        settle();
      },
      fail,
      this.source.now(),
    );
    this.stopAttempt = () => {
      cancelTimeout();
      stopWatch();
    };
    this.source.currentUid().then((uid) => {
      if (!current()) return;
      signedIn = true;
      this.listener.uid(uid);
      settle();
    }, fail);
  }

  stop(): void {
    this.attempt += 1;
    this.stopAttempt?.();
    this.stopAttempt = null;
  }

  private enter(phase: LobbyPhase): void {
    this.phase = phase;
    this.listener.phase(phase);
  }
}
