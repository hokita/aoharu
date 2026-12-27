import { BABY, TIER_STINGER, WEDDING } from '../audio/lifeSfx';
import type { ToneSpec } from '../audio/sfx';
import type { LifeEvent, Square, Tier } from '../core/life/board';
import { romanceMoment } from '../core/life/romance';
import type { RevealStep, TurnLog } from '../core/life/state';
import { STAT_KEYS, STAT_LABELS } from '../core/life/stats';

export function signed(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

export function othersLine(event: LifeEvent | null): string | null {
  if (event === null || typeof event !== 'object') return null;

  const { others } = event as { others?: unknown };
  if (others === null || typeof others !== 'object' || Array.isArray(others)) return null;

  const deltas = others as Record<string, unknown>;
  const parts = STAT_KEYS.flatMap((key) => {
    const delta = deltas[key];
    if (typeof delta !== 'number' || !Number.isFinite(delta)) return [];
    return [`${STAT_LABELS[key]} ${signed(delta)}`];
  });
  return parts.length === 0 ? null : `みんな ${parts.join('  ')}`;
}

interface EventButton {
  label: string | null;
  spinner: boolean;
}

export interface EventPhaseView {
  showStats: boolean;
  button: EventButton | null;
}

export type TapPhase = 'ready' | 'waiting' | 'retry';

export const RETRY_LABEL = 'もういちど';

export function eventPanel(
  step: RevealStep,
  isOwner: boolean,
  phase: TapPhase = 'ready',
): EventPhaseView {
  const showStats = step >= 1;
  if (!isOwner || step >= 2) return { showStats, button: null };

  if (phase === 'waiting') return { showStats, button: { label: null, spinner: true } };

  const label = step === 0 ? 'つぎへ' : 'とじる';
  return { showStats, button: { label: phase === 'retry' ? RETRY_LABEL : label, spinner: false } };
}

export interface OpenPanels {
  event: boolean;
  result: boolean;
  status: boolean;
  job: boolean;
  exam: boolean;
  hand: boolean;
}

export function boardButtons(open: OpenPanels): { reset: boolean; status: boolean } {
  if (open.result || open.status || open.hand) return { reset: false, status: false };

  return { reset: true, status: !open.event && !open.job && !open.exam };
}

export function turnKind(log: TurnLog): string {
  const base = turnKindBase(log);
  if (log === null || typeof log !== 'object') return base;

  const { seq } = log as { seq?: unknown };
  return typeof seq === 'number' && Number.isInteger(seq) ? `${base}:${seq}` : base;
}

function turnKindBase(log: TurnLog): string {
  if (log === null || typeof log !== 'object') return 'spin';

  const { job, exam } = log as { job?: unknown; exam?: unknown };
  if (typeof job === 'string') return `choose:${job}`;
  if (exam !== null && typeof exam === 'object') return 'exam';

  const { rest } = log as { rest?: unknown };
  if (rest !== null && typeof rest === 'object') return 'rest';

  const { card, bought } = log as { card?: unknown; bought?: unknown };
  if (card !== null && typeof card === 'object') {
    const c = card as { id?: unknown; target?: unknown; left?: unknown };
    return `play:${String(c.id)}:${c.target ?? ''}:${c.left ?? ''}`;
  }
  if (typeof bought === 'string' && (log as { roll?: unknown }).roll === 0) {
    return `buy:${bought}`;
  }
  return 'spin';
}

export function dealtTier(log: TurnLog, square: Square): Tier | null {
  return log.tier ?? square.tier;
}

export function eventCue(log: TurnLog, tier: Tier | null): ToneSpec[] {
  const moment = log.event ? romanceMoment(log.event.label) : null;
  if (moment === 'wedding') return WEDDING;
  if (moment === 'baby') return BABY;
  if (tier === null) return [];
  const stinger: ToneSpec[] | undefined = TIER_STINGER[tier];
  return stinger ?? [];
}

export function luckDowngraded(log: TurnLog, square: Square): boolean {
  if (square.heart === true) return false;
  return log.tier != null && log.tier !== square.tier;
}

export const STRESS_NOTE = 'ストレスで運がにげた…';
