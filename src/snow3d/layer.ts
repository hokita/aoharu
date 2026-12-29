interface PixelSize {
  width: number;
  height: number;
}

interface SizeStyle {
  width: string;
  height: string;
}

export interface LayerCanvas {
  style: SizeStyle & {
    position: string;
    left: string;
    top: string;
    transform: string;
    zIndex: string;
    pointerEvents: string;
    boxShadow: string;
  };
  addEventListener(type: 'webglcontextlost', listener: () => void): void;
  removeEventListener(type: 'webglcontextlost', listener: () => void): void;
  remove(): void;
}

interface PhaserStyle {
  backgroundColor: string;
  position: string;
  zIndex: string;
}

interface PhaserCanvas {
  style: PhaserStyle & SizeStyle;
  clientWidth: number;
  clientHeight: number;
}

interface Host<C> {
  style: { position: string };
  append(node: C): void;
}

export interface Layer {
  sync(): PixelSize | null;
  dispose(): void;
}

const CENTRED = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  transform: 'translate(-50%, -50%)',
  zIndex: '0',
  pointerEvents: 'none',
  boxShadow: 'none',
};

const ABOVE_LAYER = { backgroundColor: 'transparent', position: 'relative', zIndex: '1' };

export function mirrorSize(source: { style: SizeStyle }, target: { style: SizeStyle }): void {
  target.style.width = source.style.width;
  target.style.height = source.style.height;
}

export function mountLayer<C extends LayerCanvas>(
  host: Host<NoInfer<C>>,
  canvas: C,
  phaserCanvas: PhaserCanvas,
  hooks: { onLost(): void },
): Layer {
  const { backgroundColor, position, zIndex } = phaserCanvas.style;
  const phaserBefore: PhaserStyle = { backgroundColor, position, zIndex };
  const hostBefore = host.style.position;
  let last: PixelSize | null = null;
  let lost = false;
  const onContextLost = () => {
    if (lost) return;
    lost = true;
    hooks.onLost();
  };

  Object.assign(canvas.style, CENTRED);
  canvas.addEventListener('webglcontextlost', onContextLost);
  Object.assign(phaserCanvas.style, ABOVE_LAYER);
  host.style.position = 'relative';
  host.append(canvas);

  return {
    sync() {
      const size = { width: phaserCanvas.clientWidth, height: phaserCanvas.clientHeight };
      if (last !== null && last.width === size.width && last.height === size.height) return null;
      last = size;
      mirrorSize(phaserCanvas, canvas);
      return size;
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.remove();
      Object.assign(phaserCanvas.style, phaserBefore);
      host.style.position = hostBefore;
    },
  };
}
