export type Budget = 'build' | 'head';

export const BUDGETS: Record<Budget, number> = { build: 200, head: 60 };

export function budgetOf(stepName: string): Budget {
  return stepName === 'head' || stepName === 'head-2' ? 'head' : 'build';
}

export const CLIPS = ['stance', 'carve_left', 'carve_right', 'jump', 'landing', 'fall'] as const;

export type Clip = (typeof CLIPS)[number];

export type Step =
  | { kind: 'character' }
  | { kind: 'board' }
  | { kind: 'head' }
  | { kind: 'head-2' }
  | { kind: 'rig-check' }
  | { kind: 'rig' }
  | { kind: 'motion'; clip: Clip }
  | { kind: 'animate'; clip: Clip };

const PRICES: Record<Step['kind'], number> = {
  character: 30,
  board: 30,
  head: 30,
  'head-2': 30,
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

export function capProblem(spent: number, cost: number, budget: Budget): string | null {
  const total = spent + cost;
  const cap = BUDGETS[budget];
  if (total <= cap) return null;
  return `this call costs ${cost} credits: ${spent} spent + ${cost} = ${total}, over the ${cap} ${budget} cap`;
}
