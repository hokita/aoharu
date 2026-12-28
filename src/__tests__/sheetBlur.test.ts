import { describe, expect, it, vi } from 'vitest';
import { HEIGHT, WIDTH } from '../gameConfig';
import { addBackdropBlur } from '../ui/sheet/blur';

const ART_SIZE = { width: 860, height: 1864 };

function fakeImage() {
  const internal = { addBlur: vi.fn() };
  const image = {
    ...ART_SIZE,
    internal,
    filters: null as { internal: typeof internal } | null,
    setOrigin: vi.fn(() => image),
    setDisplaySize: vi.fn(() => image),
    setCrop: vi.fn(() => image),
    enableFilters: vi.fn(() => {
      image.filters = { internal };
      return image;
    }),
  };
  return image;
}

function fakeBlurScene(artLoaded = true) {
  const images: ReturnType<typeof fakeImage>[] = [];
  const scene = {
    textures: { exists: vi.fn(() => artLoaded) },
    add: {
      image: vi.fn(() => {
        const image = fakeImage();
        images.push(image);
        return image;
      }),
    },
  };
  return { scene, images };
}

const PLATE = { x: 20, y: 600, width: 380, height: 80 };

describe('addBackdropBlur', () => {
  it('draws nothing on a renderer without filters', () => {
    const { scene } = fakeBlurScene();

    expect(addBackdropBlur(scene, { artKey: 'menu-bg', shapes: [PLATE], webgl: false })).toEqual(
      [],
    );
    expect(scene.add.image).not.toHaveBeenCalled();
  });

  it('draws nothing before the art has loaded', () => {
    const { scene } = fakeBlurScene(false);

    expect(addBackdropBlur(scene, { artKey: 'menu-bg', shapes: [PLATE], webgl: true })).toEqual([]);
  });

  it('lays one copy of the art per shape, at canvas size, aligned with the art below', () => {
    const { scene, images } = fakeBlurScene();

    addBackdropBlur(scene, {
      artKey: 'menu-bg',
      shapes: [PLATE, { ...PLATE, y: 700 }],
      webgl: true,
    });

    expect(images).toHaveLength(2);
    expect(scene.add.image).toHaveBeenCalledWith(0, 0, 'menu-bg');
    expect(images[0].setOrigin).toHaveBeenCalledWith(0, 0);
    expect(images[0].setDisplaySize).toHaveBeenCalledWith(WIDTH, HEIGHT);
  });

  it('crops each copy to its shape in the art’s own pixels', () => {
    const { scene, images } = fakeBlurScene();
    const sx = ART_SIZE.width / WIDTH;
    const sy = ART_SIZE.height / HEIGHT;

    addBackdropBlur(scene, { artKey: 'menu-bg', shapes: [PLATE], webgl: true });

    expect(images[0].setCrop).toHaveBeenCalledWith(
      PLATE.x * sx,
      PLATE.y * sy,
      PLATE.width * sx,
      PLATE.height * sy,
    );
  });

  it('blurs each copy once', () => {
    const { scene, images } = fakeBlurScene();

    addBackdropBlur(scene, { artKey: 'menu-bg', shapes: [PLATE], webgl: true });

    expect(images[0].internal.addBlur).toHaveBeenCalledTimes(1);
  });
});
