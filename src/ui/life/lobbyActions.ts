import { type HostedRoom, mayAct, type RoomAction, seatOf } from '@aoharu/life-core';
import type { SessionClock } from '../../net/roomSession';

export function seatTapAction(
  room: HostedRoom | null,
  uid: string,
  seat: number,
): RoomAction | 'prompt' {
  return room !== null && seatOf(room, uid) === seat ? { type: 'leave' } : 'prompt';
}

export function joinAction(room: HostedRoom | null, seat: number, name: string): RoomAction | null {
  return room === null ? null : { type: 'join', code: room.code, seat, name };
}

export function seatAllowed(
  room: HostedRoom | null,
  uid: string,
  seat: number,
  now: number,
): boolean {
  if (room === null) return false;
  const tap = seatTapAction(room, uid, seat);
  const action = tap === 'prompt' ? joinAction(room, seat, '') : tap;
  return action !== null && mayAct(room, uid, action, now);
}

export const CREATE_RETRY_MS = [2000, 4000, 8000, 15000] as const;

export interface TableOpenerDeps {
  create(restore: () => void): void;
  clock: Pick<SessionClock, 'after'>;
  onRetrying(retrying: boolean): void;
}

export class TableOpener {
  private creating = false;
  private missing = false;
  private failures = 0;
  private cancelRetry: (() => void) | null = null;

  constructor(private readonly deps: TableOpenerDeps) {}

  seen(room: HostedRoom | null, uid: string): void {
    this.missing = room === null;
    if (room !== null) {
      this.settle();
      return;
    }
    if (this.creating || this.cancelRetry !== null || uid === '') return;
    this.attempt();
  }

  dispose(): void {
    this.cancelRetry?.();
    this.cancelRetry = null;
  }

  private attempt(): void {
    this.creating = true;
    this.deps.create(() => this.failed());
  }

  private failed(): void {
    this.creating = false;
    if (!this.missing) return;
    const delay = CREATE_RETRY_MS[Math.min(this.failures, CREATE_RETRY_MS.length - 1)];
    this.failures += 1;
    this.deps.onRetrying(true);
    this.cancelRetry = this.deps.clock.after(delay, () => {
      this.cancelRetry = null;
      if (this.missing) this.attempt();
    });
  }

  private settle(): void {
    const wasRetrying = this.failures > 0;
    this.creating = false;
    this.failures = 0;
    this.dispose();
    if (wasRetrying) this.deps.onRetrying(false);
  }
}
