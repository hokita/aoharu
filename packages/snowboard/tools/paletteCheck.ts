export type Palette = { tolerance: number; regions: Record<string, string> };
export type Point = [number, number];
export type PaletteSamples = { width: number; height: number; regions: Record<string, Point[]> };
export type DecodedImage = { width: number; height: number; data: Uint8ClampedArray };
type Rgb = [number, number, number];

const HEX = /^#[0-9A-Fa-f]{6}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPoint(value: unknown): value is Point {
  return (
    Array.isArray(value) && value.length === 2 && value.every((n) => Number.isInteger(n) && n >= 0)
  );
}

export function parsePalette(text: string): Palette {
  const value: unknown = JSON.parse(text);
  if (
    isRecord(value) &&
    typeof value.tolerance === 'number' &&
    isRecord(value.regions) &&
    Object.values(value.regions).every((code) => typeof code === 'string' && HEX.test(code))
  ) {
    const regions = Object.fromEntries(
      Object.entries(value.regions).map(([k, v]) => [k, String(v)]),
    );
    return { tolerance: value.tolerance, regions };
  }
  throw new Error('palette needs a numeric "tolerance" and "regions" of #RRGGBB colours');
}

export function parseSamples(text: string): PaletteSamples {
  const value: unknown = JSON.parse(text);
  if (
    isRecord(value) &&
    Number.isInteger(value.width) &&
    Number.isInteger(value.height) &&
    isRecord(value.regions) &&
    Object.values(value.regions).every((points) => Array.isArray(points) && points.every(isPoint))
  ) {
    const regions: Record<string, Point[]> = {};
    for (const [name, points] of Object.entries(value.regions))
      if (Array.isArray(points)) regions[name] = points.filter(isPoint);
    return { width: Number(value.width), height: Number(value.height), regions };
  }
  throw new Error('palette samples need integer "width", "height" and "regions" of [x, y] texels');
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

export function regionMedians(image: DecodedImage, samples: PaletteSamples): Record<string, Rgb> {
  const medians: Record<string, Rgb> = {};
  for (const [name, points] of Object.entries(samples.regions)) {
    const channel = (c: number) =>
      Math.round(median(points.map(([x, y]) => image.data[(y * image.width + x) * 4 + c] ?? 0)));
    medians[name] = [channel(0), channel(1), channel(2)];
  }
  return medians;
}

function toRgb(code: string): Rgb {
  const channel = (i: number) => Number.parseInt(code.slice(i, i + 2), 16);
  return [channel(1), channel(3), channel(5)];
}

function toHex(rgb: Rgb): string {
  return `#${rgb
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

export function paletteProblems(
  palette: Palette,
  samples: PaletteSamples,
  image: DecodedImage,
): string[] {
  if (image.width !== samples.width || image.height !== samples.height) {
    return [
      `base colour texture is ${image.width}x${image.height} but the samples were taken on ${samples.width}x${samples.height}; run pnpm meshy:build`,
    ];
  }
  const medians = regionMedians(image, samples);
  const problems: string[] = [];
  for (const [name, code] of Object.entries(palette.regions)) {
    const found = medians[name];
    if (!found || (samples.regions[name] ?? []).length === 0) {
      problems.push(`${name} has no texture samples; run pnpm meshy:build`);
      continue;
    }
    const target = toRgb(code);
    const drift = Math.max(...found.map((c, i) => Math.abs(c - (target[i] ?? 0))));
    if (drift > palette.tolerance)
      problems.push(
        `${name} base colour ${toHex(found)} drifts ${drift} from ${code} (tolerance ${palette.tolerance})`,
      );
  }
  return problems;
}
