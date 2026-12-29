import { MeshLambertMaterial, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { visibleChunks } from '../core/snow/course';
import { initialRide, type Ride } from '../core/snow/ride';
import { buildRider, type RiderView } from '../snow3d/rider/buildRider';
import { RIDER_PALETTE } from '../snow3d/rider/parts';
import type { SlopeFrameInput } from '../snow3d/slopeFrame';
import { stage1Lighting } from '../snow3d/slopeLighting';
import { buildSlopeWorld, slopeViewOn } from '../snow3d/slopeView';
import { fakeStage } from './support/fakeStage';

const maps = () => ({ face: new Texture(), board: new Texture() });
const ridingAt = (z: number): Ride => ({ ...initialRide(42), z });
const inAir = (ride: Ride): Ride => ({
  ...ride,
  y: 2,
  air: { vy: 0, spin: 0, armed: true, launched: true },
});
const RATIO_2 = { pixelRatio: 2, shadowsOff: false };
const RATIO_1 = { pixelRatio: 1, shadowsOff: false };

function lit() {
  const stage = fakeStage();
  const world = buildSlopeWorld('?debug=true');
  const rider = buildRider(RIDER_PALETTE, maps());
  world.scene.add(rider.group);
  const lighting = stage1Lighting(
    stage,
    { ...world, lit: [world.ground.mesh, world.ramps] },
    rider,
  );
  return { stage, world, rider, lighting };
}

const blobVisible = (rider: RiderView) => rider.group.getObjectByName('shadow')?.visible;
const groundMaterial = (world: ReturnType<typeof buildSlopeWorld>) => world.ground.mesh.material;

describe('stage 1 lighting, wired to a stage', () => {
  it('turns the shadow map on before compiling, and compiles Standard and Lambert once each', () => {
    const { stage } = lit();
    expect(stage.compiles).toHaveLength(2);
    expect(stage.compiles.every((compile) => compile.shadowMapOn)).toBe(true);
    const variants = stage.compiles.map(({ materials }) => [
      materials.includes('MeshStandardMaterial'),
      materials.includes('MeshLambertMaterial'),
    ]);
    expect(variants).toContainEqual([true, true]);
    expect(stage.compiles.map(({ materials }) => materials)).not.toEqual([
      stage.compiles[0].materials,
      stage.compiles[0].materials,
    ]);
  });

  it('lights the scene with the baked sky and frees it on dispose', () => {
    const { stage, world, lighting } = lit();
    expect(world.scene.environment).toBe(stage.baked[0]);
    let freed = false;
    stage.baked[0].addEventListener('dispose', () => {
      freed = true;
    });
    lighting.dispose();
    expect(freed).toBe(true);
  });

  it('applies every tier change, not only the first', () => {
    const { stage, world, lighting } = lit();
    lighting.follow(ridingAt(500), RATIO_2);
    expect(groundMaterial(world)).toBeInstanceOf(MeshStandardMaterial);
    expect([world.sun.shadow.intensity, stage.shadowMap.autoUpdate]).toEqual([1, true]);
    lighting.follow(ridingAt(501), RATIO_1);
    expect(groundMaterial(world)).toBeInstanceOf(MeshLambertMaterial);
    expect([world.sun.shadow.intensity, stage.shadowMap.autoUpdate]).toEqual([0, false]);
  });

  it('hides the blob on the ground under a cast shadow and shows it in the air and without shadows', () => {
    const { rider, lighting } = lit();
    lighting.follow(ridingAt(500), RATIO_2);
    expect(blobVisible(rider)).toBe(false);
    lighting.follow(inAir(ridingAt(500)), RATIO_2);
    expect(blobVisible(rider)).toBe(true);
    lighting.follow(ridingAt(500), RATIO_1);
    expect(blobVisible(rider)).toBe(true);
  });

  it('fits the shadow box to the new map size on the frame the tier changes', () => {
    const MID = { pixelRatio: 1.5, shadowsOff: false };
    for (const z of [500.3, 500.33, 500.37, 500.41, 500.45]) {
      const { world, lighting } = lit();
      lighting.follow(ridingAt(500), RATIO_2);
      lighting.follow(ridingAt(z), MID);
      const reference = lit();
      reference.world.sun.shadow.mapSize.set(512, 512);
      reference.lighting.follow(ridingAt(z), MID);
      expect(world.sun.shadow.camera.left).toBe(reference.world.sun.shadow.camera.left);
      expect(world.sun.shadow.camera.bottom).toBe(reference.world.sun.shadow.camera.bottom);
    }
  });
});

describe('the slope view on a stage', () => {
  const frame = (ride: Ride, frameMs = 16): SlopeFrameInput => ({
    phase: 'riding',
    ride,
    dtMs: 16,
    frameMs,
    still: false,
    steer: 0,
  });
  const show = (search: string) => {
    const stage = fakeStage();
    const world = buildSlopeWorld(search);
    const view = slopeViewOn(stage, world, maps());
    return { stage, world, view };
  };
  const render = (view: ReturnType<typeof show>['view'], ride: Ride, frameMs = 16) =>
    view.render(frame(ride, frameMs), visibleChunks(ride.seed, ride.z));

  it('builds no lighting without ?debug=true: no shadow map, no compile, no sky light', () => {
    const { stage, world, view } = show('');
    render(view, ridingAt(500));
    expect([stage.shadowMap.enabled, stage.compiles.length, stage.baked.length]).toEqual([
      false,
      0,
      0,
    ]);
    expect([world.ramps.castShadow, world.ramps.receiveShadow, world.sun.castShadow]).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('follows the ride with the sun and lets the kickers cast and receive in stage 1', () => {
    const { stage, world, view } = show('?debug=true');
    render(view, ridingAt(700));
    expect(stage.shadowMap.enabled).toBe(true);
    expect(world.sun.target.position.z).toBeCloseTo(-(700 + 14));
    expect([world.ramps.castShadow, world.ramps.receiveShadow]).toEqual([true, true]);
  });

  it('halves the shadow map once slow frames drop the pixel ratio to 1.5', () => {
    const { world, view } = show('?debug=true');
    for (let i = 0; i < 400; i++) {
      const frameMs = view.stats().pixelRatio === 2 ? 40 : 10;
      render(view, ridingAt(500 + i * 0.3), frameMs);
    }
    expect(view.stats().pixelRatio).toBe(1.5);
    expect(world.sun.shadow.mapSize.x).toBe(512);
  });
});
