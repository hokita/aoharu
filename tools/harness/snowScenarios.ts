import { flow, initialFlow } from '../../src/core/snow/flow';
import { scoreOf } from '../../src/core/snow/ride';
import { RESULT_AFTER_CRASH_MS } from '../../src/core/snow/riderPose';
import { screenFor } from '../../src/core/snow/screens';
import type { SnowSceneData } from '../../src/scenes/SnowScene';
import { BUTTON_HEIGHT } from '../../src/ui/sheet/controls';
import { snowSheetLayout } from '../../src/ui/snowSheetLayout';
import type { SlopeShot } from './SlopeShotScene';
import type { ScenarioName } from './scenarioNames';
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

const titleScreen = screenFor(flow(initialFlow(null), { type: 'loaded' }));
const startY = titleScreen === null ? null : snowSheetLayout(titleScreen).primaryY;
if (startY === null) throw new Error('the snow title has no start button');

export const SNOW_START_TAP = { x: 210, y: startY + BUTTON_HEIGHT / 2, afterMs: SLOPE_LOAD_MS };

export const SNOW_HOLD_MS: Partial<Record<ScenarioName, number>> = {
  'snow-result': straightCrashMs(SNOW_SEEDS.crashesEarly) + RESULT_AFTER_CRASH_MS + CAMERA_TURN_MS,
};

export const SNOW_SCENE_DATA: Partial<Record<ScenarioName, SnowSceneData>> = {
  'snow-title': { seed: SNOW_SEEDS.survivesStraight },
  'snow-run': { seed: SNOW_SEEDS.survivesStraight },
  'snow-run-ratio1': { seed: SNOW_SEEDS.survivesStraight, pixelRatio: 1 },
  'snow-result': { seed: SNOW_SEEDS.crashesEarly },
  'snow-failed': { loadSlope: () => Promise.reject(new Error('harness: the slope chunk 404s')) },
};

const spun = (ms: number) => kickerRide(SNOW_SEEDS.jumps, ms, SPIN_HOLD_MS);
const endedAfterTrick = { ...spun(LANDED_SHOT_MS), crashed: true };
const PREVIOUS_BEST = 1580;
const missedLanding = missedLandingRide(SNOW_SEEDS.jumps);

export const SLOPE_SHOTS: Partial<Record<ScenarioName, SlopeShot>> = {
  'snow-ramp': { ride: kickerRide(SNOW_SEEDS.jumps, RAMP_SHOT_MS) },
  'snow-air': { ride: kickerRide(SNOW_SEEDS.jumps, AIR_SHOT_MS) },
  'snow-spin': { ride: spun(SPIN_SHOT_MS) },
  'snow-spin-safe': { ride: spun(SPIN_SAFE_SHOT_MS) },
  'snow-landed': { ride: spun(LANDED_SHOT_MS) },
  'snow-missed': { ride: missedLanding },
  'snow-result-missed': {
    ride: missedLanding,
    sheet: {
      phase: 'result',
      ride: missedLanding,
      best: PREVIOUS_BEST,
      score: scoreOf(missedLanding),
      newBest: false,
    },
  },
  'snow-result-tricks': {
    ride: endedAfterTrick,
    sheet: {
      phase: 'result',
      ride: endedAfterTrick,
      best: PREVIOUS_BEST,
      score: scoreOf(endedAfterTrick),
      newBest: false,
    },
  },
};
