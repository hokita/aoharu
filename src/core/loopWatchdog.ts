export interface LoopWatchdog {
  step(at: number): void;
  check(at: number, shouldBeRunning: boolean): boolean;
}

export function createLoopWatchdog(stalledAfterMs: number): LoopWatchdog {
  let lastActivity: number | null = null;
  let lastCheck: number | null = null;
  let reported = false;
  let rearm = false;

  return {
    step(at) {
      lastActivity = at;
    },

    check(at, shouldBeRunning) {
      const sinceCheck = lastCheck === null ? 0 : at - lastCheck;
      lastCheck = at;

      if (!shouldBeRunning) {
        rearm = true;
        lastActivity = at;
        return false;
      }

      if (sinceCheck > stalledAfterMs) {
        rearm = true;
      }

      if (rearm) {
        rearm = false;
        lastActivity = at;
        return false;
      }

      if (lastActivity === null) {
        lastActivity = at;
        return false;
      }

      if (reported) return false;
      if (at - lastActivity <= stalledAfterMs) return false;

      reported = true;
      return true;
    },
  };
}
