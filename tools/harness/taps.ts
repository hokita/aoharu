import type { ScenarioName } from './scenarioNames';

export interface Tap {
  x: number;
  y: number;
}

const CARDS_BUTTON: Tap = { x: 270, y: 824 };
const SECOND_CARD_USE: Tap = { x: 315, y: 416 };

export const SCENARIO_TAPS: Partial<Record<ScenarioName, Tap[]>> = {
  hand: [CARDS_BUTTON],
  'hand-target': [CARDS_BUTTON, SECOND_CARD_USE],
};
