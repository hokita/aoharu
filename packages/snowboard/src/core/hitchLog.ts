export const RUN_SETTLE_SECONDS = 2;
const HITCHES_KEPT = 3;

export type FrameTimes = {
  start: number;
  next: number;
  renderStart: number | null;
  renderEnd: number | null;
  physics: number;
  notes: string[];
};

export type FrameCost = {
  at: number;
  total: number;
  physics: number;
  script: number;
  render: number;
  wait: number;
  notes: string[];
};

const tenths = (value: number) => Math.round(value * 10) / 10;

export function frameCost(frame: FrameTimes, runStartedAt: number | null): FrameCost | null {
  const startSeconds = frame.start / 1000;
  if (runStartedAt === null || startSeconds < runStartedAt + RUN_SETTLE_SECONDS) return null;
  const total = frame.next - frame.start;
  const drew = frame.renderStart !== null && frame.renderEnd !== null;
  const script = drew ? Math.max(0, (frame.renderStart ?? 0) - frame.start - frame.physics) : 0;
  const render = drew ? (frame.renderEnd ?? 0) - (frame.renderStart ?? 0) : 0;
  return {
    at: tenths(startSeconds - runStartedAt),
    total,
    physics: frame.physics,
    script,
    render,
    wait: Math.max(0, total - frame.physics - script - render),
    notes: frame.notes,
  };
}

export function keepWorst(worst: FrameCost[], frame: FrameCost): FrameCost[] {
  return [...worst, frame].sort((a, b) => b.total - a.total).slice(0, HITCHES_KEPT);
}

export function hitchLines(worst: FrameCost[]): string[] {
  if (worst.length === 0) return ['hitches –'];
  return worst.flatMap((cost, index) => {
    const rank = `#${index + 1}`;
    const head = [`${rank} ${cost.at.toFixed(1)} s`, `${Math.round(cost.total)} ms`];
    const notes = cost.notes.length > 0 ? [cost.notes.join(', ')] : [];
    const split = [
      `phys ${cost.physics.toFixed(1)}`,
      `js ${cost.script.toFixed(1)}`,
      `draw ${cost.render.toFixed(1)}`,
      `wait ${cost.wait.toFixed(1)}`,
    ];
    return [[...head, ...notes].join(' · '), `${rank} ${split.join(' · ')}`];
  });
}
