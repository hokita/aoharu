import { CanvasTexture, SRGBColorSpace } from 'three';

const SIZE = 256;
const SKIN = '#f6d2b8';
const BLUSH = 'rgba(242,102,122,0.28)';
const BROW = '#3b2622';
const IRIS = '#5a3a30';
const PUPIL = '#24160f';
const NOSE = 'rgba(190,120,100,0.5)';
const LIPS = '#c4505f';
const EYES: readonly [number, number][] = [
  [88, -1],
  [168, 1],
];

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

function paintEye(g: CanvasRenderingContext2D, x: number, side: number) {
  g.fillStyle = '#ffffff';
  ellipse(g, x, 122, 15, 17);
  g.fillStyle = IRIS;
  ellipse(g, x, 124, 11.5, 15);
  g.fillStyle = PUPIL;
  ellipse(g, x, 126, 6.5, 9);
  g.fillStyle = '#ffffff';
  ellipse(g, x + 4, 117, 4.2, 4.2);
  ellipse(g, x - 4, 131, 2, 2);
  g.strokeStyle = PUPIL;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(x - 15 * side, 113);
  g.quadraticCurveTo(x, 100, x + 17 * side, 108);
  g.lineTo(x + 22 * side, 103);
  g.stroke();
}

function paintBrow(g: CanvasRenderingContext2D, x: number, side: number) {
  g.strokeStyle = BROW;
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x - 16 * side, 86);
  g.quadraticCurveTo(x, 74, x + 18 * side, 82);
  g.stroke();
}

function paintFace(g: CanvasRenderingContext2D): void {
  g.fillStyle = SKIN;
  g.fillRect(0, 0, SIZE, SIZE);
  g.fillStyle = BLUSH;
  ellipse(g, 72, 156, 20, 11);
  ellipse(g, 184, 156, 20, 11);
  g.lineCap = 'round';
  for (const [x, side] of EYES) {
    paintBrow(g, x + 2 * side, side);
    paintEye(g, x, side);
  }
  g.fillStyle = NOSE;
  ellipse(g, 128, 150, 4, 2.6);
  g.strokeStyle = LIPS;
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(114, 176);
  g.quadraticCurveTo(128, 187, 142, 176);
  g.stroke();
}

export function canvasTexture(
  width: number,
  height: number,
  paint: (g: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (g !== null) paint(g);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export const faceTexture = () => canvasTexture(SIZE, SIZE, paintFace);
