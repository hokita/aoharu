type Rgb = readonly [number, number, number];

export type RingSpec = {
  radius: number;
  columns: number;
  base: number;
  ridge: readonly [number, number];
  snowFraction: number;
  seed: number;
  rock: Rgb;
  snow: Rgb;
  haze: Rgb;
};

export type RingMesh = { positions: number[]; colors: number[]; indices: number[] };

const HAZE: Rgb = [0.79, 0.85, 0.93];

export const MOUNTAIN_RINGS: readonly RingSpec[] = [
  {
    radius: 150,
    columns: 180,
    base: -7,
    ridge: [0, 3.5],
    snowFraction: 0.95,
    seed: 3,
    rock: [0.17, 0.26, 0.38],
    snow: [0.8, 0.86, 0.94],
    haze: HAZE,
  },
  {
    radius: 170,
    columns: 180,
    base: -7,
    ridge: [0.5, 5],
    snowFraction: 0.55,
    seed: 11,
    rock: [0.34, 0.46, 0.62],
    snow: [0.88, 0.92, 0.98],
    haze: HAZE,
  },
  {
    radius: 190,
    columns: 200,
    base: -7,
    ridge: [2, 9],
    snowFraction: 0.3,
    seed: 29,
    rock: [0.52, 0.62, 0.77],
    snow: [0.98, 0.99, 1],
    haze: HAZE,
  },
];

const HARMONICS = [
  { k: 5, weight: 1 },
  { k: 11, weight: 0.7 },
  { k: 23, weight: 0.45 },
  { k: 47, weight: 0.22 },
  { k: 97, weight: 0.08 },
];
const DEGREES = Math.PI / 180;

function phases(seed: number): number[] {
  let state = seed >>> 0;
  return HARMONICS.map(() => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state / 4294967296) * Math.PI * 2;
  });
}

function skyline(spec: RingSpec): number[] {
  const offsets = phases(spec.seed);
  const raw = Array.from({ length: spec.columns }, (_, column) => {
    const theta = (column / spec.columns) * Math.PI * 2;
    return HARMONICS.reduce(
      (sum, { k, weight }, i) =>
        sum + weight * (1 - Math.abs(Math.sin(k * theta + (offsets[i] ?? 0)))),
      0,
    );
  });
  const low = Math.min(...raw);
  const high = Math.max(...raw);
  const [bottom, top] = spec.ridge;
  return raw.map((value) => bottom + ((value - low) / (high - low)) * (top - bottom));
}

export function mountainRing(spec: RingSpec): RingMesh {
  const ridge = skyline(spec);
  const [bottom, top] = spec.ridge;
  const snowline = bottom + (top - bottom) * spec.snowFraction;
  const baseY = spec.radius * Math.tan(spec.base * DEGREES);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let column = 0; column <= spec.columns; column++) {
    const index = column % spec.columns;
    const theta = (index / spec.columns) * Math.PI * 2;
    const x = Math.sin(theta) * spec.radius;
    const z = Math.cos(theta) * spec.radius;
    const elevation = ridge[index] ?? bottom;
    positions.push(x, baseY, z, x, spec.radius * Math.tan(elevation * DEGREES), z);
    colors.push(...spec.haze, ...(elevation >= snowline ? spec.snow : spec.rock));
    if (column < spec.columns) {
      const a = column * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  return { positions, colors, indices };
}
