import { rollerHeight } from './course.ts';
import { centreX } from './terrain.ts';

export const FINE_REACH = 20;
export const LONGEST_ROW = 8;
const ROW_ERROR_RADIANS = 0.8e-3;
const NEAR_TOLERANCE = 0.004;
const SLOPE_PROBE = 0.01;

export type GroundRow = { z: number; height: number; rise: number; centre: number };

export type RowPlanner = {
  rows: (eye: number) => GroundRow[];
  row: (z: number) => GroundRow | undefined;
};

export function groundRow(z: number): GroundRow {
  const rise = (rollerHeight(z + SLOPE_PROBE) - rollerHeight(z - SLOPE_PROBE)) / (2 * SLOPE_PROBE);
  return { z, height: rollerHeight(z), rise, centre: centreX(z) };
}

function tolerance(z: number, eye: number): number {
  return Math.max(NEAR_TOLERANCE, Math.abs(z - eye) * ROW_ERROR_RADIANS);
}

export function rowPlanner(start: number, end: number, last?: RowPlanner): RowPlanner {
  const table = Array.from({ length: end - start + 1 }, (_, i) => {
    const z = start + i;
    return last?.row(z) ?? groundRow(z);
  });
  const at = (z: number) => table[z - start] ?? groundRow(z);
  const straight = (from: number, spacing: number, eye: number) =>
    (['height', 'centre'] as const).every((key) => {
      const a = at(from)[key];
      const b = at(from + spacing)[key];
      for (let k = 1; k < spacing; k++) {
        const drawn = a + ((b - a) * k) / spacing;
        const z = from + k;
        if (Math.abs(drawn - at(z)[key]) > tolerance(z, eye)) return false;
      }
      return true;
    });
  const fits = (z: number, spacing: number, eye: number) =>
    z % spacing === 0 &&
    z + spacing <= end &&
    Math.abs(z - eye) > FINE_REACH &&
    Math.abs(z + spacing - eye) > FINE_REACH &&
    (z > eye || z + spacing < eye) &&
    straight(z, spacing, eye);
  const next = (z: number, eye: number) => {
    for (let spacing = LONGEST_ROW; spacing > 1; spacing /= 2) {
      if (fits(z, spacing, eye)) return z + spacing;
    }
    return z + 1;
  };
  return {
    row: (z) => table[z - start],
    rows(eye) {
      const rows = [at(start)];
      let z = start;
      while (z < end) {
        z = next(z, eye);
        rows.push(at(z));
      }
      return rows;
    },
  };
}
