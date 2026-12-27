import { STAT_KEYS, type StatKey, type Tier, type TurnLog } from '@aoharu/life-core';

export const MAX_LIVE_PARTICLES = 120;

export type FxCue =
  | { kind: 'dust' }
  | { kind: 'shake' }
  | { kind: 'glow'; tier: Tier }
  | { kind: 'flip'; tier: Tier }
  | { kind: 'burst'; tier: Tier }
  | { kind: 'deltaChip'; stat: StatKey; amount: number };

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
  if (log.event === null || tier === null) return cues;
  if (tier === 'terrible') cues.push({ kind: 'shake' });
  cues.push({ kind: 'flip', tier });
  if (BURSTING_TIERS.includes(tier)) cues.push({ kind: 'burst', tier });
  if (mine) cues.push(...deltaChips(log.event.effects));
  return cues;
}

function deltaChips(effects: Partial<Record<StatKey, number>>): FxCue[] {
  return STAT_KEYS.flatMap((stat) => {
    const amount = effects[stat] ?? 0;
    return amount === 0 ? [] : [{ kind: 'deltaChip', stat, amount } as const];
  });
}

export type FxMoment = 'impact' | 'landing' | 'reveal';

export function fxMoment(cue: FxCue): FxMoment {
  if (cue.kind === 'dust') return 'impact';
  return cue.kind === 'deltaChip' ? 'reveal' : 'landing';
}

export function particleBudget(active: number, requested: number): number {
  return Math.max(0, Math.min(requested, MAX_LIVE_PARTICLES - active));
}
