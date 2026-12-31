import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';

import {
  type AreaBaseline,
  type AreaShares,
  areaProblems,
  areaShares,
  nearestRegion,
  parseAreaBaseline,
  poseAtFirstKey,
  riderAreaShares,
  riderTriangles,
  visibleColours,
} from '../paletteAreas.ts';
import type { DecodedImage, Palette } from '../paletteCheck.ts';

const PALETTE: Palette = {
  tolerance: 6,
  regions: {
    hair: '#292930',
    tips: '#36799A',
    skin: '#F5BBA1',
    jacket: '#7195AC',
    accent: '#D47933',
    pants: '#272F31',
    gloves: '#292B33',
    boots: '#E2E0D6',
  },
};

const BLUE: [number, number, number] = [113, 149, 172];
const ORANGE: [number, number, number] = [212, 121, 51];

function image(texels: [number, number, number][]): DecodedImage {
  const data = new Uint8ClampedArray(texels.flatMap(([r, g, b]) => [r, g, b, 255]));
  return { width: texels.length, height: 1, data };
}

function quad(document: Document, material: string, z: number, scale = 1, normal: 'z' | 'x' = 'z') {
  const buffer = document.getRoot().listBuffers()[0] ?? document.createBuffer();
  const facing = z >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
  const primitive = document
    .createPrimitive()
    .setAttribute(
      'POSITION',
      document
        .createAccessor()
        .setType('VEC3')
        .setBuffer(buffer)
        .setArray(
          new Float32Array(
            (normal === 'z'
              ? [0, 0, z, 2, 0, z, 2, 1, z, 0, 1, z]
              : [z, 0, 0, z, 0, 2, z, 1, 2, z, 1, 0]
            ).map((n) => n / scale),
          ),
        ),
    )
    .setAttribute(
      'TEXCOORD_0',
      document
        .createAccessor()
        .setType('VEC2')
        .setBuffer(buffer)
        .setNormalized(true)
        .setArray(new Uint16Array([0, 32768, 65535, 32768, 65535, 32768, 0, 32768])),
    )
    .setIndices(document.createAccessor().setBuffer(buffer).setArray(new Uint16Array(facing)))
    .setMaterial(document.createMaterial(material));
  return document
    .createNode(material)
    .setScale([scale, scale, scale])
    .setMesh(document.createMesh(material).addPrimitive(primitive));
}

describe('nearestRegion', () => {
  it('names a palette colour after its own region', () => {
    expect(nearestRegion(BLUE, PALETTE)).toBe('jacket');
    expect(nearestRegion(ORANGE, PALETTE)).toBe('accent');
  });

  it('keeps a jacket blue darkened by baked shading in the jacket region, not the hair tips', () => {
    expect(nearestRegion([57, 89, 112], PALETTE)).toBe('jacket');
  });

  it('keeps a shaded accent orange in the accent region', () => {
    expect(nearestRegion([150, 84, 34], PALETTE)).toBe('accent');
  });
});

describe('areaShares', () => {
  it('splits each side of the rider by the share each colour covers', () => {
    const shares = areaShares({ front: [BLUE, BLUE, BLUE, ORANGE], back: [BLUE] }, PALETTE);
    expect(shares).toEqual({ front: { jacket: 0.75, accent: 0.25 }, back: { jacket: 1 } });
  });

  it('counts hair, pants and gloves as one dark colour, as no colour tells them apart', () => {
    const dark: [number, number, number][] = [
      [41, 41, 48],
      [39, 47, 49],
      [41, 43, 51],
    ];
    expect(areaShares({ front: dark }, PALETTE).front).toEqual({ dark: 1 });
  });
});

describe('riderTriangles', () => {
  it('places each mesh at its rest size and reads normalised texture coordinates', () => {
    const document = new Document();
    quad(document, 'jacket', 1, 4);
    const [first] = riderTriangles(document);
    expect(first?.material).toBe('jacket');
    expect(first?.corners[1]?.[0]).toBeCloseTo(2);
    expect(first?.uvs[1]?.[0]).toBeCloseTo(1);
  });

  it('places a skinned mesh by its joints and inverse binds', () => {
    const document = new Document();
    const node = quad(document, 'jacket', 1);
    const joint = document.createNode('hips').setScale([3, 3, 3]);
    const binds = document
      .createAccessor()
      .setType('MAT4')
      .setArray(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]));
    node.setSkin(document.createSkin().addJoint(joint).setInverseBindMatrices(binds));
    expect(riderTriangles(document)[0]?.corners[1]?.[0]).toBeCloseTo(6);
  });
});

describe('skinned rider', () => {
  function skinned(document: Document) {
    const node = quad(document, 'jacket', 1);
    const buffer = document.getRoot().listBuffers()[0];
    const primitive = node.getMesh()?.listPrimitives()[0];
    const hips = document.createNode('hips');
    const hand = document.createNode('hand');
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const binds = document
      .createAccessor()
      .setType('MAT4')
      .setArray(new Float32Array([...identity, ...identity]));
    node.setSkin(document.createSkin().addJoint(hips).addJoint(hand).setInverseBindMatrices(binds));
    primitive
      ?.setAttribute(
        'JOINTS_0',
        document
          .createAccessor()
          .setType('VEC4')
          .setBuffer(buffer ?? null)
          .setArray(new Uint8Array([0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0])),
      )
      .setAttribute(
        'WEIGHTS_0',
        document
          .createAccessor()
          .setType('VEC4')
          .setBuffer(buffer ?? null)
          .setArray(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])),
      );
    return hand;
  }

  it('moves each vertex with the joints it is weighted to', () => {
    const document = new Document();
    skinned(document).setTranslation([0, 5, 0]);
    const [first] = riderTriangles(document);
    expect(first?.corners[0]?.[1]).toBeCloseTo(0);
    expect(first?.corners[1]?.[1]).toBeCloseTo(5);
  });

  function withStance(document: Document) {
    const hand = skinned(document);
    const buffer = document.getRoot().listBuffers()[0] ?? null;
    const times = document
      .createAccessor()
      .setBuffer(buffer)
      .setArray(new Float32Array([0, 1]));
    const moves = document
      .createAccessor()
      .setType('VEC3')
      .setBuffer(buffer)
      .setArray(new Float32Array([0, 5, 0, 0, 9, 0]));
    const sampler = document.createAnimationSampler().setInput(times).setOutput(moves);
    document
      .createAnimation('stance')
      .addSampler(sampler)
      .addChannel(
        document
          .createAnimationChannel()
          .setTargetNode(hand)
          .setTargetPath('translation')
          .setSampler(sampler),
      );
    return hand;
  }

  it('poses the rider at the first key of a clip', () => {
    const document = new Document();
    const hand = withStance(document);
    poseAtFirstKey(document, 'stance');
    expect(hand.getTranslation()).toEqual([0, 5, 0]);
  });

  it('measures four views at rest and four in the riding stance, leaving the rider at rest', () => {
    const document = new Document();
    const hand = withStance(document);
    const shares = riderAreaShares(document, { jacket: image([BLUE]) }, PALETTE, 16);
    expect(Object.keys(shares).sort()).toEqual([
      'rest back',
      'rest front',
      'rest left',
      'rest right',
      'stance back',
      'stance front',
      'stance left',
      'stance right',
    ]);
    expect(shares['stance front']).toEqual({ jacket: 1 });
    expect(hand.getTranslation()).toEqual([0, 0, 0]);
  });

  it('names a clip the rider lacks', () => {
    expect(() => poseAtFirstKey(new Document(), 'stance')).toThrow('the rider has no stance clip');
  });
});

describe('visibleColours', () => {
  it('sees only the nearest surface from each side', () => {
    const document = new Document();
    quad(document, 'near', 1);
    quad(document, 'far', 0);
    const triangles = riderTriangles(document);
    const images = { near: image([BLUE]), far: image([ORANGE]) };
    const front = visibleColours(triangles, images, 'front', 16);
    const back = visibleColours(triangles, images, 'back', 16);
    const all = (colours: number[][], [r, g, b]: number[]) =>
      colours.every((colour) => colour[0] === r && colour[1] === g && colour[2] === b);
    expect(front.length).toBeGreaterThan(100);
    expect(all(front, BLUE)).toBe(true);
    expect(all(back, ORANGE)).toBe(true);
  });

  it('sees the nearest side surface from the left and the right', () => {
    const document = new Document();
    quad(document, 'near', 1, 1, 'x');
    quad(document, 'far', 0, 1, 'x');
    const triangles = riderTriangles(document);
    const images = { near: image([BLUE]), far: image([ORANGE]) };
    expect(areaShares({ left: visibleColours(triangles, images, 'left', 16) }, PALETTE)).toEqual({
      left: { jacket: 1 },
    });
    expect(areaShares({ right: visibleColours(triangles, images, 'right', 16) }, PALETTE)).toEqual({
      right: { accent: 1 },
    });
  });

  it('reads the texel under each pixel', () => {
    const document = new Document();
    quad(document, 'jacket', 1);
    const triangles = riderTriangles(document);
    const front = visibleColours(triangles, { jacket: image([BLUE, ORANGE]) }, 'front', 16);
    const shares = areaShares({ front }, PALETTE).front ?? {};
    expect(shares.jacket).toBeGreaterThan(0.3);
    expect(shares.accent).toBeGreaterThan(0.3);
  });

  it('leaves out a material without a decoded base colour', () => {
    const document = new Document();
    quad(document, 'jacket', 1);
    expect(visibleColours(riderTriangles(document), {}, 'front', 16)).toEqual([]);
  });
});

describe('areaProblems', () => {
  const shipped: AreaShares = {
    front: { jacket: 0.5, accent: 0.2, tips: 0.02 },
    back: { jacket: 1 },
  };
  const baseline: AreaBaseline = { shipped, accepted: [] };

  it('accepts colours within five percent of the shipped share', () => {
    const current: AreaShares = {
      front: { jacket: 0.52, accent: 0.19, tips: 0.0182 },
      back: { jacket: 1 },
    };
    expect(areaProblems(current, baseline)).toEqual([]);
  });

  it('names a colour that shrank past the tolerance', () => {
    const current: AreaShares = {
      front: { jacket: 0.5, accent: 0.18, tips: 0.02 },
      back: { jacket: 1 },
    };
    expect(areaProblems(current, baseline)).toEqual([
      'front: accent covers 18.0% of the rider, the shipped rider 20.0% (allowed ±1.0 points)',
    ]);
  });

  it('allows a small colour at least a fifth of a point', () => {
    const current: AreaShares = {
      front: { jacket: 0.5, accent: 0.2, tips: 0.017 },
      back: { jacket: 1 },
    };
    expect(areaProblems(current, baseline)).toEqual([
      'front: tips covers 1.7% of the rider, the shipped rider 2.0% (allowed ±0.2 points)',
    ]);
  });

  it('names a view the current rider lacks', () => {
    const current: AreaShares = { front: { jacket: 0.5, accent: 0.2, tips: 0.02 } };
    expect(areaProblems(current, baseline)).toEqual([
      'back: jacket covers 0.0% of the rider, the shipped rider 100.0% (allowed ±5.0 points)',
    ]);
  });

  it('names a colour that disappeared', () => {
    const current: AreaShares = { front: { jacket: 0.8, tips: 0.02 }, back: { jacket: 1 } };
    expect(areaProblems(current, baseline)).toContain(
      'front: accent covers 0.0% of the rider, the shipped rider 20.0% (allowed ±1.0 points)',
    );
  });
});

describe('accepted differences', () => {
  const accepted: AreaBaseline = {
    shipped: { front: { jacket: 0.5, accent: 0.2 } },
    accepted: [{ view: 'front', region: 'accent', share: 0.25, reason: 'shading read as dark' }],
  };

  it('measures an accepted colour against its accepted share, not the shipped one', () => {
    expect(areaProblems({ front: { jacket: 0.5, accent: 0.25 } }, accepted)).toEqual([]);
  });

  it('names the accepted share and its reason when the colour moves away from it', () => {
    expect(areaProblems({ front: { jacket: 0.5, accent: 0.2 } }, accepted)).toEqual([
      'front: accent covers 20.0% of the rider, the accepted 25.0% (allowed ±1.3 points; accepted because shading read as dark)',
    ]);
  });
});

describe('parseAreaBaseline', () => {
  const text = (accepted: unknown[]) =>
    JSON.stringify({ shipped: { front: { accent: 0.2 } }, accepted });

  it('reads the shipped shares and the accepted differences', () => {
    const entry = { view: 'front', region: 'accent', share: 0.25, reason: 'shading read as dark' };
    expect(parseAreaBaseline(text([entry]))).toEqual({
      shipped: { front: { accent: 0.2 } },
      accepted: [entry],
    });
  });

  it('rejects a shipped view that is not colour shares', () => {
    const shipped = JSON.stringify({ shipped: { front: { jacket: 'most' } }, accepted: [] });
    expect(() => parseAreaBaseline(shipped)).toThrow(
      'palette areas need shipped views of colour shares and accepted differences with reasons',
    );
  });

  it('rejects an accepted difference without a reason', () => {
    expect(() =>
      parseAreaBaseline(text([{ view: 'front', region: 'accent', share: 0.25 }])),
    ).toThrow(
      'palette areas need shipped views of colour shares and accepted differences with reasons',
    );
  });

  it('rejects an accepted difference for a colour the shipped rider does not measure', () => {
    const entry = { view: 'back', region: 'accent', share: 0.25, reason: 'shading read as dark' };
    expect(() => parseAreaBaseline(text([entry]))).toThrow(
      'palette areas need shipped views of colour shares and accepted differences with reasons',
    );
  });
});
