import { BufferAttribute, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { initialRide, type Ride } from '../core/snow/ride';
import {
  boardOnSnow,
  createBoardTrack,
  TRACK_POINTS,
  TRACK_STEP_M,
  type Track,
  trackStart,
  trackStep,
  trackStrip,
} from '../snow3d/boardTrack';
import { type CameraView, chaseCamera, stepCamera } from '../snow3d/slopeLayout';

function ride(track: Track, from: number, to: number, grounded = true): Track {
  let next = track;
  for (let z = from; z <= to; z += 0.1) next = trackStep(next, { x: Math.sin(z), z, grounded });
  return next;
}

function quadArea(positions: Float32Array, quad: number): number {
  const corner = (k: number) => {
    const at = (quad * 4 + k) * 3;
    return [positions[at], positions[at + 2]];
  };
  const [a, b, c, d] = [corner(0), corner(1), corner(2), corner(3)];
  const triangle = (p: number[], q: number[], r: number[]) =>
    Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2;
  return triangle(a, b, c) + triangle(b, d, c);
}

describe('trackStep', () => {
  it('lays a point every step behind the board', () => {
    const track = ride(trackStart(), 0, 10);
    const [head, next] = track.points;
    expect(head.z).toBeCloseTo(10, 0);
    expect(head.z - next.z).toBeGreaterThanOrEqual(TRACK_STEP_M - 1e-9);
  });

  it('keeps at most the track length', () => {
    expect(ride(trackStart(), 0, 200).points.length).toBe(TRACK_POINTS);
  });

  it('lays nothing while the board is off the snow', () => {
    const before = ride(trackStart(), 0, 10);
    const flying = ride(before, 10.1, 20, false);
    expect(flying.points).toEqual(before.points);
  });

  it('starts a new piece on landing instead of joining takeoff to landing', () => {
    const landed = ride(ride(ride(trackStart(), 0, 2), 2.1, 3, false), 3.1, 4.5);
    const strip = trackStrip(landed);
    const gap = landed.points.findIndex((point) => point.z < 2.5);
    expect(quadArea(strip.positions, gap - 1)).toBe(0);
    expect(quadArea(strip.positions, gap - 2)).toBeGreaterThan(0);
    expect(quadArea(strip.positions, gap)).toBeGreaterThan(0);
  });

  it('starts over when a new run begins back at the top', () => {
    const restarted = ride(ride(trackStart(), 0, 50), 0, 1);
    expect(Math.max(...restarted.points.map((point) => point.z))).toBeLessThan(2);
  });
});

describe('trackStrip', () => {
  it('draws one quad between each pair of points and nothing for an empty track', () => {
    expect(trackStrip(trackStart()).quads).toBe(0);
    const track = ride(trackStart(), 0, 5);
    expect(trackStrip(track).quads).toBe(track.points.length - 1);
  });
});

describe('createBoardTrack', () => {
  it('costs one draw while it has track and none while it is empty', () => {
    const track = createBoardTrack();
    const { material } = track.mesh;
    expect(Array.isArray(material) ? null : material.forceSinglePass).toBe(true);
    expect(track.mesh.visible).toBe(false);
    track.update({ x: 0, z: 1, grounded: true });
    track.update({ x: 0, z: 2, grounded: true });
    expect(track.mesh.visible).toBe(true);
  });
});

describe('boardOnSnow', () => {
  const riding: Ride = { ...initialRide(1), x: 1, z: 300 };

  it('carves while the board runs on the snow', () => {
    expect(boardOnSnow(riding)).toBe(true);
  });

  it('lifts the track while the board climbs a kicker, flies or has crashed', () => {
    expect(boardOnSnow({ ...riding, y: 0.4 })).toBe(false);
    expect(
      boardOnSnow({ ...riding, y: 2, air: { vy: 3, spin: 0, armed: true, launched: true } }),
    ).toBe(false);
    expect(
      boardOnSnow({ ...riding, y: 0, air: { vy: -6, spin: 0, armed: true, launched: true } }),
    ).toBe(false);
    expect(boardOnSnow({ ...riding, crashed: true })).toBe(false);
  });
});

describe('the board track on the snow', () => {
  it('is a faint 26 cm groove lying on the snow', () => {
    const track = createBoardTrack();
    for (let z = 0; z <= 3; z += 0.1) track.update({ x: 0, z, grounded: true });
    const position = track.mesh.geometry.getAttribute('position');
    const head = [0, 1].map((corner) => position.getX(corner));
    expect(Math.abs(head[0] - head[1])).toBeCloseTo(0.26, 3);
    const drawn = track.mesh.geometry.drawRange.count / 6;
    for (let corner = 0; corner < drawn * 4; corner++)
      expect(position.getY(corner)).toBeCloseTo(0.015, 6);
    const { material } = track.mesh;
    expect(Array.isArray(material) ? null : [material.transparent, material.opacity]).toEqual([
      true,
      0.55,
    ]);
  });
});

describe('the board track length', () => {
  const rider: Ride = { ...initialRide(1), x: 0, z: 500 };
  const trackLength = (TRACK_POINTS - 1) * TRACK_STEP_M;

  function everyView(): CameraView[] {
    const views = [0, 1, 2, 3, 4, 5].map((y) =>
      chaseCamera({
        ...rider,
        y,
        air: y > 0 ? { vy: 0, spin: 0, armed: true, launched: true } : null,
      }),
    );
    const crashed: Ride = { ...rider, crashed: true };
    let turn = stepCamera(1, { phase: 'result', ride: crashed, crashMs: 60_000 }, 0);
    while (turn.chase > 0) {
      turn = stepCamera(turn.chase, { phase: 'result', ride: crashed, crashMs: 60_000 }, 8);
      views.push(turn.view);
    }
    return views;
  }

  function farthestDrawn(view: CameraView, aspect: number): number {
    const camera = new PerspectiveCamera(view.fov, aspect, 0.1, 400);
    camera.position.set(...view.position);
    camera.lookAt(new Vector3(...view.target));
    camera.updateMatrixWorld();
    let farthest = 0;
    for (let back = 0; back <= 40; back += 0.05) {
      for (let drift = -4; drift <= 4; drift += 0.5) {
        const point = new Vector3(rider.x + drift, 0, -(rider.z - back)).project(camera);
        const onScreen = Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && point.z <= 1;
        if (onScreen) farthest = Math.max(farthest, back);
      }
    }
    return farthest;
  }

  const farthest = Math.max(
    ...everyView().flatMap((view) =>
      [393 / 852, 3 / 4].map((aspect) => farthestDrawn(view, aspect)),
    ),
  );

  it('reaches at least 1.5 m past the farthest track any camera can draw', () => {
    expect(trackLength).toBeGreaterThanOrEqual(farthest + 1.5);
  });

  it('keeps no more than 3 m of track that no camera ever draws', () => {
    expect(trackLength).toBeLessThanOrEqual(farthest + 3);
  });
});

describe('the board track upload', () => {
  it('sends the strip to the GPU only when a point is added', () => {
    const track = createBoardTrack();
    track.update({ x: 0, z: 0, grounded: true });
    track.update({ x: 0, z: 0.5, grounded: true });
    const position = track.mesh.geometry.getAttribute('position');
    if (!(position instanceof BufferAttribute))
      throw new Error('the track has no plain position buffer');
    const uploads = position.version;
    track.update({ x: 0, z: 0.6, grounded: true });
    track.update({ x: 0, z: 0.7, grounded: true });
    expect(position.version).toBe(uploads);
    track.update({ x: 0, z: 0.9, grounded: true });
    expect(position.version).toBeGreaterThan(uploads);
  });
});

describe('the board track end at the board', () => {
  it('fades in from the board instead of ending in a hard edge', () => {
    const track = createBoardTrack();
    for (let z = 0; z <= 4; z += 0.1) track.update({ x: 0, z, grounded: true });
    const tint = track.mesh.geometry.getAttribute('color');
    const alphaOfPoint = (point: number) => tint.getW(point === 0 ? 0 : (point - 1) * 4 + 2);
    expect(alphaOfPoint(0)).toBe(0);
    expect(alphaOfPoint(1)).toBeGreaterThan(0);
    expect(alphaOfPoint(1)).toBeLessThan(alphaOfPoint(2));
    expect(alphaOfPoint(3)).toBe(1);
    expect(alphaOfPoint(10)).toBe(1);
  });
});
