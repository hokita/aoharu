import type { Riding } from './riderPose.ts';
import type { Run } from './run.ts';

const DEGREES = Math.PI / 180;

export const SKID = { angle: 75 * DEGREES, easeSeconds: 0.08 };

const SKIDS_IN: ReadonlySet<Run['phase']> = new Set(['riding', 'landed', 'wobble']);

export function skidding(brake: boolean, run: Run, air: boolean): boolean {
  return brake && !air && SKIDS_IN.has(run.phase);
}

export function skidTarget(skids: boolean, riding: Riding): number {
  if (!skids) return 0;
  return riding === 'regular' ? SKID.angle : -SKID.angle;
}

export function easeSkid(current: number, target: number, dt: number): number {
  return target + (current - target) * Math.exp(-dt / SKID.easeSeconds);
}
