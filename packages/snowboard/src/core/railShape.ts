import shape from '../../blender/props/scripts/rails.json' with { type: 'json' };

export type RailKind = 'box' | 'rail';

export type RailShape = { length: number; width: number; top: number; snap: number };

export const RAILS: Record<RailKind, RailShape> = shape;
