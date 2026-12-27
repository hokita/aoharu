import { WIDTH } from '../../src/gameConfig';
import { CARD_X, CARD_Y } from '../../src/ui/life/layout';
import { PAGER_Y } from '../../src/ui/life/lobbyLayout';
import type { ScenarioName } from './scenarioNames';

export interface Tap {
  x: number;
  y: number;
}

const CARDS_BUTTON: Tap = { x: 270, y: 824 };
const SECOND_CARD_USE: Tap = { x: 315, y: 416 };
const STAT_CARD: Tap = { x: CARD_X, y: CARD_Y };
const LOBBY_NEXT_PAGE: Tap = { x: WIDTH / 2 + 104, y: PAGER_Y };

export const SCENARIO_TAPS: Partial<Record<ScenarioName, Tap[]>> = {
  hand: [CARDS_BUTTON],
  'hand-target': [CARDS_BUTTON, SECOND_CARD_USE],
  'lobby-next': [LOBBY_NEXT_PAGE],
  status: [STAT_CARD],
};
