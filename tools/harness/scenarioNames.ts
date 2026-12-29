export const ROOM_SCENARIOS = [
  'lobby',
  'lobby-next',
  'room',
  'game',
  'event',
  'romance',
  'romance-watch',
  'breakup',
  'romance-stressed',
  'result',
  'result-long',
  'job',
  'exam',
  'hand',
  'hand-target',
  'status',
  'status-long',
  'stressed',
] as const;

export const EVENT_PANEL_SCENARIOS: readonly ScenarioName[] = [
  'event',
  'romance',
  'romance-watch',
  'breakup',
  'romance-stressed',
];

const SCREEN_SCENARIOS = [
  'menu',
  'ranking',
  'bird',
  'ranking-tabs',
  'ranking-snow',
  'ranking-tap-snow',
  'ranking-tap-bird',
  'friends',
  'kit',
  'kit-paper',
  'snow-title',
  'snow-run',
  'snow-run-ratio1',
  'snow-result',
  'snow-result-prompt',
  'snow-failed',
  'snow-ramp',
  'snow-air',
  'snow-spin',
  'snow-spin-safe',
  'snow-landed',
  'snow-result-tricks',
  'snow-missed',
  'snow-result-missed',
  'snow-result-board-failed',
  'snow-held-run',
  'snow-held-air',
  'snow-held-ratio1',
  'snow-held-title',
  'snow-rider-idle',
  'snow-rider-carve-right',
  'snow-rider-carve-left',
  'snow-rider-tuck',
  'snow-rider-crash',
  'snow-rider-result',
  'snow-rider-face-title',
  'snow-rider-face-result',
  'snow-rider-carve-spray',
  'snow-rider-crash-burst',
  'snow-rider-breath',
] as const;

export const SCENARIO_NAMES = [...ROOM_SCENARIOS, ...SCREEN_SCENARIOS] as const;

export type RoomScenario = (typeof ROOM_SCENARIOS)[number];
export type ScenarioName = (typeof SCENARIO_NAMES)[number];

export function parseScenarioName(value: string | null): ScenarioName | null {
  return SCENARIO_NAMES.find((name) => name === value) ?? null;
}

export function isRoomScenario(name: ScenarioName): name is RoomScenario {
  return ROOM_SCENARIOS.some((room) => room === name);
}
