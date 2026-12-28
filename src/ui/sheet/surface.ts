export type SurfaceName = 'glass' | 'paper';

export interface Surface {
  fill: number;
  alpha: number;
  ink: string;
  mute: string;
  line: number;
  lineAlpha: number;
}

export const SURFACES: Record<SurfaceName, Surface> = {
  glass: {
    fill: 0x101c38,
    alpha: 0.75,
    ink: '#ffffff',
    mute: '#d3ddf0',
    line: 0xffffff,
    lineAlpha: 0.2,
  },
  paper: {
    fill: 0xffffff,
    alpha: 1,
    ink: '#1f2d4d',
    mute: '#56617a',
    line: 0xdfe4ee,
    lineAlpha: 1,
  },
};

export const PRIMARY = { fill: 0xf5c242, ink: '#3d2c00' } as const;

export const RADIUS = 12;
