import {
  createRoom,
  type HostedRoom,
  isMatchLive,
  type Room,
  type RoomAction,
} from '@aoharu/life-core';
import { loadPlayerName, savePlayerName } from '../../core/playerName';
import { ensureGlyphs } from '../fontReady';
import { promptName } from '../nameInput';
import { joinAction, seatTapAction } from './lobbyActions';

export interface RoomHooks {
  commit(action: RoomAction, version: number): void;
  render(): void;
  openBoard(): void;
}

export interface RoomSnapshot {
  room: Room;
  hosted: HostedRoom | null;
  clientId: string;
  offline: boolean;
  missing: boolean;
  resyncing: boolean;
}

export class RoomController {
  private room: Room = createRoom();
  private hosted: HostedRoom | null = null;
  private clientId = '';
  private offline = false;
  private missing = false;
  private resyncing = false;
  private leavingNow = false;
  private closed = false;
  private promptAbort: AbortController | null = null;

  constructor(private readonly hooks: RoomHooks) {}

  get leaving(): boolean {
    return this.leavingNow;
  }

  snapshot(): RoomSnapshot {
    return {
      room: this.room,
      hosted: this.hosted,
      clientId: this.clientId,
      offline: this.offline,
      missing: this.missing,
      resyncing: this.resyncing,
    };
  }

  identify(uid: string): void {
    this.clientId = uid;
  }

  leave(): void {
    if (this.hosted?.members.includes(this.clientId)) this.commit({ type: 'leave' });
    this.leavingNow = true;
  }

  setOffline(offline: boolean): void {
    this.offline = offline;
    this.hooks.render();
  }

  onRoom(room: HostedRoom | null): void {
    if (this.leavingNow) return;

    this.offline = false;
    this.resyncing = false;
    this.missing = room === null;
    this.hosted = room;
    this.room = room ?? createRoom();

    void ensureGlyphs(this.room.names?.join('') ?? '').then(() => {
      if (this.closed || this.leavingNow) return;
      this.hooks.render();
    });

    if (isMatchLive(this.room)) {
      this.leavingNow = true;
      this.hooks.openBoard();
      return;
    }
    this.hooks.render();
  }

  onError(): void {
    this.setOffline(true);
  }

  onResync(): void {
    this.resyncing = true;
    this.hooks.render();
  }

  async toggleSeat(seat: number): Promise<void> {
    const tap = seatTapAction(this.hosted, this.clientId, seat);
    if (tap !== 'prompt') {
      this.commit(tap);
      return;
    }

    const controller = new AbortController();
    this.promptAbort = controller;
    const name = await promptName({
      label: 'なまえを入力',
      value: loadPlayerName(),
      signal: controller.signal,
      theme: 'day',
    });
    if (this.promptAbort === controller) this.promptAbort = null;
    if (name === null) return;
    if (this.closed || this.leavingNow) return;

    savePlayerName(name);
    const join = joinAction(this.hosted, seat, name);
    if (join !== null) this.commit(join);
  }

  commit(action: RoomAction): void {
    this.hooks.commit(action, this.room.version);
  }

  close(): void {
    this.closed = true;
    this.promptAbort?.abort();
    this.promptAbort = null;
  }
}
