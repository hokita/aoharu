import shape from '../../blender/props/scripts/kicker.json' with { type: 'json' };

export const KICKER = {
  length: shape.length,
  width: shape.width,
  height: shape.height,
};

const HALF_TOP = KICKER.width / 2;
const TOP_STEPS = 4;

export type KickerPoint = [number, number, number];

export function rampHeight(along: number): number {
  const t = Math.min(Math.max(along / KICKER.length, 0), 1);
  return KICKER.height * t * t;
}

export function bankRun(along: number): number {
  return shape.bankMin + shape.bankPerHeight * rampHeight(along);
}

export const KICKER_HALF_FOOTPRINT = HALF_TOP + bankRun(KICKER.length);

function bankFall(outward: number): number {
  const s = Math.min(Math.max(outward, 0), 1);
  return 1 - s * s * (3 - 2 * s);
}

const rowAlong = (row: number) => (row / shape.runSteps) * KICKER.length;

function bankHeight(top: number, step: number): number {
  return top * bankFall(step / shape.bankSteps);
}

function crossSection(row: number): KickerPoint[] {
  const along = rowAlong(row);
  const top = rampHeight(along);
  const run = bankRun(along);
  const bank = Array.from({ length: shape.bankSteps + 1 }, (_, k): [number, number] => {
    const step = shape.bankSteps - k;
    return [HALF_TOP + (run * step) / shape.bankSteps, bankHeight(top, step)];
  });
  const middle = Array.from({ length: TOP_STEPS - 1 }, (_, k): [number, number] => [
    HALF_TOP - (2 * HALF_TOP * (k + 1)) / TOP_STEPS,
    top,
  ]);
  const left = [...bank].reverse().map(([x, y]): [number, number] => [-x, y]);
  return [...bank, ...middle, ...left].map(([x, y]) => [x, y, along]);
}

const ROWS: KickerPoint[][] = Array.from({ length: shape.runSteps + 1 }, (_, row) =>
  crossSection(row),
);

function blend(near: KickerPoint[], far: KickerPoint[], k: number, axis: 0 | 1, t: number) {
  const value = near[k]?.[axis] ?? 0;
  const target = far[k]?.[axis] ?? value;
  return value + (target - value) * t;
}

export function kickerSurface(across: number, along: number): number {
  if (along < 0 || along >= KICKER.length) return 0;
  const row = (along / KICKER.length) * shape.runSteps;
  const first = Math.floor(row);
  const t = row - first;
  const near = ROWS[first] ?? [];
  const far = ROWS[first + 1] ?? [];
  let x0 = blend(near, far, 0, 0, t);
  let y0 = blend(near, far, 0, 1, t);
  for (let k = 1; k < near.length; k++) {
    const x1 = blend(near, far, k, 0, t);
    const y1 = blend(near, far, k, 1, t);
    if (across <= x0 && across >= x1 && x0 > x1)
      return y0 + ((y1 - y0) * (across - x0)) / (x1 - x0);
    x0 = x1;
    y0 = y1;
  }
  return 0;
}

export function kickerRows(): KickerPoint[][] {
  return ROWS.map((row) => row.map(([x, y, z]): KickerPoint => [x, y, z]));
}
