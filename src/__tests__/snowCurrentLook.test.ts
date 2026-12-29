import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { initialRide, type Ride } from '../core/snow/ride';
import { createForest, placeForest } from '../snow3d/slopeProps';
import { buildSlopeWorld, followRide } from '../snow3d/slopeView';

const MAIN_PINE = new Color(0x2f7d4f);
const MAIN_TRUNK = new Color(0x6b4a32);
const MAIN_ROCK = new Color(0x8a96a8);
const WHITE = new Color(0xffffff);

function corners(geometry: BufferGeometry): number[] {
  const flat = geometry.index === null ? geometry : geometry.toNonIndexed();
  return Array.from(flat.getAttribute('position').array);
}

function tints(geometry: BufferGeometry): Color[] {
  const color = geometry.getAttribute('color');
  return Array.from(
    { length: color.count },
    (_, i) => new Color(color.getX(i), color.getY(i), color.getZ(i)),
  );
}

function expectSameCorners(actual: number[], expected: number[]) {
  expect(actual).toHaveLength(expected.length);
  for (const [i, value] of actual.entries()) expect(value).toBeCloseTo(expected[i], 5);
}

describe('the look without ?debug=true stays the look on main', () => {
  it('draws main’s cone-and-trunk tree in main’s pine and bark colours', () => {
    const tree = createForest('current').nearTrees.geometry;
    const cone = corners(new ConeGeometry(0.85, 2.6, 7).translate(0, 1.85, 0));
    const trunk = corners(new CylinderGeometry(0.14, 0.18, 0.6, 6).translate(0, 0.3, 0));
    expectSameCorners(corners(tree), [...cone, ...trunk]);
    const coneVertices = cone.length / 3;
    for (const [i, tint] of tints(tree).entries()) {
      expect(tint.getHex()).toBe((i < coneVertices ? MAIN_PINE : MAIN_TRUNK).getHex());
    }
  });

  it('draws main’s grey dodecahedron rock, seated and squashed as on main', () => {
    const forest = createForest('current');
    expectSameCorners(corners(forest.rocks.geometry), corners(new DodecahedronGeometry(0.8, 0)));
    for (const tint of tints(forest.rocks.geometry)) expect(tint.getHex()).toBe(MAIN_ROCK.getHex());
    placeForest(forest, [{ kind: 'rock', x: 2, z: 30, r: 0.8 }], 0);
    const seat = new Matrix4();
    forest.rocks.getMatrixAt(0, seat);
    const [position, scale] = [new Vector3(), new Vector3()];
    seat.decompose(position, new Quaternion(), scale);
    expect(position.y).toBeCloseTo(0.2);
    expect(scale.y).toBeCloseTo(0.55);
    expect(forest.farTrees.count).toBe(0);
  });
});

describe('buildSlopeWorld', () => {
  const snowy = (search: string) =>
    tints(buildSlopeWorld(search).forest.nearTrees.geometry).some((tint) => tint.equals(WHITE));

  it('builds the stage 1 forest only for ?debug=true', () => {
    expect(snowy('?s=snow-run&debug=true')).toBe(true);
    expect(snowy('?s=snow-run')).toBe(false);
    expect(snowy('')).toBe(false);
  });
});

describe('followRide', () => {
  const riding: Ride = { ...initialRide(42), x: 1, z: 300 };

  it('carves a track behind a stage 1 rider and lifts it in the air', () => {
    const world = buildSlopeWorld('?debug=true');
    const track = world.track;
    if (track === null) throw new Error('stage 1 has no board track');
    for (let z = 300; z <= 303; z += 0.1) followRide(world, { ...riding, z });
    expect(track.mesh.visible).toBe(true);
    const carved = track.mesh.geometry.drawRange.count;
    for (let z = 303.1; z <= 306; z += 0.1)
      followRide(world, {
        ...riding,
        z,
        y: 1,
        air: { vy: 2, spin: 0, armed: true, launched: true },
      });
    expect(track.mesh.geometry.drawRange.count).toBe(carved);
  });

  it('lays no track without ?debug=true', () => {
    expect(buildSlopeWorld('').track).toBeNull();
  });
});
