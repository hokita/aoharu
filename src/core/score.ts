export interface ScoreState {
  value: number;
}

export function createScore(): ScoreState {
  return { value: 0 };
}

export function increment(state: ScoreState, n: number): ScoreState {
  return { value: state.value + n };
}
