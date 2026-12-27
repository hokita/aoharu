import { type HostedRoom, mayAct } from '@aoharu/life-core';
import type { Hittable } from './overlay';

export function resetShown(room: HostedRoom | null, uid: string, now: number): boolean {
  return room !== null && mayAct(room, uid, { type: 'reset' }, now);
}

export function gatedHittable(target: Hittable, allowed: () => boolean): Hittable {
  return {
    setInteractive: (config) =>
      allowed() ? target.setInteractive(config) : target.disableInteractive(),
    disableInteractive: () => target.disableInteractive(),
  };
}
