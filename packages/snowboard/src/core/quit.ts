import { homeHref } from './home.ts';

export type Page = { referrer: string; origin: string };

export type QuitStep = 'confirm' | { leaveTo: string };

export function quitStep(points: number, confirmed: boolean, page: Page): QuitStep {
  if (points > 0 && !confirmed) return 'confirm';
  return { leaveTo: homeHref(page.referrer, page.origin) };
}
