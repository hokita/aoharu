import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  PlaneGeometry,
  RepeatWrapping,
  Shape,
  SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { KICKER, PISTE_HALF_WIDTH, SEGMENT_LENGTH } from '../core/course.ts';

export const COLORS = {
  piste: '#f6f9fc',
  ridge: '#dde7f1',
  offPiste: '#eef3f8',
  needles: '#2f4f3a',
  snowCap: '#f4f7fb',
  trunk: '#5a4334',
  marker: '#f07a1e',
  kicker: '#e4edf6',
};

const CORDUROY_PITCH = 0.25;
const KICKER_STEPS = 16;
const NET_MESH = 0.2;
const NET_HEIGHT = 1.1;
const POLE = { width: 0.22, height: 1.5 };
const TRUNK = { radius: 0.22, height: 1.4 };
const PINE_TIERS = [
  { radius: 2.2, height: 3, base: 1.2 },
  { radius: 1.7, height: 2.6, base: 2.8 },
  { radius: 1.1, height: 2.2, base: 4.3 },
];
const CAP_SCALE = { radius: 0.82, height: 0.45, lift: 0.15 };

function stack(radiusScale: number, heightScale: number, lift: number): BufferGeometry {
  const merged = mergeGeometries(
    PINE_TIERS.map(({ radius, height, base }) =>
      new ConeGeometry(radius * radiusScale, height * heightScale, 9)
        .translate(0, base + lift + (height * heightScale) / 2, 0)
        .toNonIndexed(),
    ),
  );
  if (!merged) throw new Error('pine tiers share their attributes');
  return merged;
}

export function pineNeedles(): BufferGeometry {
  return stack(1, 1, 0);
}

export function pineSnow(): BufferGeometry {
  return stack(CAP_SCALE.radius, CAP_SCALE.height, CAP_SCALE.lift + 0.9);
}

export function kickerGeometry(): BufferGeometry {
  const profile = new Shape();
  profile.moveTo(0, 0);
  for (let i = 1; i <= KICKER_STEPS; i++) {
    const t = i / KICKER_STEPS;
    profile.lineTo(t * KICKER.length, KICKER.height * t * t);
  }
  profile.lineTo(KICKER.length, 0);
  profile.closePath();
  return new ExtrudeGeometry(profile, { depth: KICKER.width, bevelEnabled: false })
    .rotateY(-Math.PI / 2)
    .translate(KICKER.width / 2, 0, 0);
}

function canvasTexture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  draw(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export function corduroyTexture(): CanvasTexture {
  const texture = canvasTexture(32, 4, (g) => {
    const ridges = g.createLinearGradient(0, 0, 32, 0);
    ridges.addColorStop(0, COLORS.ridge);
    ridges.addColorStop(0.35, COLORS.piste);
    ridges.addColorStop(0.65, COLORS.piste);
    ridges.addColorStop(1, COLORS.ridge);
    g.fillStyle = ridges;
    g.fillRect(0, 0, 32, 4);
  });
  texture.repeat.set((PISTE_HALF_WIDTH * 2) / CORDUROY_PITCH, 1);
  return texture;
}

export function netTexture(): CanvasTexture {
  const cells = 8;
  const texture = canvasTexture(64, 64, (g) => {
    g.strokeStyle = COLORS.marker;
    g.lineWidth = 2;
    for (let i = 0; i <= cells; i++) {
      const at = (i / cells) * 64;
      g.beginPath();
      g.moveTo(at, 0);
      g.lineTo(at, 64);
      g.moveTo(0, at);
      g.lineTo(64, at);
      g.stroke();
    }
  });
  const cellsAlong = SEGMENT_LENGTH / NET_MESH / cells;
  const cellsUp = NET_HEIGHT / NET_MESH / cells;
  texture.repeat.set(cellsAlong, cellsUp);
  return texture;
}

export function trunkGeometry(): BufferGeometry {
  return new CylinderGeometry(TRUNK.radius, TRUNK.radius, TRUNK.height, 6).translate(
    0,
    TRUNK.height / 2,
    0,
  );
}

export function poleGeometry(): BufferGeometry {
  return new BoxGeometry(POLE.width, POLE.height, POLE.width).translate(0, POLE.height / 2, 0);
}

export function netGeometry(): BufferGeometry {
  return new PlaneGeometry(SEGMENT_LENGTH, NET_HEIGHT)
    .rotateY(Math.PI / 2)
    .translate(0, NET_HEIGHT / 2, 0);
}
