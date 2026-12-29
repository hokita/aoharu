import { canvasTexture } from './faceTexture';

const WIDTH = 64;
const HEIGHT = 256;
const BASE = '#1f2d4d';
const ENDS = '#f5c242';
const PLANE = '#ffffff';
const PLANE_FOLD = '#5ec8d8';

function paintBoard(g: CanvasRenderingContext2D): void {
  g.fillStyle = BASE;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  g.fillStyle = ENDS;
  g.fillRect(0, 0, WIDTH, 14);
  g.fillRect(0, HEIGHT - 14, WIDTH, 14);
  g.strokeStyle = PLANE;
  g.lineWidth = 3;
  g.setLineDash([8, 7]);
  g.beginPath();
  g.moveTo(32, 226);
  g.bezierCurveTo(8, 180, 56, 130, 32, 80);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = PLANE;
  g.beginPath();
  g.moveTo(32, 26);
  g.lineTo(50, 74);
  g.lineTo(32, 63);
  g.lineTo(14, 74);
  g.closePath();
  g.fill();
  g.fillStyle = PLANE_FOLD;
  g.beginPath();
  g.moveTo(32, 36);
  g.lineTo(32, 63);
  g.lineTo(45, 71);
  g.closePath();
  g.fill();
}

export const boardTexture = () => canvasTexture(WIDTH, HEIGHT, paintBoard);
