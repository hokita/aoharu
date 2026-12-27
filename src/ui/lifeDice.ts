export type SpinMode = 'disabled' | 'roll' | 'throw' | 'waiting';

export interface SpinControl {
  label: string;
  style: 'primary' | 'disabled';
  enabled: boolean;
}

export function spinControl(mode: SpinMode): SpinControl {
  switch (mode) {
    case 'disabled':
      return { label: 'サイコロを振る', style: 'disabled', enabled: false };
    case 'roll':
      return { label: 'サイコロを振る', style: 'primary', enabled: true };
    case 'throw':
      return { label: 'なげる！', style: 'primary', enabled: true };
    case 'waiting':
      return { label: 'なげています…', style: 'disabled', enabled: false };
  }
}

export const TUMBLE_FLOOR_MS = 450;

export function canThrow(armedAt: number, now: number): boolean {
  return now - armedAt >= TUMBLE_FLOOR_MS;
}

export interface ThrowPose {
  lift: number;
  angle: number;
  scale: number;
}

const TOSS_END = 0.7;
const BOUNCE = 0.18;
const SPIN = 3 * Math.PI;
const GROW = 0.35;

export function throwPose(t: number): ThrowPose {
  const at = Math.min(1, Math.max(0, t));
  const arc =
    at < TOSS_END
      ? Math.sin((Math.PI * at) / TOSS_END)
      : Math.sin((Math.PI * (at - TOSS_END)) / (1 - TOSS_END)) * BOUNCE;

  return {
    lift: arc,
    angle: SPIN * (1 - at) ** 2,
    scale: 1 + (at < TOSS_END ? arc * GROW : 0),
  };
}
