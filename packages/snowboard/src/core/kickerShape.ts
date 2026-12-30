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

function heightAcross(section: [number, number][], across: number): number {
  for (let k = 0; k < section.length - 1; k++) {
    const [x0, y0] = section[k] ?? [0, 0];
    const [x1, y1] = section[k + 1] ?? [0, 0];
    if (across <= x0 && across >= x1 && x0 > x1)
      return y0 + ((y1 - y0) * (across - x0)) / (x1 - x0);
  }
  return 0;
}

export function kickerSurface(across: number, along: number): number {
  if (along < 0 || along >= KICKER.length) return 0;
  const row = (along / KICKER.length) * shape.runSteps;
  const first = Math.floor(row);
  const t = row - first;
  const near = crossSection(first);
  const far = crossSection(first + 1);
  const section = near.map(([x, y], k): [number, number] => {
    const [fx, fy] = far[k] ?? [x, y];
    return [x + (fx - x) * t, y + (fy - y) * t];
  });
  return heightAcross(section, across);
}

export function kickerRows(): KickerPoint[][] {
  return Array.from({ length: shape.runSteps + 1 }, (_, row) => crossSection(row));
}
