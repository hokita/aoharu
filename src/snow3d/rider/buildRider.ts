import {
  Bone,
  type BufferGeometry,
  CircleGeometry,
  Color,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Shape,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  type Texture,
  Uint16BufferAttribute,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { breathPuffs } from '../../core/snow/ambient';
import type { PoseTarget } from '../../core/snow/poseTarget';
import { BOARD_LENGTH, type BoneName, RIDER_BONES } from '../../core/snow/riderBones';
import { TRAIL_START } from '../../core/snow/trail';
import { createBreath, placeBreath } from '../effects';
import { applyPose, type PoseClock, type RiderRig } from './applyPose';
import { HEAD_R, HEAD_SCALE, HEAD_Y, RIDER_PARTS, type RiderPalette } from './parts';

export interface RiderView extends RiderRig {
  group: Group;
  apply(pose: PoseTarget, clock: PoseClock): void;
  dropShadow(under: { drop: number; scale: number }): void;
  showBlob(visible: boolean): void;
  castShadows(on: boolean): void;
  litMeshes: readonly Mesh[];
  dispose(): void;
  triangles: number;
}

const BOARD_WIDTH = 0.3;
const BOARD_THICKNESS = 0.035;
const FACE_WIDTH = 1.35;
const FACE_HEIGHT = 1.15;
const SHADOW_INK = 0x1f2d4d;
const SHADOW_OPACITY = 0.16;
const SHADOW_REST_Y = 0.012;
const SHADOW_WIDTH = 0.7;
const SHADOW_LENGTH = 1.6;
const MOUTH: [number, number, number] = [HEAD_R * 0.9, HEAD_Y - 0.11, 0];

function buildSkeleton(): (name: BoneName) => Bone {
  const bones = new Map<BoneName, Bone>();
  const bone = (name: BoneName) => {
    const found = bones.get(name);
    if (found === undefined) throw new Error(`rider bone ${name} is not built yet`);
    return found;
  };
  for (const spec of RIDER_BONES) {
    const created = new Bone();
    created.name = spec.name;
    created.position.set(...spec.offset);
    bones.set(spec.name, created);
    if (spec.parent !== null) bone(spec.parent).add(created);
  }
  return bone;
}

function skinnedPart(geometry: BufferGeometry, boneIndex: number, color: Color): BufferGeometry {
  const flat = geometry.index === null ? geometry : geometry.toNonIndexed();
  flat.deleteAttribute('uv');
  const count = flat.getAttribute('position').count;
  const repeat = (values: number[]) => Array.from({ length: count }, () => values).flat();
  flat.setAttribute('color', new Float32BufferAttribute(repeat([color.r, color.g, color.b]), 3));
  flat.setAttribute('skinIndex', new Uint16BufferAttribute(repeat([boneIndex, 0, 0, 0]), 4));
  flat.setAttribute('skinWeight', new Float32BufferAttribute(repeat([1, 0, 0, 0]), 4));
  return flat;
}

function buildBody(bone: (name: BoneName) => Bone, palette: RiderPalette): SkinnedMesh {
  const order = RIDER_BONES.map((spec) => bone(spec.name));
  bone('root').updateMatrixWorld(true);
  const parts = RIDER_PARTS.map((part) => {
    const geometry = part.shape().applyMatrix4(part.at).applyMatrix4(bone(part.bone).matrixWorld);
    return skinnedPart(geometry, order.indexOf(bone(part.bone)), new Color(palette[part.color]));
  });
  const geometry = mergeGeometries(parts);
  geometry.computeVertexNormals();
  const body = new SkinnedMesh(
    geometry,
    new MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  );
  body.name = 'body';
  body.add(bone('root'));
  body.bind(new Skeleton(order));
  body.frustumCulled = false;
  return body;
}

function buildFace(map: Texture): Mesh {
  const geometry = new SphereGeometry(
    HEAD_R + 0.0015,
    14,
    10,
    Math.PI - FACE_WIDTH / 2,
    FACE_WIDTH,
    Math.PI / 2 - FACE_HEIGHT / 2 + 0.05,
    FACE_HEIGHT,
  );
  const face = new Mesh(
    geometry,
    new MeshLambertMaterial({ map, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  face.name = 'face';
  face.position.set(0, HEAD_Y, 0);
  face.scale.set(...HEAD_SCALE);
  return face;
}

function boardShape(): Shape {
  const half = BOARD_WIDTH / 2;
  const straight = BOARD_LENGTH / 2 - half;
  const shape = new Shape();
  shape.moveTo(-half, -straight);
  shape.absarc(0, -straight, half, Math.PI, 0, false);
  shape.lineTo(half, straight);
  shape.absarc(0, straight, half, 0, Math.PI, false);
  shape.closePath();
  return shape;
}

function buildBoard(map: Texture): Mesh {
  const geometry = new ExtrudeGeometry(boardShape(), {
    depth: BOARD_THICKNESS,
    bevelEnabled: false,
    curveSegments: 8,
  });
  const uv = geometry.getAttribute('uv');
  const position = geometry.getAttribute('position');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, position.getX(i) / BOARD_WIDTH + 0.5, position.getY(i) / BOARD_LENGTH + 0.5);
  }
  geometry.rotateX(-Math.PI / 2);
  const board = new Mesh(geometry, new MeshLambertMaterial({ map }));
  board.name = 'board';
  return board;
}

function buildShadow(): Mesh {
  const material = new MeshBasicMaterial({
    color: SHADOW_INK,
    transparent: true,
    opacity: SHADOW_OPACITY,
    depthWrite: false,
  });
  const shadow = new Mesh(new CircleGeometry(0.55, 16).rotateX(-Math.PI / 2), material);
  shadow.name = 'shadow';
  shadow.position.y = SHADOW_REST_Y;
  shadow.scale.set(SHADOW_WIDTH, 1, SHADOW_LENGTH);
  return shadow;
}

const trianglesOf = (geometry: BufferGeometry) =>
  (geometry.index ?? geometry.getAttribute('position')).count / 3;

export function buildRider(
  palette: RiderPalette,
  maps: { face: Texture; board: Texture },
): RiderView {
  const bone = buildSkeleton();
  const body = buildBody(bone, palette);
  const face = buildFace(maps.face);
  bone('head').add(face);
  const breath = createBreath();
  breath.name = 'breath';
  breath.position.set(...MOUTH);
  bone('head').add(breath);
  const board = buildBoard(maps.board);
  bone('root').add(board);
  const group = new Group();
  const shadow = buildShadow();
  group.add(shadow, body);
  const rig: RiderRig = { bone, board };
  let trail = TRAIL_START;
  return {
    ...rig,
    group,
    apply(pose, clock) {
      trail = applyPose(rig, pose, clock, trail);
      placeBreath(breath, breathPuffs(clock.tMs, pose.gogglesUp && !clock.still));
    },
    dropShadow({ drop, scale }) {
      shadow.position.y = SHADOW_REST_Y - drop;
      shadow.scale.set(SHADOW_WIDTH * scale, 1, SHADOW_LENGTH * scale);
    },
    showBlob(visible) {
      shadow.visible = visible;
    },
    castShadows(on) {
      body.castShadow = on;
      board.castShadow = on;
    },
    litMeshes: [body, board],
    dispose() {
      maps.face.dispose();
      maps.board.dispose();
      body.skeleton.dispose();
    },
    triangles: [body, face, board].reduce((sum, mesh) => sum + trianglesOf(mesh.geometry), 0),
  };
}
