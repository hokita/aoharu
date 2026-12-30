function polyBlep(phase: number, increment: number): number {
  if (phase < increment) {
    const t = phase / increment;
    return t + t - t * t - 1;
  }
  if (phase > 1 - increment) {
    const t = (phase - 1) / increment;
    return t * t + t + t + 1;
  }
  return 0;
}

export function saw(phase: number, increment: number): number {
  return 2 * phase - 1 - polyBlep(phase, increment);
}

export function square(phase: number, increment: number): number {
  const half = (phase + 0.5) % 1;
  return (phase < 0.5 ? 1 : -1) + polyBlep(phase, increment) - polyBlep(half, increment);
}

export function advance(phase: number, increment: number): number {
  const next = phase + increment;
  return next >= 1 ? next - 1 : next;
}

export function centsToRatio(cents: number): number {
  return 2 ** (cents / 1200);
}
