import { flow, initialFlow, type SnowFlow } from '../../src/core/snow/flow';
import { initialRide, type Ride, scoreOf } from '../../src/core/snow/ride';
import { RESULT_AFTER_CRASH_MS } from '../../src/core/snow/riderPose';
import { screenFor } from '../../src/core/snow/screens';
import type { SnowSceneData } from '../../src/scenes/SnowScene';
import { BUTTON_HEIGHT } from '../../src/ui/sheet/controls';
import { snowSheetLayout } from '../../src/ui/snowSheetLayout';
import type { SlopeShot } from './SlopeShotScene';
import type { ScenarioName } from './scenarioNames';
import { HARNESS_NAME } from './scenarios';
import { HARNESS_SNOW_BOARD, rankedBoard, type SheetBoard } from './snowBoards';
import {
  AIR_SHOT_MS,
  kickerRide,
  LANDED_SHOT_MS,
  missedLandingRide,
  RAMP_SHOT_MS,
  SPIN_HOLD_MS,
  SPIN_SAFE_SHOT_MS,
  SPIN_SHOT_MS,
} from './snowRides';
import { SNOW_SEEDS, straightCrashMs } from './snowSeeds';

const SLOPE_LOAD_MS = 2500;
const CAMERA_TURN_MS = 600;

const titleFlow = flow(initialFlow(null), { type: 'loaded' });
const titleScreen = screenFor(titleFlow);
const startY = titleScreen === null ? null : snowSheetLayout(titleScreen).primaryY;
if (startY === null) throw new Error('the snow title has no start button');

export const SNOW_START_TAP = { x: 210, y: startY + BUTTON_HEIGHT / 2, afterMs: SLOPE_LOAD_MS };

const RESULT_HOLD_MS =
  straightCrashMs(SNOW_SEEDS.crashesEarly) + RESULT_AFTER_CRASH_MS + CAMERA_TURN_MS;

export const SNOW_HOLD_MS: Partial<Record<ScenarioName, number>> = {
  'snow-result': RESULT_HOLD_MS,
  'snow-result-prompt': RESULT_HOLD_MS,
};

export const SNOW_SCENE_DATA: Partial<Record<ScenarioName, SnowSceneData>> = {
  'snow-title': { seed: SNOW_SEEDS.survivesStraight },
  'snow-run': { seed: SNOW_SEEDS.survivesStraight },
  'snow-run-ratio1': { seed: SNOW_SEEDS.survivesStraight, pixelRatio: 1 },
  'snow-result': { seed: SNOW_SEEDS.crashesEarly },
  'snow-result-prompt': { seed: SNOW_SEEDS.crashesEarly },
  'snow-failed': { loadSlope: () => Promise.reject(new Error('harness: the slope chunk 404s')) },
};

const spun = (ms: number) => kickerRide(SNOW_SEEDS.jumps, ms, SPIN_HOLD_MS);
const endedAfterTrick = { ...spun(LANDED_SHOT_MS), crashed: true };
const PREVIOUS_BEST = 1580;
const missedLanding = missedLandingRide(SNOW_SEEDS.jumps);
const HELD_METRES = 860;
const HELD_AIR_METRES = 2;
const heldRun = { ...initialRide(SNOW_SEEDS.survivesStraight), z: HELD_METRES };
const heldAir = {
  ...heldRun,
  y: HELD_AIR_METRES,
  air: { vy: 0, spin: 0, armed: true, launched: true },
};

const UNRANKED: SheetBoard = { entries: HARNESS_SNOW_BOARD };

function resultOf(ride: Ride): SnowFlow {
  return { phase: 'result', ride, best: PREVIOUS_BEST, score: scoreOf(ride), newBest: false };
}

export const SLOPE_SHOTS: Partial<Record<ScenarioName, SlopeShot>> = {
  'snow-held-run': { ride: heldRun },
  'snow-held-air': { ride: heldAir },
  'snow-held-ratio1': { ride: heldRun, pixelRatio: 1 },
  'snow-held-title': { ride: titleFlow.ride, sheet: titleFlow },
  'snow-ramp': { ride: kickerRide(SNOW_SEEDS.jumps, RAMP_SHOT_MS) },
  'snow-air': { ride: kickerRide(SNOW_SEEDS.jumps, AIR_SHOT_MS) },
  'snow-spin': { ride: spun(SPIN_SHOT_MS) },
  'snow-spin-safe': { ride: spun(SPIN_SAFE_SHOT_MS) },
  'snow-landed': { ride: spun(LANDED_SHOT_MS) },
  'snow-missed': { ride: missedLanding },
  'snow-result-missed': { ride: missedLanding, sheet: resultOf(missedLanding), board: UNRANKED },
  'snow-result-tricks': {
    ride: endedAfterTrick,
    sheet: resultOf(endedAfterTrick),
    board: rankedBoard(HARNESS_NAME, scoreOf(endedAfterTrick)),
  },
  'snow-result-board-failed': {
    ride: endedAfterTrick,
    sheet: resultOf(endedAfterTrick),
    board: { status: 'ランキングを取得できませんでした' },
  },
};
