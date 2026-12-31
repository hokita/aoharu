export const RUN_SETTLE_SECONDS = 2;
const HITCHES_KEPT = 3;
export const COLLECTED = 'gc';
export const FULL_COLLECTED = 'full gc';
const COLLECTION_REPORT_LATE_MS = 120;

export type FrameTimes = {
  start: number;
  next: number;
  renderStart: number | null;
  renderEnd: number | null;
  physics: number;
  notes: string[];
};

export type FrameCost = {
  start: number;
  end: number;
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
    start: frame.start,
    end: frame.next,
    at: tenths(startSeconds - runStartedAt),
    total,
    physics: frame.physics,
    script,
    render,
    wait: Math.max(0, total - frame.physics - script - render),
    notes: frame.notes,
  };
}

export type HitchLog = { worst: FrameCost[]; collections: number; full: number };

function keepWorst(worst: FrameCost[], frame: FrameCost): FrameCost[] {
  const shortest = worst.at(HITCHES_KEPT - 1);
  if (shortest && frame.total <= shortest.total) return worst;
  return [...worst, frame].sort((a, b) => b.total - a.total).slice(0, HITCHES_KEPT);
}

export function recordFrame(log: HitchLog, frame: FrameCost): HitchLog {
  const worst = keepWorst(log.worst, frame);
  return worst === log.worst ? log : { ...log, worst };
}

export type CollectionKind = 'any' | 'full';

function tagged(frame: FrameCost, label: string, at: number): FrameCost {
  const around = at >= frame.start && at <= frame.end + COLLECTION_REPORT_LATE_MS;
  if (!around || frame.notes.includes(label)) return frame;
  return { ...frame, notes: [...frame.notes, label] };
}

export function noteCollection(
  log: HitchLog,
  kind: CollectionKind,
  at: number,
  runStartedAt: number | null,
): HitchLog {
  if (runStartedAt === null || at / 1000 < runStartedAt + RUN_SETTLE_SECONDS) return log;
  const label = kind === 'full' ? FULL_COLLECTED : COLLECTED;
  return {
    worst: log.worst.map((frame) => tagged(frame, label, at)),
    collections: log.collections + (kind === 'any' ? 1 : 0),
    full: log.full + (kind === 'full' ? 1 : 0),
  };
}

export function hitchLines({ worst, collections, full }: HitchLog): string[] {
  const count = `gc ${collections} · full ${full} (iOS unverified)`;
  if (worst.length === 0) return [count, 'hitches –'];
  return [
    count,
    ...worst.flatMap((cost, index) => {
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
    }),
  ];
}
