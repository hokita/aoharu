import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  featurePoint,
  groundHeight,
  KICKER,
  rollerHeight,
  segmentItems,
  segmentWindow,
} from '../../core/course.ts';
import { controlStep, type Game, observeStep, startGame } from '../../core/game.ts';
import type { InputFrame } from '../../core/input.ts';
import { KICKER_HALF_FOOTPRINT, rampHeight } from '../../core/kickerShape.ts';
import { SLOPE_GRAVITY, type Vec3 } from '../../core/ride.ts';
import { centreHeading, centreX } from '../../core/terrain.ts';
import { applyCommand, courseWindow, createCourse, createRider, observe } from '../world.ts';

const STEP = 1 / 60;
const DEGREES = Math.PI / 180;
const idle: InputFrame = {
  keys: new Set(),
  stick: null,
  lift: null,
  jumpHeld: false,
  brakeHeld: false,
};

beforeAll(async () => {
  await RAPIER.init();
});

function setup(at: Vec3, heading: number, speed: number) {
  const world = new RAPIER.World(SLOPE_GRAVITY);
  world.timestep = STEP;
  const course = createCourse(RAPIER, world);
  course.show(-1, 8);
  const rider = createRider(RAPIER, world, at);
  const velocity = { x: Math.sin(heading) * speed, y: 0, z: Math.cos(heading) * speed };
  rider.body.setLinvel(velocity, true);
  const started = controlStep(startGame(), idle, true, STEP).game;
  const game: Game = { ...started, ride: { position: at, velocity, heading, air: false } };
  return { world, course, rider, game };
}

function ride(
  setupState: ReturnType<typeof setup>,
  seconds: number,
  input: (game: Game) => InputFrame = () => idle,
) {
  const { world, course, rider } = setupState;
  let game = setupState.game;
  const phases = new Set<string>();
  let peak = 0;
  for (let t = 0; t < seconds; t += STEP) {
    const control = controlStep(game, input(game), false, STEP);
    applyCommand(rider, control.command);
    world.step();
    game = observeStep(control.game, observe(RAPIER, world, rider, course.obstacles), STEP);
    phases.add(game.run.phase);
    peak = Math.max(peak, game.ride.position.y);
  }
  return { game, phases, peak };
}

const kicker = segmentItems(4).kickers[0] ?? { x: 0, z: 0, yaw: 0 };
const kickerStart = (across: number, along: number): Vec3 => ({
  ...featurePoint(kicker, across, along),
  y: 0,
});
const pine = segmentItems(1).pines[0] ?? { x: 0, z: 0, scale: 1, yaw: 0 };
const boulder = [1, 2, 3, 4, 5]
  .flatMap((index) =>
    segmentItems(index).rocks.map((rock) => ({ rock, pines: segmentItems(index).pines })),
  )
  .find(({ rock, pines }) =>
    pines.every(
      (tree) => Math.abs(tree.x - rock.x) > 2.5 || tree.z > rock.z + 1 || tree.z < rock.z - 5,
    ),
  )?.rock ?? { x: 0, z: 0, scale: 1, yaw: 0 };

describe('the rider on the Rapier course', () => {
  it('rides down the slope on the snow, gathering speed', () => {
    const { game, phases } = ride(setup({ x: 0, y: 0, z: 0 }, 0, 4), 3);
    expect([...phases]).toEqual(['riding']);
    expect(game.ride.position.z).toBeGreaterThan(14);
    expect(game.ride.position.y).toBeCloseTo(0, 1);
  });

  it('stands on ground that matches groundHeight over the rollers, the kickers and both sides', () => {
    const { world } = setup({ x: 0, y: 0, z: 0 }, 0, 0);
    world.step();
    for (let z = 40; z < 340; z += 0.7) {
      for (const across of [-20, -3, 0, 4, 15]) {
        const x = centreX(z) + across;
        const hit = world.castRay(
          new RAPIER.Ray({ x, y: 5, z }, { x: 0, y: -1, z: 0 }),
          10,
          true,
          RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
        );
        expect(hit, `${x}, ${z}`).not.toBeNull();
        expect(5 - (hit?.timeOfImpact ?? 0)).toBeCloseTo(groundHeight(x, z), 1);
      }
    }
  });

  it('stands every tree on the rolling snow rather than on a flat plane', () => {
    const { course, world } = setup({ x: 0, y: 0, z: 0 }, 0, 0);
    const centres = [...course.obstacles].map((handle) => world.getCollider(handle).translation());
    const pines = [3, 4, 5, 6].flatMap((i) => segmentItems(i).pines);
    const rolling = pines.filter((pine) => Math.abs(rollerHeight(pine.z)) > 0.1);
    expect(rolling.length).toBeGreaterThan(5);
    const standing = rolling.map((pine) => {
      const centre = centres.find(
        (c) => Math.abs(c.x - pine.x) < 1e-4 && Math.abs(c.z - pine.z) < 1e-4,
      );
      return ((centre?.y ?? Number.NaN) - rollerHeight(pine.z)) / pine.scale;
    });
    for (const height of standing) expect(height).toBeCloseTo(standing[0] ?? 0, 4);
  });

  it('sizes each net collider to its section, so the netting has no gaps on the bends', () => {
    const { course, world } = setup({ x: 0, y: 0, z: 0 }, 0, 0);
    const colliders = [...course.obstacles].map((handle) => world.getCollider(handle));
    const nets = [3, 4, 5, 6].flatMap((i) => segmentItems(i).nets);
    expect(nets.some((net) => net.length > 4.01)).toBe(true);
    for (const net of nets) {
      const collider = colliders.find(
        (c) =>
          Math.abs(c.translation().x - net.x) < 1e-4 && Math.abs(c.translation().z - net.z) < 1e-4,
      );
      expect(collider?.halfExtents().z).toBeCloseTo(net.length / 2, 5);
    }
  });

  it('rides along the rolling piste without taking off or falling', () => {
    const zs = Array.from({ length: 240 }, (_, i) => 60 + i);
    const crest = zs.reduce((best, z) => (rollerHeight(z) > rollerHeight(best) ? z : best));
    const z = crest - 12;
    const start = { x: centreX(z), y: rollerHeight(z), z };
    const { game, phases } = ride(setup(start, centreHeading(z), 14), 1.6);
    expect([...phases]).toEqual(['riding']);
    expect(game.ride.air).toBe(false);
    const { x, y, z: end } = game.ride.position;
    expect(y).toBeCloseTo(groundHeight(x, end), 1);
  });

  it('climbs a kicker, takes off at its lip and lands', () => {
    const start = kickerStart(0, -3);
    const { game, phases, peak } = ride(setup(start, kicker.yaw, 10), 3);
    expect(phases.has('air')).toBe(true);
    expect(phases.has('landed')).toBe(true);
    expect(phases.has('fallen')).toBe(false);
    expect(peak).toBeGreaterThan(KICKER.height + 0.3);
    expect(game.ride.position.z).toBeGreaterThan(featurePoint(kicker, 0, KICKER.length).z + 5);
  });

  function flipOffKicker(tuck: InputFrame, early: boolean) {
    const state = setup(kickerStart(0, -3), kicker.yaw, 14);
    let game = state.game;
    let trick = game.trick;
    for (let t = 0; t < 4; t += STEP) {
      const unfinished = Math.abs(game.flip.angle) < 290 * (Math.PI / 180);
      const tucking = (game.ride.air || (early && t < 0.6)) && unfinished;
      const control = controlStep(game, tucking ? tuck : idle, false, STEP);
      applyCommand(state.rider, control.command);
      state.world.step();
      game = observeStep(
        control.game,
        observe(RAPIER, state.world, state.rider, state.course.obstacles),
        STEP,
      );
      trick = trick ?? game.trick;
    }
    return { game, trick };
  }

  it('lands a back flip off a kicker at riding speed', () => {
    const { game, trick } = flipOffKicker({ ...idle, keys: new Set(['ArrowDown']) }, false);
    expect(trick).toMatchObject({ flip: 'back', flips: 1 });
    expect(game.run.phase).toBe('riding');
  });

  it('flips from a short diagonal stick push held from before the lip', () => {
    const { trick } = flipOffKicker({ ...idle, stick: 0.3, lift: -0.4 }, true);
    expect(trick).toMatchObject({ flip: 'back', flips: 1 });
  });

  const box = segmentItems(3).rails[0] ?? { kind: 'box' as const, x: 0, z: 0, yaw: 0 };

  it('presses, butters a 180 on the snow and rides away switch', () => {
    const z = 30;
    const start = { x: centreX(z), y: 0, z };
    const keys = (...codes: string[]): InputFrame => ({ ...idle, keys: new Set(codes) });
    let turned = false;
    let paid: Game['trick'] = null;
    const result = ride(setup(start, centreHeading(z), 8), 2.5, (game) => {
      paid = paid ?? game.trick;
      turned = turned || Math.abs(game.spin.angle) > 160 * DEGREES;
      if (turned) return idle;
      return game.press.end ? keys('ArrowUp', 'ArrowRight') : keys('ArrowUp');
    });
    expect(result.phases).not.toContain('fallen');
    expect(Math.cos(result.game.spin.angle)).toBeLessThan(-0.95);
    expect(paid).toMatchObject({ switchStance: true, press: { end: 'nose', halfTurns: 1 } });
  });

  it('grinds a box from an ollie, rides off the end and lands', () => {
    const start = { ...featurePoint(box, 0, -4), y: 0 };
    const state = setup(start, box.yaw, 7);
    let game = state.game;
    const phases = new Set<string>();
    let trick = game.trick;
    for (let t = 0; t < 3; t += STEP) {
      const charging = t < 0.25;
      const balance = game.grind ? -Math.sign(game.grind.balance) * 0.9 : null;
      const frame: InputFrame = charging
        ? { ...idle, keys: new Set(['Space']) }
        : { ...idle, stick: balance };
      const control = controlStep(game, frame, false, STEP);
      applyCommand(state.rider, control.command);
      state.world.step();
      game = observeStep(
        control.game,
        observe(RAPIER, state.world, state.rider, state.course.obstacles),
        STEP,
      );
      phases.add(game.run.phase);
      trick = trick ?? game.trick;
    }
    expect(phases).toContain('grind');
    expect(phases).not.toContain('fallen');
    expect(trick).toMatchObject({ grind: { kind: 'box' } });
  });

  it('slips off a box when pushed off balance, clears its side and lands sketchy', () => {
    for (const [speed, push] of [
      [5, 1],
      [7, -1],
      [9, 1],
    ] as const) {
      const start = { ...featurePoint(box, 0, -4), y: 0 };
      const { phases } = ride(setup(start, box.yaw, speed), 3, (game) => {
        if (game.grind) return { ...idle, stick: push };
        return game.run.time < 0.25 ? { ...idle, keys: new Set(['Space']) } : idle;
      });
      expect(phases).toContain('grind');
      expect(phases).toContain('wobble');
      expect(phases).not.toContain('fallen');
    }
  });

  it('falls when riding into the side of a box on the snow', () => {
    const start = { ...featurePoint(box, -1.5, 2), y: 0 };
    const { phases } = ride(setup(start, box.yaw + Math.PI / 2, 6), 1);
    expect(phases).toContain('fallen');
  });

  it('rides over a kicker side bank instead of being flung off it', () => {
    const along = KICKER.length * 0.8;
    const start = kickerStart(-KICKER_HALF_FOOTPRINT - 1, along);
    const { peak } = ride(setup(start, kicker.yaw + Math.PI / 2, 10), 2);
    expect(peak).toBeGreaterThan(rampHeight(along) - 0.05);
    expect(peak).toBeLessThan(rampHeight(along) + 0.6);
  });

  it('falls when riding into a boulder, and rides on past its side', () => {
    const start = { x: boulder.x, y: 0, z: boulder.z - 4 };
    expect(ride(setup(start, 0, 8), 0.9).phases.has('fallen')).toBe(true);
    const beside = { ...start, x: boulder.x + (boulder.x > 0 ? -2.5 : 2.5) };
    expect(ride(setup(beside, 0, 8), 0.9).phases.has('fallen')).toBe(false);
  });

  it('falls when riding into a pine', () => {
    const start = { x: pine.x, y: 0, z: pine.z - 4 };
    const { phases } = ride(setup(start, 0, 8), 1.5);
    expect(phases.has('fallen')).toBe(true);
  });
});

function triangleMeshes(world: RAPIER.World): number {
  let count = 0;
  world.colliders.forEach((collider) => {
    if (collider.shapeType() === RAPIER.ShapeType.TriMesh) count += 1;
  });
  return count;
}

function shownCourse(first: number, last: number) {
  const world = new RAPIER.World(SLOPE_GRAVITY);
  const course = createCourse(RAPIER, world);
  course.show(first, last);
  return { world, course };
}

describe('the course window', () => {
  it('builds a segment that enters the window a few colliders at a time', () => {
    const { world, course } = shownCourse(0, 0);
    const before = world.colliders.len();
    course.show(0, 1, 4);
    expect(world.colliders.len()).toBe(before);
    let shown = world.colliders.len();
    for (let call = 0; call < 100; call++) {
      course.show(0, 1, 4);
      const added = world.colliders.len() - shown;
      expect(added).toBeLessThanOrEqual(4);
      shown += added;
    }
    const whole = shownCourse(0, 1);
    expect(world.colliders.len()).toBe(whole.world.colliders.len());
    expect(course.obstacles.size).toBe(whole.course.obstacles.size);
  });

  it('creates at most one triangle mesh a step, since each costs as much as the rest of the step', () => {
    const { world, course } = shownCourse(0, 0);
    let meshes = triangleMeshes(world);
    for (let call = 0; call < 100; call++) {
      course.show(0, 3, 6);
      const now = triangleMeshes(world);
      expect(now - meshes).toBeLessThanOrEqual(1);
      meshes = now;
    }
    expect(meshes).toBe(triangleMeshes(shownCourse(0, 3).world));
  });

  it('removes a segment that left the window in a step of its own', () => {
    const { world, course } = shownCourse(0, 1);
    course.show(1, 2, 6);
    expect(world.colliders.len()).toBe(shownCourse(1, 1).world.colliders.len());
  });

  it('drops a half-built segment that leaves the window', () => {
    const { world, course } = shownCourse(0, 0);
    course.show(0, 1, 4);
    course.show(5, 5);
    const whole = shownCourse(5, 5);
    expect(world.colliders.len()).toBe(whole.world.colliders.len());
    expect(course.obstacles.size).toBe(whole.course.obstacles.size);
  });
});

describe('courseWindow', () => {
  const riding = (z: number): Game => {
    const game = startGame();
    return { ...game, ride: { ...game.ride, position: { x: 0, y: 0, z } } };
  };

  it('keeps the window around the rider and builds a few colliders a step', () => {
    const window = courseWindow(riding(500));
    expect(window).toMatchObject(segmentWindow(500));
    expect(window.budget).toBeLessThan(10);
  });

  it('builds the whole window around a respawn point in the step that places the rider', () => {
    const respawning = { ...riding(500), respawn: { x: 0, y: 0, z: 0 } };
    expect(courseWindow(respawning)).toEqual({
      ...segmentWindow(0),
      budget: Number.POSITIVE_INFINITY,
    });
  });
});
