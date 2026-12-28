import { CARD_X, CARD_Y } from '../../src/ui/life/layout';
import { LOBBY_LAYOUT } from '../../src/ui/life/lobbyLayout';
import type { ScenarioName } from './scenarioNames';

export interface Tap {
  x: number;
  y: number;
  wheel?: number;
}

const CARDS_BUTTON: Tap = { x: 270, y: 824 };
const SECOND_CARD_USE: Tap = { x: 315, y: 416 };
const STAT_CARD: Tap = { x: CARD_X, y: CARD_Y };
const LOBBY_OPEN_TAB: Tap = { x: 330, y: LOBBY_LAYOUT.tabsY + LOBBY_LAYOUT.tabsHeight / 2 };
const LOBBY_SCROLL_DOWN: Tap = { x: 210, y: LOBBY_LAYOUT.listTop + 100, wheel: 1 };

export const SCENARIO_TAPS: Partial<Record<ScenarioName, Tap[]>> = {
  hand: [CARDS_BUTTON],
  'hand-target': [CARDS_BUTTON, SECOND_CARD_USE],
  'lobby-next': [LOBBY_OPEN_TAB, LOBBY_SCROLL_DOWN, LOBBY_SCROLL_DOWN, LOBBY_SCROLL_DOWN],
  status: [STAT_CARD],
  'status-long': [STAT_CARD],
};
