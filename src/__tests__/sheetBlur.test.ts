import { describe, expect, it, vi } from 'vitest';
import { HEIGHT, WIDTH } from '../gameConfig';
import { addBackdropBlur } from '../ui/sheet/blur';
import { RADIUS } from '../ui/sheet/surface';

function fakeBlurScene(artLoaded = true) {
  const internal = { addBlur: vi.fn(), addMask: vi.fn() };
  const image = {
    filters: null as { internal: typeof internal } | null,
    setOrigin: vi.fn(() => image),
    setDisplaySize: vi.fn(() => image),
    enableFilters: vi.fn(() => {
      image.filters = { internal };
      return image;
    }),
  };
  const mask = { fillStyle: vi.fn(), fillRoundedRect: vi.fn(), fillRect: vi.fn() };
  const scene = {
    textures: { exists: vi.fn(() => artLoaded) },
    add: { image: vi.fn(() => image) },
    make: { graphics: vi.fn(() => mask) },
  };
  return { scene, image, internal, mask };
}

const PLATE = { x: 20, y: 600, width: 380, height: 80 };

describe('addBackdropBlur', () => {
  it('draws nothing on a renderer without filters', () => {
    const { scene } = fakeBlurScene();

    expect(addBackdropBlur(scene, { artKey: 'menu-bg', shapes: [PLATE], webgl: false })).toBeNull();
    expect(scene.add.image).not.toHaveBeenCalled();
  });

  it('draws nothing before the art has loaded', () => {
    const { scene } = fakeBlurScene(false);

    expect(addBackdropBlur(scene, { artKey: 'menu-bg', shapes: [PLATE], webgl: true })).toBeNull();
  });

  it('lays a blurred copy of the art over the whole canvas', () => {
    const { scene, image, internal } = fakeBlurScene();

    addBackdropBlur(scene, { artKey: 'menu-bg', shapes: [PLATE], webgl: true });

    expect(scene.add.image).toHaveBeenCalledWith(0, 0, 'menu-bg');
    expect(image.setOrigin).toHaveBeenCalledWith(0, 0);
    expect(image.setDisplaySize).toHaveBeenCalledWith(WIDTH, HEIGHT);
    expect(internal.addBlur).toHaveBeenCalledTimes(1);
  });

  it('shows the blur only inside the rounded shapes, blurring before it masks', () => {
    const { scene, internal, mask } = fakeBlurScene();

    addBackdropBlur(scene, { artKey: 'menu-bg', shapes: [PLATE, { ...PLATE, y: 700 }], webgl: true });

    expect(mask.fillRoundedRect).toHaveBeenCalledTimes(2);
    expect(mask.fillRoundedRect).toHaveBeenCalledWith(20, 700, 380, 80, {
      tl: RADIUS,
      tr: RADIUS,
      bl: RADIUS,
      br: RADIUS,
    });
    expect(internal.addMask).toHaveBeenCalledWith(mask);
    const blurOrder = internal.addBlur.mock.invocationCallOrder[0];
    const maskOrder = internal.addMask.mock.invocationCallOrder[0];
    expect(blurOrder).toBeLessThan(maskOrder);
  });

  it('keeps the mask shape off the display list', () => {
    const { scene } = fakeBlurScene();

    addBackdropBlur(scene, { artKey: 'menu-bg', shapes: [PLATE], webgl: true });

    expect(scene.make.graphics).toHaveBeenCalledWith({}, false);
  });
});
