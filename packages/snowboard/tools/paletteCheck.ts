export type Palette = { tolerance: number; regions: Record<string, string> };
export type Point = [number, number];
export type RegionSamples = { material: string; width: number; height: number; points: Point[] };
export type PaletteSamples = { regions: Record<string, RegionSamples> };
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

function parseRegion(value: unknown): RegionSamples | null {
  if (
    isRecord(value) &&
    typeof value.material === 'string' &&
    Number.isInteger(value.width) &&
    Number.isInteger(value.height) &&
    Array.isArray(value.points) &&
    value.points.every(isPoint)
  ) {
    return {
      material: value.material,
      width: Number(value.width),
      height: Number(value.height),
      points: value.points.filter(isPoint),
    };
  }
  return null;
}

export function parseSamples(text: string): PaletteSamples {
  const value: unknown = JSON.parse(text);
  if (isRecord(value) && isRecord(value.regions)) {
    const regions: Record<string, RegionSamples> = {};
    for (const [name, entry] of Object.entries(value.regions)) {
      const region = parseRegion(entry);
      if (!region) break;
      regions[name] = region;
    }
    if (Object.keys(regions).length === Object.keys(value.regions).length) return { regions };
  }
  throw new Error(
    'palette samples need "regions" of {material, width, height, points: [x, y] texels}',
  );
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function medianColour(image: DecodedImage, points: Point[]): Rgb {
  const channel = (c: number) =>
    Math.round(median(points.map(([x, y]) => image.data[(y * image.width + x) * 4 + c] ?? 0)));
  return [channel(0), channel(1), channel(2)];
}

export function regionMedians(
  images: Record<string, DecodedImage>,
  samples: PaletteSamples,
): Record<string, Rgb> {
  const medians: Record<string, Rgb> = {};
  for (const [name, { material, points }] of Object.entries(samples.regions)) {
    const image = images[material];
    if (image) medians[name] = medianColour(image, points);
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

function sizeProblem(name: string, region: RegionSamples, image: DecodedImage) {
  if (image.width === region.width && image.height === region.height) return null;
  return `${name} samples were taken on a ${region.width}x${region.height} ${region.material} texture but it is ${image.width}x${image.height}; run pnpm meshy:garments`;
}

export function paletteProblems(
  palette: Palette,
  samples: PaletteSamples,
  images: Record<string, DecodedImage>,
): string[] {
  const problems: string[] = [];
  for (const [name, code] of Object.entries(palette.regions)) {
    const region = samples.regions[name];
    if (!region || region.points.length === 0) {
      problems.push(`${name} has no texture samples; run pnpm meshy:garments`);
      continue;
    }
    const image = images[region.material];
    if (!image) {
      problems.push(`${name} samples need a ${region.material} base colour texture`);
      continue;
    }
    const size = sizeProblem(name, region, image);
    if (size) {
      problems.push(size);
      continue;
    }
    const found = medianColour(image, region.points);
    const target = toRgb(code);
    const drift = Math.max(...found.map((c, i) => Math.abs(c - (target[i] ?? 0))));
    if (drift > palette.tolerance)
      problems.push(
        `${name} base colour ${toHex(found)} drifts ${drift} from ${code} (tolerance ${palette.tolerance})`,
      );
  }
  return problems;
}
