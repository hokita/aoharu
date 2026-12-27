import type Phaser from 'phaser';

import type { SessionClock } from '../net/roomSession';

type TimeSource = {
  readonly now: number;
  delayedCall(delay: number, callback: () => void): Pick<Phaser.Time.TimerEvent, 'remove'>;
};

export function sceneClock(time: TimeSource): SessionClock {
  return {
    now: () => time.now,
    after: (ms, run) => {
      const event = time.delayedCall(ms, run);
      return () => event.remove();
    },
  };
}
