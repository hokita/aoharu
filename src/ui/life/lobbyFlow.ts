import type { SceneVisit, VisitToken } from '../sceneVisit';
import { parseRoomCode } from './lobbyRows';

export interface LobbyFlowParts {
  createRoom(): Promise<string>;
  promptCode(signal: AbortSignal): Promise<string | null>;
  open(roomId: string): void;
  notice(text: string): void;
}

export class LobbyFlow {
  private opened: VisitToken | null = null;

  constructor(
    private readonly visit: SceneVisit,
    private readonly parts: LobbyFlowParts,
  ) {}

  async createRoom(): Promise<void> {
    const token = this.visit.token();
    try {
      const roomId = await this.parts.createRoom();
      this.open(token, roomId);
    } catch {
      if (token.live()) this.parts.notice('へやをつくれませんでした');
    }
  }

  async enterCode(): Promise<void> {
    const token = this.visit.token();
    const typed = await this.parts.promptCode(token.signal);
    if (typed === null || !token.live()) return;
    const code = parseRoomCode(typed);
    if (code === null) this.parts.notice('コードがちがいます');
    else this.open(token, code);
  }

  whileHere<T>(promise: Promise<T>, onValue: (value: T) => void, onError: () => void): void {
    const token = this.visit.token();
    promise.then(
      (value) => {
        if (token.live()) onValue(value);
      },
      () => {
        if (token.live()) onError();
      },
    );
  }

  private open(token: VisitToken, roomId: string): void {
    if (!token.live() || this.opened?.live()) return;
    this.opened = token;
    this.parts.open(roomId);
  }
}
