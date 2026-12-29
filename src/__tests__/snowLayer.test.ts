import { describe, expect, it } from 'vitest';

import { CANVAS_OPTIONS, SKY_COLOR } from '../gameConfig';
import { type LayerCanvas, mirrorSize, mountLayer } from '../snow3d/layer';

interface FakeCanvas extends LayerCanvas {
  fire(): void;
  removed: boolean;
}

function fakeCanvas(): FakeCanvas {
  const listeners = new Set<() => void>();
  return {
    style: {
      width: '',
      height: '',
      position: '',
      left: '',
      top: '',
      transform: '',
      zIndex: '',
      pointerEvents: '',
      boxShadow: '',
    },
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
    remove() {
      this.removed = true;
    },
    removed: false,
    fire: () => {
      for (const listener of [...listeners]) listener();
    },
  };
}

function fakePhaser() {
  return {
    style: {
      backgroundColor: SKY_COLOR,
      position: '',
      zIndex: '',
      width: '420px',
      height: '912px',
    },
    clientWidth: 420,
    clientHeight: 912,
  };
}

function mount(onLost = () => {}) {
  const canvas = fakeCanvas();
  const phaser = fakePhaser();
  const host = { style: { position: '' }, appended: [] as FakeCanvas[] };
  const layer = mountLayer(
    { style: host.style, append: (node: FakeCanvas) => host.appended.push(node) },
    canvas,
    phaser,
    { onLost },
  );
  return { canvas, phaser, host, layer };
}

describe('CANVAS_OPTIONS', () => {
  it('makes the Phaser canvas transparent and paints the sky in CSS', () => {
    expect(CANVAS_OPTIONS.transparent).toBe(true);
    expect(CANVAS_OPTIONS.canvasStyle).toBe(`background-color: ${SKY_COLOR}`);
  });
});

describe('mirrorSize', () => {
  it('copies the CSS width and height as written', () => {
    const canvas = fakeCanvas();
    mirrorSize({ style: { width: '390.5px', height: '846px' } }, canvas);
    expect(canvas.style).toMatchObject({ width: '390.5px', height: '846px' });
  });
});

describe('mountLayer', () => {
  it('centres a canvas in the host, where the Phaser canvas sits, ignoring taps', () => {
    const { canvas, host } = mount();
    expect(host.appended).toEqual([canvas]);
    expect(host.style.position).toBe('relative');
    expect(canvas.style).toMatchObject({
      position: 'absolute',
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
      zIndex: '0',
      pointerEvents: 'none',
      boxShadow: 'none',
    });
  });

  it('lifts the Phaser canvas above the slope and clears its sky', () => {
    expect(mount().phaser.style).toMatchObject({
      backgroundColor: 'transparent',
      position: 'relative',
      zIndex: '1',
    });
  });

  it('matches the Phaser canvas size on the first sync', () => {
    const { canvas, layer } = mount();
    expect(layer.sync()).toEqual({ width: 420, height: 912 });
    expect(canvas.style).toMatchObject({ width: '420px', height: '912px' });
  });

  it('reports no change while the Phaser canvas keeps its size', () => {
    const { layer } = mount();
    layer.sync();
    expect(layer.sync()).toBeNull();
  });

  it('follows the Phaser canvas after a resize or rotation', () => {
    const { canvas, phaser, layer } = mount();
    layer.sync();
    Object.assign(phaser.style, { width: '390px', height: '846px' });
    Object.assign(phaser, { clientWidth: 390, clientHeight: 846 });
    expect(layer.sync()).toEqual({ width: 390, height: 846 });
    expect(canvas.style).toMatchObject({ width: '390px', height: '846px' });
  });

  it('calls onLost once when the WebGL context is lost', () => {
    let lost = 0;
    const { canvas } = mount(() => lost++);
    canvas.fire();
    canvas.fire();
    expect(lost).toBe(1);
  });

  it('removes the canvas and restores every style it changed on dispose', () => {
    const { canvas, phaser, host, layer } = mount();
    layer.dispose();
    expect(canvas.removed).toBe(true);
    expect(host.style.position).toBe('');
    expect(phaser.style).toEqual(fakePhaser().style);
  });

  it('stops listening for context loss after dispose', () => {
    let lost = 0;
    const { canvas, layer } = mount(() => lost++);
    layer.dispose();
    canvas.fire();
    expect(lost).toBe(0);
  });
});
