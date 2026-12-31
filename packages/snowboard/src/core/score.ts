import { LANDING } from './landing.ts';
import { isTouchdown, type Phase } from './run.ts';

export type Score = { banked: number; chain: number };

export type Moment = { from: Phase; to: Phase; edge: number; skid: boolean; speed: number };

export const SCORE = {
  perCarvedMetre: 1,
  perAirSecond: 100,
  cleanLanding: 200,
  minCarveEdge: 0.2,
};

export function startScore(): Score {
  return { banked: 0, chain: 0 };
}

const carving = (m: Moment) => !m.skid && Math.abs(m.edge) >= SCORE.minCarveEdge;

function earned(m: Moment, dt: number): number {
  if (m.from === 'air' && m.to === 'landed') return SCORE.cleanLanding;
  if (m.from === 'air' && m.to === 'wobble') return SCORE.cleanLanding * LANDING.sketchyPay;
  if (m.to === 'air') return SCORE.perAirSecond * dt;
  if ((m.to === 'riding' || isTouchdown(m.to)) && carving(m)) {
    return SCORE.perCarvedMetre * m.speed * dt;
  }
  return 0;
}

export function scoreStep(score: Score, m: Moment, dt: number): Score {
  if (m.to === 'fallen') return { banked: score.banked, chain: 0 };
  const chain = score.chain + earned(m, dt);
  if (m.to === 'riding' && !carving(m)) return { banked: score.banked + chain, chain: 0 };
  return { banked: score.banked, chain };
}

export function scoreTotal(score: Score): number {
  return Math.round(score.banked + score.chain);
}
