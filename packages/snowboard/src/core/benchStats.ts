import type { Phase } from './run.ts';

export type RouteEventKind = 'air' | 'fall' | 'respawn';

export type RouteEvent = { at: number; kind: RouteEventKind };

export type BenchFrame = { at: number; ms: number; compiled?: boolean };

export type Growth = {
  geometries: number;
  textures: number;
  programs: number;
  draws: number;
  trail: number;
};

export type PassResult = {
  name: string;
  baseline: boolean;
  summary: PassSummary;
  strip: number[];
  growth: Growth[];
  collections: number;
  full: number;
  events: RouteEvent[];
  hidden: boolean;
};

export type PassSummary = {
  frames: number;
  compiles: number;
  minFps: number;
  p95: number;
  p99: number;
  over25: number[];
  over33: number[];
};

const WINDOW_SECONDS = 0.5;
const LONG_MS = 25;
const MISSED_TWO_MS = 33;

function percentile(sorted: number[], share: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
}

function lowestWindowFps(frames: BenchFrame[], seconds: number): number {
  const complete = Math.floor(seconds / WINDOW_SECONDS);
  const windows = new Map<number, { count: number; ms: number }>();
  for (const frame of frames) {
    const index = Math.floor(frame.at / WINDOW_SECONDS);
    if (index >= complete) continue;
    const window = windows.get(index) ?? { count: 0, ms: 0 };
    windows.set(index, { count: window.count + 1, ms: window.ms + frame.ms });
  }
  const fps = [...windows.values()].map((window) => (window.count * 1000) / window.ms);
  return fps.length > 0 ? Math.round(Math.min(...fps)) : 0;
}

const tenths = (value: number) => Math.round(value * 10) / 10;

export function summarizePass(all: BenchFrame[], seconds: number): PassSummary {
  const frames = all.filter((frame) => !frame.compiled);
  const sorted = frames.map((frame) => frame.ms).sort((a, b) => a - b);
  const timesOver = (ms: number) => frames.filter((f) => f.ms > ms).map((f) => tenths(f.at));
  return {
    frames: frames.length,
    compiles: all.length - frames.length,
    minFps: lowestWindowFps(frames, seconds),
    p95: percentile(sorted, 0.95),
    p99: percentile(sorted, 0.99),
    over25: timesOver(LONG_MS),
    over33: timesOver(MISSED_TWO_MS),
  };
}

export function frameStrip(frames: BenchFrame[], seconds: number, slices: number): number[] {
  const strip = new Array<number>(slices).fill(0);
  for (const frame of frames) {
    const slice = Math.min(slices - 1, Math.floor((frame.at / seconds) * slices));
    strip[slice] = Math.max(strip[slice] ?? 0, frame.ms);
  }
  return strip;
}

const GROWTH_KEYS: (keyof Growth)[] = ['geometries', 'textures', 'programs', 'draws', 'trail'];

export function growthText(samples: Growth[]): string {
  const first = samples[0];
  const last = samples.at(-1);
  if (!first || !last) return '';
  return GROWTH_KEYS.map((key) => `${key} ${first[key]}→${last[key]}`).join(' · ');
}

const SLOW_TIMES_SHOWN = 6;

export function passHeadline({
  summary,
  collections,
  full,
  events,
}: Pick<PassResult, 'summary' | 'collections' | 'full' | 'events'>): string {
  return [
    `>33 ${summary.over33.length}`,
    `>25 ${summary.over25.length}`,
    `p95 ${summary.p95.toFixed(1)}`,
    `p99 ${summary.p99.toFixed(1)} ms`,
    `min ${summary.minFps} fps`,
    `gc ${collections}/${full}`,
    `airs ${events.filter((event) => event.kind === 'air').length}`,
    ...(summary.compiles > 0 ? [`new shaders ${summary.compiles}`] : []),
  ].join(' · ');
}

export function slowFrameLine(times: number[]): string | null {
  if (times.length === 0) return null;
  const shown = times.slice(0, SLOW_TIMES_SHOWN).map((time) => time.toFixed(1));
  const more = times.length > SLOW_TIMES_SHOWN ? ' …' : '';
  return `>33 ms at ${shown.join(' ')}${more} s`;
}

export function newestProgram(programs: readonly { id: number }[]): number {
  let newest = 0;
  for (const program of programs) newest = Math.max(newest, program.id);
  return newest;
}

export function routeEvent(previous: Phase, next: Phase): RouteEventKind | null {
  if (next === previous) return null;
  if (next === 'air') return 'air';
  if (next === 'fallen') return 'fall';
  if (previous === 'fallen') return 'respawn';
  return null;
}

export function routeLine(events: RouteEvent[]): string | null {
  if (events.length === 0) return null;
  return `${events.map((event) => `${event.kind} ${event.at.toFixed(1)}`).join(' · ')} s`;
}
