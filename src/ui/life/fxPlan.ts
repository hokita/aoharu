import type { Effects, StatKey, Tier, TurnLog } from '@aoharu/life-core';
import { stageBlossom } from '../lifeBackdrop';
import { namedStats } from '../lifeEvent';

export const MAX_LIVE_PARTICLES = 120;

export type FxCue =
  | { kind: 'dust' }
  | { kind: 'shake' }
  | { kind: 'glow'; tier: Tier }
  | { kind: 'flip'; tier: Tier }
  | { kind: 'burst'; tier: Tier }
  | { kind: 'deltaChip'; stat: StatKey; amount: number; slot: number }
  | { kind: 'stageWipe'; stage: number };

export type CeremonyCue = { kind: 'podium' } | { kind: 'confetti' } | { kind: 'pop' };

export type AmbientCue = { kind: 'ambient'; tint: number };

export interface FxContext {
  tier: Tier | null;
  mine: boolean;
  reducedMotion: boolean;
}

const BURSTING_TIERS: readonly Tier[] = ['great', 'terrible'];

export function fxPlan(log: TurnLog, { tier, mine, reducedMotion }: FxContext): FxCue[] {
  const still: FxCue[] = log.event !== null && tier !== null ? [{ kind: 'glow', tier }] : [];
  if (reducedMotion) return still;
  const cues: FxCue[] = [{ kind: 'dust' }, ...still];
  if (log.advancedFrom !== null) cues.push({ kind: 'stageWipe', stage: log.advancedFrom + 1 });
  if (log.event === null || tier === null) return cues;
  if (tier === 'terrible') cues.push({ kind: 'shake' });
  cues.push({ kind: 'flip', tier });
  if (BURSTING_TIERS.includes(tier)) cues.push({ kind: 'burst', tier });
  if (mine) cues.push(...deltaChips(log.event.effects));
  return cues;
}

function deltaChips(effects: Effects): FxCue[] {
  return namedStats(effects).flatMap((stat, slot) => {
    const amount = effects[stat] ?? 0;
    return amount === 0 ? [] : [{ kind: 'deltaChip', stat, amount, slot } as const];
  });
}

export type FxMoment = 'impact' | 'landing' | 'reveal' | 'advance';

export function fxMoment(cue: FxCue): FxMoment {
  if (cue.kind === 'dust') return 'impact';
  if (cue.kind === 'stageWipe') return 'advance';
  return cue.kind === 'deltaChip' ? 'reveal' : 'landing';
}

export function ceremonyPlan({
  winner,
  reducedMotion,
}: {
  winner: boolean;
  reducedMotion: boolean;
}): CeremonyCue[] {
  if (!winner) return reducedMotion ? [] : [{ kind: 'pop' }];
  return reducedMotion ? [{ kind: 'podium' }] : [{ kind: 'podium' }, { kind: 'confetti' }];
}

export function ambientPlan(stage: number, reducedMotion: boolean): AmbientCue | null {
  const tint = stageBlossom(stage);
  if (reducedMotion || tint === null) return null;
  return { kind: 'ambient', tint };
}

export function particleBudget(active: number, requested: number): number {
  return Math.max(0, Math.min(requested, MAX_LIVE_PARTICLES - active));
}
