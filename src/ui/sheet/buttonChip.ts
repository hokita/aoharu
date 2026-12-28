import { type ChipTextures, ensureRoundedRect, type RoundedRectStyle } from '../lifeTextures';
import { type ButtonKind, buttonLook } from './layout';
import { RADIUS, SURFACES, type SurfaceName } from './surface';

const OUTLINE_WIDTH = 1;

export function buttonChip(kind: ButtonKind, surface: SurfaceName, live = true): RoundedRectStyle {
  const look = buttonLook(kind, surface, live);
  const { fill, line } = SURFACES[surface];
  if (look.outline) return { fill, stroke: line, strokeWidth: OUTLINE_WIDTH, shadow: false };
  return { fill: look.fill ?? fill, shadow: false };
}

export interface ChipLook {
  texture: string;
  ink: string;
}

export function chipLook(
  scene: ChipTextures,
  spec: { kind: ButtonKind; surface: SurfaceName; width: number; height: number },
  live: boolean,
): ChipLook {
  const { kind, surface, width, height } = spec;
  const key = `sheet-chip-${kind}-${surface}-${live ? 'live' : 'dead'}-${width}x${height}`;
  const texture = ensureRoundedRect(
    scene,
    key,
    width,
    height,
    RADIUS,
    buttonChip(kind, surface, live),
  );
  return { texture, ink: buttonLook(kind, surface, live).ink };
}
