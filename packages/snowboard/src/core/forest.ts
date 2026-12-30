import rock from '../../blender/props/scripts/rock.json' with { type: 'json' };

export const ROCK = { radius: rock.radius, sunk: rock.sunk };

export const PINE_KINDS = ['spruce', 'tall', 'broad', 'laden', 'larch'] as const;
export type PineKind = (typeof PINE_KINDS)[number];
export type Size = [number, number, number];

const SHARES: readonly [PineKind, number][] = [
  ['tall', 0.2],
  ['broad', 0.2],
  ['laden', 0.2],
  ['larch', 0.13],
  ['spruce', 0.27],
];

const SIZES: Record<PineKind, Size> = {
  spruce: [1, 1, 1],
  tall: [0.8, 1.15, 0.8],
  broad: [1.22, 0.9, 1.22],
  laden: [1.05, 0.97, 1.05],
  larch: [1, 1, 1],
};

export function pineKind(draw: number): PineKind {
  let edge = 0;
  for (const [kind, share] of SHARES) {
    edge += share;
    if (draw < edge) return kind;
  }
  return 'spruce';
}

export function pineSize(kind: PineKind): Size {
  return SIZES[kind];
}

export type ForestPine = { x: number; z: number; scale: number; yaw: number; kind: PineKind };
type SizedSpot = { x: number; z: number; scale: number; yaw: number; size: Size };

export function crownSpot(pine: ForestPine): { x: number; z: number; scale: number } {
  return { x: pine.x, z: pine.z, scale: pine.scale * pineSize(pine.kind)[0] };
}

function sized(pine: ForestPine): SizedSpot {
  return { x: pine.x, z: pine.z, scale: pine.scale, yaw: pine.yaw, size: pineSize(pine.kind) };
}

export function splitForest(pines: ForestPine[]) {
  const spruces = pines.filter((pine) => pine.kind !== 'larch');
  const larches = pines.filter((pine) => pine.kind === 'larch');
  return {
    spruces: spruces.map(sized),
    sprucePines: spruces,
    larches: larches.map(sized),
    larchPines: larches,
    snowLoads: spruces.map((pine) => (pine.kind === 'laden' ? 1 : 0)),
  };
}
