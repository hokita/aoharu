export const HOME_PATH = '/';

export type QuitStep = 'leave' | 'confirm';

export function quitStep(points: number, confirmed: boolean): QuitStep {
  return points > 0 && !confirmed ? 'confirm' : 'leave';
}
