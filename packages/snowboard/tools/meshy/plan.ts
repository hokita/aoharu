export const CREDIT_CAP = 200;

export const CLIPS = ['stance', 'carve_left', 'carve_right', 'jump', 'landing', 'fall'] as const;

export type Clip = (typeof CLIPS)[number];

export type Step =
  | { kind: 'character' }
  | { kind: 'board' }
  | { kind: 'rig-check' }
  | { kind: 'rig' }
  | { kind: 'motion'; clip: Clip }
  | { kind: 'animate'; clip: Clip };

const PRICES: Record<Step['kind'], number> = {
  character: 30,
  board: 30,
  'rig-check': 1,
  rig: 5,
  motion: 10,
  animate: 3,
};

export function stepCost(step: Step): number {
  return PRICES[step.kind];
}

export const PLAN: Step[] = [
  { kind: 'character' },
  { kind: 'rig-check' },
  { kind: 'rig' },
  ...CLIPS.map((clip): Step => ({ kind: 'motion', clip })),
  ...CLIPS.map((clip): Step => ({ kind: 'animate', clip })),
  { kind: 'board' },
];

export function plannedCredits(plan: Step[]): number {
  return plan.reduce((total, step) => total + stepCost(step), 0);
}

export function capProblem(spent: number, cost: number): string | null {
  const total = spent + cost;
  if (total <= CREDIT_CAP) return null;
  return `this call costs ${cost} credits: ${spent} spent + ${cost} = ${total}, over the ${CREDIT_CAP} cap`;
}
