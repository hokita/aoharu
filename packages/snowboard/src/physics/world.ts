import type RAPIER from '@dimforge/rapier3d-compat';

import {
  featurePoint,
  rollerHeight,
  SEGMENT_LENGTH,
  segmentItems,
  segmentWindow,
} from '../core/course.ts';
import { ROCK } from '../core/forest.ts';
import { type Command, type Game, GROUND_MARGIN, type Observed } from '../core/game.ts';
import { RAILS } from '../core/railShape.ts';
import type { Vec3 } from '../core/ride.ts';
import { kickerGeometry } from '../shapes/kicker.ts';

type Rapier = typeof RAPIER;

const RIDER_RADIUS = 0.35;
const PINE_COLLIDER = { radius: 0.55, halfHeight: 2 };
const POLE_HALF = { width: 0.11, height: 0.75 };
const NET_HALF = { thickness: 0.05, height: 0.55 };
const RAIL_SIDE_BELOW_TOP = 0.08;
const GROUND_SPAN = 1000;
const GROUND_ROWS = SEGMENT_LENGTH;
const COLLIDERS_PER_STEP = 6;

type CourseWindow = { first: number; last: number; budget: number };

export function courseWindow(game: Pick<Game, 'ride' | 'respawn'>): CourseWindow {
  if (game.respawn) {
    return { ...segmentWindow(game.respawn.z), budget: Number.POSITIVE_INFINITY };
  }
  return { ...segmentWindow(game.ride.position.z), budget: COLLIDERS_PER_STEP };
}

export type Rider = { body: RAPIER.RigidBody; collider: RAPIER.Collider };

export type Course = {
  show: (first: number, last: number, budget?: number) => void;
  obstacles: Set<number>;
};

function riderBodyDesc(rapier: Rapier, at: Vec3): RAPIER.RigidBodyDesc {
  return rapier.RigidBodyDesc.dynamic()
    .setTranslation(at.x, at.y + RIDER_RADIUS, at.z)
    .lockRotations()
    .setCcdEnabled(true);
}

function riderColliderDesc(rapier: Rapier): RAPIER.ColliderDesc {
  return rapier.ColliderDesc.ball(RIDER_RADIUS).setFriction(0).setRestitution(0);
}

export function createRider(rapier: Rapier, world: RAPIER.World, at: Vec3): Rider {
  const body = world.createRigidBody(riderBodyDesc(rapier, at));
  const collider = world.createCollider(riderColliderDesc(rapier), body);
  return { body, collider };
}

export function applyCommand(rider: Rider, command: Command): void {
  if (command.place) {
    const { x, y, z } = command.place;
    rider.body.setTranslation({ x, y: y + RIDER_RADIUS, z }, true);
  }
  rider.body.setGravityScale(command.hold ? 0 : 1, true);
  rider.body.setLinvel(command.velocity, true);
}

export function observe(
  rapier: Rapier,
  world: RAPIER.World,
  rider: Rider,
  obstacles: Set<number>,
): Observed {
  const center = rider.body.translation();
  const ray = new rapier.Ray(center, { x: 0, y: -1, z: 0 });
  const ground = world.castRay(
    ray,
    RIDER_RADIUS + GROUND_MARGIN,
    true,
    rapier.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    rider.collider,
  );
  let hit = false;
  world.intersectionPairsWith(rider.collider, (other) => {
    if (obstacles.has(other.handle)) hit = true;
  });
  const { x, y, z } = rider.body.linvel();
  return {
    position: { x: center.x, y: center.y - RIDER_RADIUS, z: center.z },
    velocity: { x, y, z },
    grounded: ground !== null,
    hit,
  };
}

type KickerShape = { vertices: Float32Array; indices: Uint32Array };

function kickerShape(): KickerShape {
  const geometry = kickerGeometry();
  const position = geometry.getAttribute('position');
  const vertices = Float32Array.from(position.array);
  const index = geometry.getIndex();
  const indices = index
    ? Uint32Array.from(index.array)
    : Uint32Array.from({ length: position.count }, (_, i) => i);
  geometry.dispose();
  return { vertices, indices };
}

type Part = { desc: RAPIER.ColliderDesc; obstacle: boolean };
type Segment = { body: RAPIER.RigidBody; parts: Part[] };

function turned(yaw: number): RAPIER.Rotation {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}

function groundDesc(rapier: Rapier, index: number): RAPIER.ColliderDesc {
  const start = index * SEGMENT_LENGTH;
  const vertices = new Float32Array((GROUND_ROWS + 1) * 2 * 3);
  const indices = new Uint32Array(GROUND_ROWS * 6);
  for (let row = 0; row <= GROUND_ROWS; row++) {
    const z = start + (row / GROUND_ROWS) * SEGMENT_LENGTH;
    const y = rollerHeight(z);
    vertices.set([-GROUND_SPAN / 2, y, z, GROUND_SPAN / 2, y, z], row * 6);
    if (row < GROUND_ROWS) {
      const left = row * 2;
      indices.set([left, left + 2, left + 1, left + 1, left + 2, left + 3], row * 6);
    }
  }
  return rapier.ColliderDesc.trimesh(
    vertices,
    indices,
    rapier.TriMeshFlags.FIX_INTERNAL_EDGES,
  ).setFriction(0);
}

function segmentParts(rapier: Rapier, index: number, kicker: KickerShape): Part[] {
  const items = segmentItems(index);
  const solid = (desc: RAPIER.ColliderDesc): Part => ({ desc, obstacle: false });
  const obstacle = (desc: RAPIER.ColliderDesc): Part => ({
    desc: desc.setSensor(true),
    obstacle: true,
  });
  return [
    solid(groundDesc(rapier, index)),
    ...items.kickers.map((spot) =>
      solid(
        rapier.ColliderDesc.trimesh(kicker.vertices, kicker.indices)
          .setTranslation(spot.x, 0, spot.z)
          .setRotation(turned(spot.yaw))
          .setFriction(0),
      ),
    ),
    ...items.pines.map((pine) => {
      const half = PINE_COLLIDER.halfHeight * pine.scale;
      return obstacle(
        rapier.ColliderDesc.cylinder(half, PINE_COLLIDER.radius * pine.scale).setTranslation(
          pine.x,
          half + rollerHeight(pine.z),
          pine.z,
        ),
      );
    }),
    ...items.rocks.map((boulder) =>
      obstacle(
        rapier.ColliderDesc.ball(ROCK.radius * boulder.scale).setTranslation(
          boulder.x,
          ROCK.radius * boulder.scale * (1 - 2 * ROCK.sunk) + rollerHeight(boulder.z),
          boulder.z,
        ),
      ),
    ),
    ...items.poles.map((pole) =>
      obstacle(
        rapier.ColliderDesc.cuboid(
          POLE_HALF.width,
          POLE_HALF.height,
          POLE_HALF.width,
        ).setTranslation(pole.x, POLE_HALF.height + rollerHeight(pole.z), pole.z),
      ),
    ),
    ...items.rails.map((rail) => {
      const { length, width, top } = RAILS[rail.kind];
      const middle = featurePoint(rail, 0, length / 2);
      const half = (top - RAIL_SIDE_BELOW_TOP) / 2;
      return obstacle(
        rapier.ColliderDesc.cuboid(width / 2, half, length / 2)
          .setTranslation(middle.x, half + rollerHeight(middle.z), middle.z)
          .setRotation(turned(rail.yaw)),
      );
    }),
    ...items.nets.map((net) =>
      obstacle(
        rapier.ColliderDesc.cuboid(NET_HALF.thickness, NET_HALF.height, net.length / 2)
          .setTranslation(net.x, NET_HALF.height + rollerHeight(net.z), net.z)
          .setRotation(turned(net.yaw)),
      ),
    ),
  ];
}

export function createCourse(rapier: Rapier, world: RAPIER.World): Course {
  const obstacles = new Set<number>();
  const shown = new Map<number, Segment>();
  const kicker = kickerShape();
  const isMesh = (part: Part) => part.desc.shape.type === rapier.ShapeType.TriMesh;
  const build = (segment: Segment, budget: number, spread: boolean): number => {
    let built = 0;
    while (built < budget) {
      const part = segment.parts.pop();
      if (!part) break;
      const collider = world.createCollider(part.desc, segment.body);
      if (part.obstacle) obstacles.add(collider.handle);
      built += 1;
      if (spread && isMesh(part)) return budget;
    }
    return built;
  };
  const drop = (index: number, body: RAPIER.RigidBody) => {
    for (let i = 0; i < body.numColliders(); i++) obstacles.delete(body.collider(i).handle);
    world.removeRigidBody(body);
    shown.delete(index);
  };
  const start = (index: number): Segment => {
    const body = world.createRigidBody(rapier.RigidBodyDesc.fixed());
    const segment = { body, parts: segmentParts(rapier, index, kicker).reverse() };
    shown.set(index, segment);
    return segment;
  };
  return {
    obstacles,
    show(first, last, budget = Number.POSITIVE_INFINITY) {
      const spread = Number.isFinite(budget);
      for (const [index, { body }] of shown) {
        if (index >= first && index <= last) continue;
        drop(index, body);
        if (spread) return;
      }
      let left = budget;
      for (let index = first; index <= last && left > 0; index++) {
        const known = shown.get(index);
        if (!known && spread) {
          start(index);
          return;
        }
        left -= build(known ?? start(index), left, spread);
      }
    },
  };
}
