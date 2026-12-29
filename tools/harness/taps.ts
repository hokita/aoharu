import {
  BUTTON_ROW_Y,
  CARDS_BUTTON_X,
  HUD_SHEET_TOP,
  STATUS_AREA_BOTTOM,
} from '../../src/ui/life/layout';
import { LOBBY_LAYOUT } from '../../src/ui/life/lobbyLayout';
import type { ScenarioName } from './scenarioNames';
import { SNOW_START_TAP } from './snowScenarios';

export interface Tap {
  x: number;
  y: number;
  wheel?: number;
  afterMs?: number;
}

const CARDS_BUTTON: Tap = { x: CARDS_BUTTON_X, y: BUTTON_ROW_Y };
const SECOND_CARD_USE: Tap = { x: 315, y: 416 };
const STAT_CARD: Tap = { x: 210, y: (HUD_SHEET_TOP + STATUS_AREA_BOTTOM) / 2 };
const LOBBY_OPEN_TAB: Tap = { x: 330, y: LOBBY_LAYOUT.tabsY + LOBBY_LAYOUT.tabsHeight / 2 };
const RANKING_SHOWN_MS = 800;
const RANKING_TABS_Y = 500;
const FIRST_RANKING_TAB: Tap = { x: 50, y: RANKING_TABS_Y, afterMs: RANKING_SHOWN_MS };
const SECOND_RANKING_TAB: Tap = { x: 137, y: RANKING_TABS_Y, afterMs: RANKING_SHOWN_MS };
const LOBBY_SCROLL_DOWN: Tap = { x: 210, y: LOBBY_LAYOUT.listTop + 100, wheel: 1 };

export const SCENARIO_TAPS: Partial<Record<ScenarioName, Tap[]>> = {
  hand: [CARDS_BUTTON],
  'hand-target': [CARDS_BUTTON, SECOND_CARD_USE],
  'lobby-next': [LOBBY_OPEN_TAB, LOBBY_SCROLL_DOWN, LOBBY_SCROLL_DOWN, LOBBY_SCROLL_DOWN],
  status: [STAT_CARD],
  'status-long': [STAT_CARD],
  'snow-run': [SNOW_START_TAP],
  'snow-run-ratio1': [SNOW_START_TAP],
  'snow-result': [SNOW_START_TAP],
  'snow-result-prompt': [SNOW_START_TAP],
  'ranking-tap-snow': [SECOND_RANKING_TAB],
  'ranking-tap-bird': [FIRST_RANKING_TAB],
};
