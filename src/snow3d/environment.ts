import {
  BackSide,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
} from 'three';

export const SKY_TOP = 0x5eaef0;
export const HORIZON = 0xdcecfa;
export const SNOW_BELOW = 0xf4f8fc;
const DOME_RADIUS = 10;

export function skyTint(up: number): Color {
  if (up >= 0) return new Color(HORIZON).lerp(new Color(SKY_TOP), up);
  return new Color(HORIZON).lerp(new Color(SNOW_BELOW), -up);
}

export function skyDome(): Mesh {
  const geometry = new SphereGeometry(DOME_RADIUS, 24, 12);
  const position = geometry.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const tint = skyTint(position.getY(i) / DOME_RADIUS);
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: BackSide }));
}
