import {
  BoxGeometry,
  type BufferGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BoneName } from '../../core/snow/riderBones';

export interface RiderPalette {
  jacket: number;
  trim: number;
  waist: number;
  pants: number;
  boots: number;
  mitts: number;
  skin: number;
  hair: number;
  beanie: number;
  pom: number;
  frame: number;
  lens: number;
  scarf: number;
  tie: number;
}

export const RIDER_PALETTE: RiderPalette = {
  jacket: 0x2f6fd0,
  trim: 0xffffff,
  waist: 0xf5c242,
  pants: 0x1f2d4d,
  boots: 0x16203a,
  mitts: 0xf2667a,
  skin: 0xf6d2b8,
  hair: 0x3b2622,
  beanie: 0xf2667a,
  pom: 0xffffff,
  frame: 0xffffff,
  lens: 0x5ec8d8,
  scarf: 0xf5c242,
  tie: 0xf5c242,
};

export interface RiderPart {
  bone: BoneName;
  color: keyof RiderPalette;
  shape: () => BufferGeometry;
  at: Matrix4;
}

export const HEAD_R = 0.135;
export const HEAD_Y = 0.13;
export const HEAD_SCALE: [number, number, number] = [1, 1.14, 0.88];

function placement(
  [x, y, z]: [number, number, number],
  [rx, ry, rz]: [number, number, number] = [0, 0, 0],
  [sx, sy, sz]: [number, number, number] = [1, 1, 1],
): Matrix4 {
  const rotation = new Quaternion().setFromEuler(new Euler(rx, ry, rz));
  return new Matrix4().compose(new Vector3(x, y, z), rotation, new Vector3(sx, sy, sz));
}

const lathe =
  (profile: [number, number][], segments = 10) =>
  () =>
    new LatheGeometry(
      profile.map(([r, y]) => new Vector2(r, y)),
      segments,
    );
const limb =
  (radius: number, length: number, segments = 6) =>
  () =>
    new CapsuleGeometry(radius, length, 2, segments);
const part = (
  bone: BoneName,
  color: keyof RiderPalette,
  shape: () => BufferGeometry,
  at: Matrix4 = placement([0, 0, 0]),
): RiderPart => ({ bone, color, shape, at });

const arm = (side: 'L' | 'R'): RiderPart[] => [
  part(`shoulder${side}`, 'jacket', limb(0.062, 0.18), placement([0, -0.12, 0])),
  part(`elbow${side}`, 'jacket', limb(0.054, 0.16), placement([0, -0.1, 0])),
  part(
    `elbow${side}`,
    'trim',
    () => new CylinderGeometry(0.058, 0.058, 0.035, 8),
    placement([0, -0.19, 0]),
  ),
  part(
    `hand${side}`,
    'mitts',
    () => new IcosahedronGeometry(0.058, 1),
    placement([0, -0.035, 0], [0, 0, 0], [0.9, 1.1, 0.8]),
  ),
];

const leg = (side: 'L' | 'R'): RiderPart[] => [
  part(`hip${side}`, 'pants', limb(0.078, 0.28), placement([0, -0.21, 0])),
  part(`knee${side}`, 'pants', limb(0.064, 0.28), placement([0, -0.2, 0])),
  part(`ankle${side}`, 'boots', () => new BoxGeometry(0.25, 0.1, 0.12), placement([0.03, 0, 0])),
];

const torso: RiderPart[] = [
  part(
    'pelvis',
    'pants',
    lathe([
      [0.001, -0.1],
      [0.12, -0.09],
      [0.155, -0.02],
      [0.15, 0.06],
      [0.001, 0.07],
    ]),
    placement([0, 0, 0], undefined, [0.85, 1, 1.12]),
  ),
  part(
    'spine',
    'jacket',
    lathe([
      [0.001, -0.05],
      [0.152, -0.05],
      [0.128, 0.08],
      [0.15, 0.22],
      [0.001, 0.23],
    ]),
    placement([0, 0, 0], undefined, [0.82, 1, 1.12]),
  ),
  part(
    'spine',
    'waist',
    lathe([
      [0.153, -0.06],
      [0.155, -0.02],
      [0.001, -0.02],
    ]),
    placement([0, 0, 0], undefined, [0.83, 1, 1.13]),
  ),
  part(
    'chest',
    'jacket',
    lathe([
      [0.001, -0.01],
      [0.15, -0.01],
      [0.162, 0.1],
      [0.155, 0.19],
      [0.1, 0.25],
      [0.001, 0.26],
    ]),
    placement([0, 0, 0], undefined, [0.8, 1, 1.18]),
  ),
  part(
    'chest',
    'trim',
    () => new BoxGeometry(0.015, 0.3, 0.03),
    placement([0.128, 0.05, 0], [0, 0, -0.05]),
  ),
  part(
    'chest',
    'trim',
    lathe([
      [0.075, 0.21],
      [0.088, 0.24],
      [0.07, 0.285],
      [0.001, 0.285],
    ]),
    placement([0, 0, 0], undefined, [0.95, 1, 1]),
  ),
  part('neck', 'skin', () => new CylinderGeometry(0.05, 0.055, 0.08, 8)),
  part('scarf0', 'scarf', () => new BoxGeometry(0.022, 0.14, 0.1), placement([0, -0.06, 0])),
  part('scarf1', 'scarf', () => new BoxGeometry(0.022, 0.13, 0.095), placement([0, -0.06, 0])),
];

const head: RiderPart[] = [
  part(
    'head',
    'skin',
    () => new SphereGeometry(HEAD_R, 14, 10),
    placement([0, HEAD_Y, 0], undefined, HEAD_SCALE),
  ),
  part(
    'head',
    'hair',
    () =>
      new SphereGeometry(HEAD_R + 0.008, 12, 8, Math.PI * 1.42, Math.PI * 1.16, 0, Math.PI * 0.64),
    placement([-0.004, HEAD_Y + 0.004, 0], undefined, [1, 1.1, 0.98]),
  ),
  part(
    'head',
    'hair',
    () =>
      new SphereGeometry(HEAD_R + 0.006, 12, 6, Math.PI * 0.55, Math.PI * 0.9, 0, Math.PI * 0.34),
    placement([0, HEAD_Y + 0.004, 0], undefined, [1, 1.1, 0.98]),
  ),
  part(
    'head',
    'hair',
    limb(0.018, 0.13),
    placement([0.07, HEAD_Y - 0.035, -0.106], [0.12, 0, 0.18]),
  ),
  part(
    'head',
    'hair',
    limb(0.018, 0.13),
    placement([0.07, HEAD_Y - 0.035, 0.106], [-0.12, 0, 0.18]),
  ),
  part(
    'head',
    'beanie',
    () => new SphereGeometry(HEAD_R + 0.014, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
    placement([-0.012, HEAD_Y + 0.045, 0], [0, 0, 0.18], [1, 0.95, 1]),
  ),
  part(
    'head',
    'beanie',
    () => new CylinderGeometry(HEAD_R + 0.016, HEAD_R + 0.016, 0.045, 12),
    placement([-0.006, HEAD_Y + 0.05, 0], [0, 0, 0.18]),
  ),
  part('head', 'pom', () => new IcosahedronGeometry(0.05, 1), placement([-0.07, HEAD_Y + 0.2, 0])),
  part(
    'goggles',
    'beanie',
    () => new TorusGeometry(HEAD_R + 0.012, 0.013, 4, 18),
    placement([0, 0.01, 0], [Math.PI / 2, 0, 0], [1, 0.95, 1]),
  ),
  part(
    'goggles',
    'frame',
    () => new BoxGeometry(0.04, 0.066, 0.185),
    placement([HEAD_R - 0.004, 0.012, 0]),
  ),
  part(
    'goggles',
    'lens',
    () => new BoxGeometry(0.036, 0.052, 0.17),
    placement([HEAD_R + 0.016, 0.012, 0]),
  ),
  part('pony0', 'tie', () => new SphereGeometry(0.035, 8, 6)),
  part('pony0', 'hair', limb(0.05, 0.06, 7), placement([0, -0.06, 0])),
  part('pony1', 'hair', limb(0.048, 0.06, 7), placement([0, -0.06, 0])),
  part('pony2', 'hair', limb(0.042, 0.05, 7), placement([0, -0.055, 0])),
  part(
    'pony3',
    'hair',
    () => new ConeGeometry(0.038, 0.13, 7),
    placement([0, -0.05, 0], [Math.PI, 0, 0]),
  ),
];

export const RIDER_PARTS: readonly RiderPart[] = [
  ...torso,
  ...head,
  ...arm('L'),
  ...arm('R'),
  ...leg('L'),
  ...leg('R'),
];
