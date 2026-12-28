export const SCENARIO_NAMES = [
  'lobby',
  'lobby-next',
  'room',
  'game',
  'event',
  'result',
  'job',
  'exam',
  'hand',
  'hand-target',
  'status',
  'stressed',
] as const;

export type ScenarioName = (typeof SCENARIO_NAMES)[number];

export function parseScenarioName(value: string | null): ScenarioName | null {
  return SCENARIO_NAMES.find((name) => name === value) ?? null;
}
