import type { Accessor, Document, Node, Primitive } from '@gltf-transform/core';
import { cloneDocument } from '@gltf-transform/functions';

import type { DecodedImage, Palette } from './paletteCheck.ts';

type Rgb = [number, number, number];
type Vec3 = [number, number, number];
type Vec2 = [number, number];
type Side = 'front' | 'back' | 'left' | 'right';
type Triangle = { material: string; corners: Vec3[]; uvs: Vec2[] };
export type AreaShares = Record<string, Record<string, number>>;
type Accepted = { view: string; region: string; share: number; reason: string };
export type AreaBaseline = { shipped: AreaShares; accepted: Accepted[] };

const SAME_DARK: Record<string, string> = { hair: 'dark', pants: 'dark', gloves: 'dark' };
const SIDES: Side[] = ['front', 'back', 'left', 'right'];
const SHARE_TOLERANCE = 0.05;
const LEAST_ALLOWED = 0.002;
const LIGHTNESS_WEIGHT = 0.25;
const SHARE_DIGITS = 4;
const RIDING_CLIP = 'stance';
export const VIEW_HEIGHT = 1024;

function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function lab([r, g, b]: Rgb): Vec3 {
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const x = (0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.95047;
  const y = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
  const z = (0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 / 116) * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function toRgb(code: string): Rgb {
  const channel = (i: number) => Number.parseInt(code.slice(i, i + 2), 16);
  return [channel(1), channel(3), channel(5)];
}

export function nearestRegion(colour: Rgb, palette: Palette): string {
  const [l, a, b] = lab(colour);
  let best = '';
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const [name, code] of Object.entries(palette.regions)) {
    const [rl, ra, rb] = lab(toRgb(code));
    const distance = ((l - rl) * LIGHTNESS_WEIGHT) ** 2 + (a - ra) ** 2 + (b - rb) ** 2;
    if (distance < bestDistance) {
      best = name;
      bestDistance = distance;
    }
  }
  return best;
}

function multiply(a: ArrayLike<number>, b: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let column = 0; column < 4; column++)
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += (a[k * 4 + row] ?? 0) * (b[column * 4 + k] ?? 0);
      out.push(sum);
    }
  return out;
}

function jointMatrices(node: Node): ArrayLike<number>[] {
  const skin = node.getSkin();
  const binds = skin?.getInverseBindMatrices();
  if (!skin || !binds) return [node.getWorldMatrix()];
  return skin
    .listJoints()
    .map((joint, j) => multiply(joint.getWorldMatrix(), binds.getElement(j, [])));
}

function blend(matrices: ArrayLike<number>[], joints: number[], weights: number[]): number[] {
  const out = new Array<number>(16).fill(0);
  joints.forEach((joint, k) => {
    const weight = weights[k] ?? 0;
    const matrix = matrices[joint];
    if (!weight || !matrix) return;
    for (let i = 0; i < 16; i++) out[i] = (out[i] ?? 0) + weight * (matrix[i] ?? 0);
  });
  return out;
}

type Placer = (index: number) => Vec3;

function placer(primitive: Primitive, matrices: ArrayLike<number>[], positions: Accessor): Placer {
  const joints = primitive.getAttribute('JOINTS_0');
  const weights = primitive.getAttribute('WEIGHTS_0');
  const first = matrices[0] ?? [];
  if (!joints || !weights || matrices.length < 2)
    return (index) => place(first, element(positions, index));
  return (index) =>
    place(
      blend(matrices, element(joints, index), element(weights, index)),
      element(positions, index),
    );
}

export function poseAtFirstKey(document: Document, clip: string): void {
  const animation = document
    .getRoot()
    .listAnimations()
    .find((candidate) => candidate.getName() === clip);
  if (!animation) throw new Error(`the rider has no ${clip} clip`);
  for (const channel of animation.listChannels()) {
    const node = channel.getTargetNode();
    const output = channel.getSampler()?.getOutput();
    if (!node || !output) continue;
    const value = output.getElement(0, []);
    const path = channel.getTargetPath();
    if (path === 'translation') node.setTranslation([value[0] ?? 0, value[1] ?? 0, value[2] ?? 0]);
    if (path === 'scale') node.setScale([value[0] ?? 1, value[1] ?? 1, value[2] ?? 1]);
    if (path === 'rotation')
      node.setRotation([value[0] ?? 0, value[1] ?? 0, value[2] ?? 0, value[3] ?? 1]);
  }
}

function place(matrix: ArrayLike<number>, [x, y, z]: number[]): Vec3 {
  const at = (row: number) =>
    (matrix[row] ?? 0) * (x ?? 0) +
    (matrix[4 + row] ?? 0) * (y ?? 0) +
    (matrix[8 + row] ?? 0) * (z ?? 0) +
    (matrix[12 + row] ?? 0);
  return [at(0), at(1), at(2)];
}

function element(accessor: Accessor, index: number): number[] {
  return accessor.getElement(index, []);
}

function texel(image: DecodedImage, [u, v]: Vec2): Rgb {
  const x = Math.min(image.width - 1, Math.max(0, Math.floor(u * image.width)));
  const y = Math.min(image.height - 1, Math.max(0, Math.floor(v * image.height)));
  const at = (y * image.width + x) * 4;
  return [image.data[at] ?? 0, image.data[at + 1] ?? 0, image.data[at + 2] ?? 0];
}

function primitiveTriangles(primitive: Primitive, matrices: ArrayLike<number>[]): Triangle[] {
  const positions = primitive.getAttribute('POSITION');
  const uvs = primitive.getAttribute('TEXCOORD_0');
  if (!positions || !uvs) return [];
  const at = placer(primitive, matrices, positions);
  const material = primitive.getMaterial()?.getName() ?? '';
  const count = positions.getCount();
  const indices = primitive.getIndices()?.getArray() ?? Array.from({ length: count }, (_, i) => i);
  const triangles: Triangle[] = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const corner = [indices[i] ?? 0, indices[i + 1] ?? 0, indices[i + 2] ?? 0];
    triangles.push({
      material,
      corners: corner.map(at),
      uvs: corner.map((index): Vec2 => {
        const [u, v] = element(uvs, index);
        return [u ?? 0, v ?? 0];
      }),
    });
  }
  return triangles;
}

export function riderTriangles(document: Document): Triangle[] {
  return document
    .getRoot()
    .listNodes()
    .flatMap((node) => {
      const matrices = jointMatrices(node);
      return (node.getMesh()?.listPrimitives() ?? []).flatMap((primitive) =>
        primitiveTriangles(primitive, matrices),
      );
    });
}

type View = { x: (corner: Vec3) => number; depth: (corner: Vec3) => number };

const VIEWS: Record<Side, View> = {
  front: { x: ([x]) => x, depth: ([, , z]) => z },
  back: { x: ([x]) => -x, depth: ([, , z]) => -z },
  left: { x: ([, , z]) => -z, depth: ([x]) => x },
  right: { x: ([, , z]) => z, depth: ([x]) => -x },
};

type Frame = { left: number; top: number; scale: number; width: number; height: number };

function span(values: number[]): [number, number] {
  return values.reduce<[number, number]>(
    ([low, high], value) => [Math.min(low, value), Math.max(high, value)],
    [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
  );
}

function frame(triangles: Triangle[], view: View, height: number): Frame {
  const corners = triangles.flatMap((triangle) => triangle.corners);
  const [left, right] = span(corners.map(view.x));
  const [bottom, top] = span(corners.map(([, y]) => y));
  const scale = height / Math.max(top - bottom, Number.EPSILON);
  return { left, top, scale, width: Math.ceil((right - left) * scale) + 1, height };
}

function edge(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
  return (bx - ax) * (py - ay) - (by - ay) * (px - ax);
}

type Nearest = { triangle: Int32Array; weights: Float32Array };

function rasterize(triangles: Triangle[], view: View, at: Frame): Nearest {
  const pixels = at.width * at.height;
  const depth = new Float32Array(pixels).fill(Number.NEGATIVE_INFINITY);
  const triangle = new Int32Array(pixels).fill(-1);
  const weights = new Float32Array(pixels * 2);
  triangles.forEach(({ corners }, index) => {
    const xs = corners.map((corner) => (view.x(corner) - at.left) * at.scale);
    const ys = corners.map(([, y]) => (at.top - y) * at.scale);
    const ds = corners.map(view.depth);
    const [x0, x1, x2] = xs as [number, number, number];
    const [y0, y1, y2] = ys as [number, number, number];
    const area = edge(x0, y0, x1, y1, x2, y2);
    if (Math.abs(area) < Number.EPSILON) return;
    const fromX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const toX = Math.min(at.width - 1, Math.ceil(Math.max(x0, x1, x2)));
    const fromY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const toY = Math.min(at.height - 1, Math.ceil(Math.max(y0, y1, y2)));
    for (let py = fromY; py <= toY; py++) {
      for (let px = fromX; px <= toX; px++) {
        const w1 = edge(x2, y2, x0, y0, px + 0.5, py + 0.5) / area;
        const w2 = edge(x0, y0, x1, y1, px + 0.5, py + 0.5) / area;
        const w0 = 1 - w1 - w2;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const d = w0 * (ds[0] ?? 0) + w1 * (ds[1] ?? 0) + w2 * (ds[2] ?? 0);
        const at2 = py * at.width + px;
        if (d <= (depth[at2] ?? 0)) continue;
        depth[at2] = d;
        triangle[at2] = index;
        weights[at2 * 2] = w1;
        weights[at2 * 2 + 1] = w2;
      }
    }
  });
  return { triangle, weights };
}

export function visibleColours(
  triangles: Triangle[],
  images: Record<string, DecodedImage>,
  side: Side,
  height: number,
): Rgb[] {
  if (triangles.length === 0) return [];
  const view = VIEWS[side];
  const nearest = rasterize(triangles, view, frame(triangles, view, height));
  const colours: Rgb[] = [];
  nearest.triangle.forEach((index, pixel) => {
    const seen = triangles[index];
    const image = seen && images[seen.material];
    if (!seen || !image) return;
    const w1 = nearest.weights[pixel * 2] ?? 0;
    const w2 = nearest.weights[pixel * 2 + 1] ?? 0;
    const [a, b, c] = seen.uvs as [Vec2, Vec2, Vec2];
    const w0 = 1 - w1 - w2;
    colours.push(
      texel(image, [w0 * a[0] + w1 * b[0] + w2 * c[0], w0 * a[1] + w1 * b[1] + w2 * c[1]]),
    );
  });
  return colours;
}

function rounded(share: number): number {
  return Number(share.toFixed(SHARE_DIGITS));
}

function colourShares(colours: Rgb[], palette: Palette): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const colour of colours) {
    const region = nearestRegion(colour, palette);
    const name = SAME_DARK[region] ?? region;
    counts[name] = (counts[name] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(counts).map(([name, count]) => [name, rounded(count / colours.length)]),
  );
}

export function areaShares(colours: Partial<Record<Side, Rgb[]>>, palette: Palette): AreaShares {
  return Object.fromEntries(
    Object.entries(colours).map(([side, seen]) => [side, colourShares(seen, palette)]),
  );
}

function viewShares(
  document: Document,
  images: Record<string, DecodedImage>,
  palette: Palette,
  pose: string,
  height: number,
): AreaShares {
  const triangles = riderTriangles(document);
  return Object.fromEntries(
    SIDES.map((side) => [
      `${pose} ${side}`,
      colourShares(visibleColours(triangles, images, side, height), palette),
    ]),
  );
}

export function riderAreaShares(
  document: Document,
  images: Record<string, DecodedImage>,
  palette: Palette,
  height: number,
): AreaShares {
  const riding = cloneDocument(document);
  poseAtFirstKey(riding, RIDING_CLIP);
  return {
    ...viewShares(document, images, palette, 'rest', height),
    ...viewShares(riding, images, palette, RIDING_CLIP, height),
  };
}

function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}

function reference(baseline: AreaBaseline, view: string, region: string, share: number) {
  const accepted = baseline.accepted.find(
    (entry) => entry.view === view && entry.region === region,
  );
  return accepted
    ? {
        share: accepted.share,
        label: 'the accepted',
        reason: `; accepted because ${accepted.reason}`,
      }
    : { share, label: 'the shipped rider', reason: '' };
}

export function areaProblems(current: AreaShares, baseline: AreaBaseline): string[] {
  const problems: string[] = [];
  for (const [view, shares] of Object.entries(baseline.shipped)) {
    for (const [region, shipped] of Object.entries(shares)) {
      const { share, label, reason } = reference(baseline, view, region, shipped);
      const now = current[view]?.[region] ?? 0;
      const allowed = Math.max(share * SHARE_TOLERANCE, LEAST_ALLOWED);
      if (Math.abs(now - share) <= allowed + 1e-9) continue;
      problems.push(
        `${view}: ${region} covers ${percent(now)} of the rider, ${label} ${percent(share)} (allowed ±${(allowed * 100).toFixed(1)} points${reason})`,
      );
    }
  }
  return problems;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isShares(value: unknown): value is Record<string, number> {
  return isRecord(value) && Object.values(value).every((share) => typeof share === 'number');
}

function isAccepted(value: unknown): value is Accepted {
  return (
    isRecord(value) &&
    typeof value.view === 'string' &&
    typeof value.region === 'string' &&
    typeof value.share === 'number' &&
    typeof value.reason === 'string' &&
    value.reason.length > 0
  );
}

export function parseAreaBaseline(text: string): AreaBaseline {
  const value: unknown = JSON.parse(text);
  if (isRecord(value) && isRecord(value.shipped) && Array.isArray(value.accepted)) {
    const shipped: AreaShares = {};
    for (const [view, entry] of Object.entries(value.shipped))
      if (isShares(entry)) shipped[view] = entry;
    const accepted = value.accepted
      .filter(isAccepted)
      .filter(({ view, region }) => shipped[view]?.[region] !== undefined);
    if (
      Object.keys(shipped).length === Object.keys(value.shipped).length &&
      accepted.length === value.accepted.length
    )
      return { shipped, accepted };
  }
  throw new Error(
    'palette areas need shipped views of colour shares and accepted differences with reasons',
  );
}
