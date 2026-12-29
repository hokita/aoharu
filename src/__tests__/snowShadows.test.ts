import {
  BoxGeometry,
  type DirectionalLight,
  DoubleSide,
  Frustum,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';

import { initialRide, type Ride } from '../core/snow/ride';
import { HALF_WIDTH } from '../core/snow/tuning';
import { materialSwitch } from '../snow3d/materials';
import { renderTier } from '../snow3d/quality';
import { applyTier, blobShown, createSun, placeSun } from '../snow3d/shadows';
import { chaseCamera } from '../snow3d/slopeLayout';
import { buildSlopeWorld } from '../snow3d/slopeView';

const airborne = (ride: Ride, y: number): Ride => ({
  ...ride,
  y,
  air: { vy: 0, spin: 0, armed: true, launched: true },
});

function shadowFrustum(sun: DirectionalLight): Frustum {
  const camera = sun.shadow.camera;
  camera.updateMatrixWorld();
  return new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
}

describe('placeSun', () => {
  const casters = (ride: Ride) => {
    const points: Vector3[] = [];
    for (const x of [-HALF_WIDTH - 3.4, -2, 0, 2, HALF_WIDTH + 3.4])
      for (const ahead of [-3, 0, 10, 20, 35])
        for (const y of [0, 4]) points.push(new Vector3(x, y, -(ride.z + ahead)));
    points.push(new Vector3(ride.x, ride.y + 2.3, -ride.z));
    return points;
  };

  it('covers every tree, rock and kicker from just behind the rider to 35 m ahead', () => {
    const sun = createSun();
    for (const ride of [
      { ...initialRide(1), z: 500 },
      { ...initialRide(1), z: 8000, x: -5 },
      airborne({ ...initialRide(1), z: 900, x: 3 }, 5),
    ]) {
      placeSun(sun, ride);
      const frustum = shadowFrustum(sun);
      for (const point of casters(ride)) expect(frustum.containsPoint(point)).toBe(true);
    }
  });

  it('lines the shadow box up with the course, so texels are not spent beside it', () => {
    const sun = createSun();
    placeSun(sun, { ...initialRide(1), z: 500 });
    const { left, right, top, bottom } = sun.shadow.camera;
    expect(sun.shadow.camera.up.toArray()).toEqual([0, 0, -1]);
    expect((right - left) * (top - bottom)).toBeLessThanOrEqual(24 * 48);
  });
});

describe('blobShown', () => {
  const riding: Ride = { ...initialRide(1), z: 500 };
  const tiers = [
    renderTier(2, false),
    renderTier(1.5, false),
    renderTier(2, true),
    renderTier(1, false),
    renderTier(1, true),
  ];

  it('marks the landing spot in the air on every tier', () => {
    for (const tier of tiers) expect(blobShown(airborne(riding, 2), tier)).toBe(true);
  });

  it('leaves the ground to the cast shadow when there is one', () => {
    expect(blobShown(riding, renderTier(2, false))).toBe(false);
    expect(blobShown(riding, renderTier(1.5, false))).toBe(false);
    expect(blobShown(riding, renderTier(2, true))).toBe(true);
    expect(blobShown(riding, renderTier(1, false))).toBe(false);
    expect(blobShown(riding, renderTier(1, true))).toBe(true);
  });

  it('keeps the blob on screen under a rider up to 3 m in the air', () => {
    for (const y of [1, 2, 3]) {
      const ride = airborne(riding, y);
      const view = chaseCamera(ride);
      const camera = new PerspectiveCamera(view.fov, 393 / 852, 0.1, 400);
      camera.position.set(...view.position);
      camera.lookAt(new Vector3(...view.target));
      camera.updateMatrixWorld();
      const blob = new Vector3(ride.x, 0, -ride.z).project(camera);
      expect(Math.abs(blob.y)).toBeLessThanOrEqual(1);
    }
  });
});

describe('applyTier', () => {
  const rig = () => {
    const sun = createSun();
    const shadowMap = { autoUpdate: true, needsUpdate: false };
    const mesh = new Mesh(new BoxGeometry(), new MeshLambertMaterial());
    return { sun, shadowMap, mesh, materials: materialSwitch([mesh]) };
  };

  it('casts 1024 px shadows on Standard at ratio 2', () => {
    const r = rig();
    applyTier(r, renderTier(2, false));
    expect([r.sun.shadow.intensity, r.shadowMap.autoUpdate, r.sun.shadow.mapSize.x]).toEqual([
      1,
      true,
      1024,
    ]);
    expect(r.mesh.material).toBeInstanceOf(MeshStandardMaterial);
  });

  it('halves the shadow map at ratio 1.5', () => {
    const r = rig();
    applyTier(r, renderTier(1.5, false));
    expect(r.sun.shadow.mapSize.x).toBe(512);
  });

  it('skips the shadow pass and hides shadows without changing shaders when shadows go off', () => {
    const r = rig();
    applyTier(r, renderTier(2, false));
    applyTier(r, renderTier(1, true));
    expect([r.sun.castShadow, r.sun.shadow.intensity, r.shadowMap.autoUpdate]).toEqual([
      true,
      0,
      false,
    ]);
    expect(r.mesh.material).toBeInstanceOf(MeshLambertMaterial);
  });
});

describe('the slope world’s light and shadows', () => {
  const hemisphere = (world: ReturnType<typeof buildSlopeWorld>) => {
    const found = world.scene.children.find((child) => child instanceof HemisphereLight);
    if (!(found instanceof HemisphereLight)) throw new Error('the slope has no sky light');
    return found;
  };

  it('keeps main’s lights and casts nothing without ?debug=true', () => {
    const world = buildSlopeWorld('');
    expect([world.sun.castShadow, world.sun.color.getHex(), world.sun.intensity]).toEqual([
      false,
      0xffffff,
      1.4,
    ]);
    expect([hemisphere(world).color.getHex(), hemisphere(world).intensity]).toEqual([
      0xffffff, 2.2,
    ]);
    const { forest, ground } = world;
    expect([
      forest.nearTrees.castShadow,
      forest.rocks.castShadow,
      ground.mesh.receiveShadow,
    ]).toEqual([false, false, false]);
  });

  it('casts from near trees and rocks onto the snow, under a warm sun and a blue sky, in stage 1', () => {
    const world = buildSlopeWorld('?debug=true');
    const { forest, ground, sun } = world;
    expect(sun.castShadow).toBe(true);
    expect([
      forest.nearTrees.castShadow,
      forest.rocks.castShadow,
      forest.farTrees.castShadow,
    ]).toEqual([true, true, false]);
    expect(ground.mesh.receiveShadow).toBe(true);
    const treeSkin = forest.nearTrees.material;
    expect(Array.isArray(treeSkin) ? null : treeSkin.shadowSide).toBe(DoubleSide);
    expect(sun.color.getHex()).toBe(0xfff3e0);
    expect(hemisphere(world).color.getHex()).toBe(0xcfe2ff);
    expect([sun.intensity, hemisphere(world).intensity, world.scene.environmentIntensity]).toEqual([
      2.8, 0.6, 0.6,
    ]);
  });
});

describe('shadow texels stay fixed to the slope', () => {
  const ON_SLOPE = new Vector3(1.3, 0, -510.7);
  const texelPhase = (sun: DirectionalLight, mapSize: number) => {
    const camera = sun.shadow.camera;
    const clip = ON_SLOPE.clone()
      .applyMatrix4(camera.matrixWorldInverse)
      .applyMatrix4(camera.projectionMatrix);
    return [clip.x, clip.y].map((ndc) => {
      const texel = (ndc * 0.5 + 0.5) * mapSize;
      return texel - Math.floor(texel);
    });
  };
  const circularGap = (a: number, b: number) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));

  for (const mapSize of [1024, 512]) {
    it(`samples a slope point at the same sub-texel spot wherever the rider is, at ${mapSize} px`, () => {
      const sun = createSun();
      sun.shadow.mapSize.set(mapSize, mapSize);
      const rides: Ride[] = [
        { ...initialRide(1), z: 500 },
        { ...initialRide(1), z: 500.013 },
        { ...initialRide(1), z: 500.21, x: 0.37 },
        { ...airborne({ ...initialRide(1), z: 503.97, x: -2.1 }, 2.7) },
      ];
      const phases = rides.map((ride) => {
        placeSun(sun, ride);
        return texelPhase(sun, mapSize);
      });
      for (const [x, y] of phases.slice(1)) {
        expect(circularGap(x, phases[0][0])).toBeLessThan(0.002);
        expect(circularGap(y, phases[0][1])).toBeLessThan(0.002);
      }
    });
  }

  it('keeps the box one size on the ground and in the air, so texels do not change size mid-jump', () => {
    const sun = createSun();
    const size = (ride: Ride) => {
      placeSun(sun, ride);
      const c = sun.shadow.camera;
      return [c.right - c.left, c.top - c.bottom];
    };
    const grounded = size({ ...initialRide(1), z: 500 });
    expect(size(airborne({ ...initialRide(1), z: 900 }, 3.5))).toEqual(grounded);
  });
});

describe('shadow edges', () => {
  const rig = () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshLambertMaterial());
    return { sun: createSun(), shadowMap: { autoUpdate: true }, materials: materialSwitch([mesh]) };
  };

  it('blurs edges by the same width in metres on both shadow tiers, so 1024 px has no stair steps', () => {
    const fine = rig();
    applyTier(fine, renderTier(2, false));
    const coarse = rig();
    applyTier(coarse, renderTier(1.5, false));
    expect(fine.sun.shadow.radius).toBe(2);
    expect(fine.sun.shadow.radius / fine.sun.shadow.mapSize.x).toBe(
      coarse.sun.shadow.radius / coarse.sun.shadow.mapSize.x,
    );
  });

  it('pushes the shadow test off each surface, so kickers that cast on themselves stay clean', () => {
    expect(createSun().shadow.normalBias).toBeGreaterThan(0);
  });
});
