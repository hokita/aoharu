import { type HostedRoom, mayAct } from '@aoharu/life-core';
import type { Hittable } from './overlay';

export function resetShown(room: HostedRoom | null, uid: string, now: number): boolean {
  return room !== null && mayAct(room, uid, { type: 'reset' }, now);
}

interface Showable {
  setVisible(visible: boolean): unknown;
}

export function gatedHittable(
  target: Hittable & Showable,
  label: Showable,
  allowed: () => boolean,
): Hittable {
  const hide = () => {
    target.setVisible(false);
    label.setVisible(false);
    target.disableInteractive();
  };
  return {
    setInteractive: (config) => {
      if (!allowed()) {
        hide();
        return;
      }
      target.setVisible(true);
      label.setVisible(true);
      target.setInteractive(config);
    },
    disableInteractive: hide,
  };
}
