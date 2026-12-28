import type Phaser from 'phaser';
import { WIDTH } from '../gameConfig';
import { cssColor } from './lifeTextures';
import { swallowGameInput } from './nameInput';
import type { Rect } from './sheet/shapes';
import { RADIUS, SURFACES } from './sheet/surface';
import { px, TYPE } from './typeScale';

const FONT_SIZE = TYPE.label;
const INPUT_FONT = '"Zen Maru Gothic", sans-serif';
const PLACEHOLDER = '8もじのコード';
const INSET = 16;

export interface CanvasBox {
  left: number;
  top: number;
  width: number;
}

export interface CodeInputPlacement {
  fontSize: typeof FONT_SIZE;
  width: string;
  height: string;
  transform: string;
}

const em = (canvasUnits: number) => `${canvasUnits / FONT_SIZE}em`;

export function codeInputPlacement(canvas: CanvasBox, rect: Rect): CodeInputPlacement {
  const scale = canvas.width / WIDTH;
  const x = canvas.left + rect.x * scale;
  const y = canvas.top + rect.y * scale;
  return {
    fontSize: FONT_SIZE,
    width: em(rect.width),
    height: em(rect.height),
    transform: `matrix(${scale}, 0, 0, ${scale}, ${x}, ${y})`,
  };
}

export interface CodeInput {
  setValue(value: string): void;
}

export interface CodeInputHandlers {
  input(value: string): void;
  submit(): void;
}

function styleInput(input: HTMLInputElement, placement: CodeInputPlacement): void {
  input.style.cssText =
    `position:fixed;left:0;top:0;transform-origin:0 0;transform:${placement.transform};` +
    `width:${placement.width};height:${placement.height};box-sizing:border-box;` +
    `padding:0 ${em(INSET)};font-family:${INPUT_FONT};font-size:${px(placement.fontSize)};` +
    `letter-spacing:0.1em;color:${SURFACES.paper.ink};` +
    `background:${cssColor(SURFACES.paper.fill)};border:none;border-radius:${em(RADIUS)};z-index:10`;
}

export function mountCodeInput(
  scene: Phaser.Scene,
  rect: Rect,
  handlers: CodeInputHandlers,
): CodeInput {
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = PLACEHOLDER;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('autocapitalize', 'characters');
  input.setAttribute('aria-label', PLACEHOLDER);
  swallowGameInput(input);
  input.addEventListener('input', () => handlers.input(input.value));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') handlers.submit();
  });
  const place = () =>
    styleInput(input, codeInputPlacement(scene.game.canvas.getBoundingClientRect(), rect));
  place();
  document.body.append(input);
  scene.scale.on('resize', place);
  scene.events.once('shutdown', () => {
    scene.scale.off('resize', place);
    input.remove();
  });
  return {
    setValue: (value) => {
      if (input.value !== value) input.value = value;
    },
  };
}
