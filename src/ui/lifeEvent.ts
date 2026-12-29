import type {
  Effects,
  LifeEvent,
  RevealStep,
  Square,
  StatKey,
  Tier,
  TurnLog,
} from '@aoharu/life-core';
import { romanceLine, romanceMoment, STAT_KEYS, STAT_LABELS } from '@aoharu/life-core';
import { BABY, TIER_STINGER, WEDDING } from '../audio/lifeSfx';
import type { ToneSpec } from '../audio/sfx';

export function signed(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

export function namedStats(effects: Effects): StatKey[] {
  return STAT_KEYS.filter((key) => effects[key] !== undefined);
}

export function othersLine(event: LifeEvent | null): string | null {
  const others = event?.others;
  if (others === undefined) return null;

  const parts = STAT_KEYS.flatMap((key) => {
    const delta = others[key];
    return delta === undefined ? [] : [`${STAT_LABELS[key]} ${signed(delta)}`];
  });
  return parts.length === 0 ? null : `みんな ${parts.join('  ')}`;
}

export function partnerLine(log: Pick<TurnLog, 'event' | 'partnerName'>): string | null {
  if (log.event === null || log.partnerName === undefined) return null;
  return romanceLine(log.event.label, log.partnerName);
}

export interface EventButton {
  label: string | null;
  spinner: boolean;
}

export type TapPhase = 'ready' | 'waiting' | 'retry';

export const RETRY_LABEL = 'もういちど';

const CLOSE_LABEL = 'とじる';

export function eventButton(
  step: RevealStep,
  isOwner: boolean,
  phase: TapPhase = 'ready',
): EventButton | null {
  if (!isOwner || step >= 2) return null;
  if (phase === 'waiting') return { label: null, spinner: true };
  return { label: phase === 'retry' ? RETRY_LABEL : CLOSE_LABEL, spinner: false };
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
  return log.seq === undefined ? base : `${base}:${log.seq}`;
}

function turnKindBase({ job, exam, rest, card, bought, roll }: TurnLog): string {
  if (job != null) return `choose:${job}`;
  if (exam != null) return 'exam';
  if (rest != null) return 'rest';
  if (card != null) return `play:${card.id}:${card.target ?? ''}:${card.left}`;
  if (bought !== undefined && roll === 0) return `buy:${bought}`;
  return 'spin';
}

export function dealtTier(log: TurnLog, square: Square): Tier | null {
  return log.tier ?? square.tier;
}

export function eventCue(log: TurnLog, tier: Tier | null): ToneSpec[] {
  const moment = log.event ? romanceMoment(log.event.label) : null;
  if (moment === 'wedding') return WEDDING;
  if (moment === 'baby') return BABY;
  return tier === null ? [] : TIER_STINGER[tier];
}

export function luckDowngraded(log: TurnLog, square: Square): boolean {
  if (square.heart === true) return false;
  return log.tier != null && log.tier !== square.tier;
}

export const STRESS_NOTE = 'ストレスで運がにげた…';
