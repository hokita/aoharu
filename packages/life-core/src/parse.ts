import { GOAL_INDEX, type LifeEvent, TIERS } from './board';
import { cardById, HAND_CAP, MAX_ROLL_DELTA } from './cards';
import { UNIVERSITY_STAGE } from './exam';
import { jobById } from './jobs';
import { trimToCodePoints } from './leaderboard';
import { MAX_CHILDREN, MAX_TEXT_LENGTH, SEAT_COUNT, tooLong } from './limits';
import { isPartnerName } from './partnerNames';
import type { Room } from './room';
import { STAGES } from './stages';
import {
  LEGACY_STEP,
  type LifeState,
  type Player,
  type RevealStep,
  ROULETTE_MAX,
  SEQ_CEILING,
  type TurnLog,
} from './state';
import { MAX_STAT_MAGNITUDE, STAT_KEYS } from './stats';

type Fields = Record<string, unknown>;

const PARTNERS = ['none', 'dating', 'married'];

function isRecord(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null;
}

function isMap(value: unknown): value is Fields {
  return isRecord(value) && !Array.isArray(value);
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function intIn(value: unknown, min: number, max: number): value is number {
  return isInt(value) && value >= min && value <= max;
}

function isSeq(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < SEQ_CEILING
  );
}

function isAmount(value: unknown): boolean {
  return (
    typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_STAT_MAGNITUDE
  );
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !tooLong(value);
}

function isAmountMap(value: unknown): boolean {
  return isMap(value) && Object.values(value).every(isAmount);
}

function isFace(value: unknown): boolean {
  return intIn(value, 1, ROULETTE_MAX);
}

function absentOr(value: unknown, check: (value: unknown) => boolean): boolean {
  return value === undefined || check(value);
}

function unsetOr(value: unknown, check: (value: unknown) => boolean): boolean {
  return value === undefined || value === null || check(value);
}

function isEvent(data: unknown): data is LifeEvent {
  if (!isRecord(data)) return false;
  return isText(data.label) && isAmountMap(data.effects) && absentOr(data.others, isAmountMap);
}

export function parseEvent(data: unknown): LifeEvent | null {
  return isEvent(data) ? data : null;
}

function hasStats(p: Fields): boolean {
  const { stats } = p;
  return isMap(stats) && STAT_KEYS.every((key) => isAmount(stats[key]));
}

function hasValidHand(p: Fields): boolean {
  const { cards } = p;
  const handOk =
    cards === undefined ||
    (Array.isArray(cards) &&
      cards.length <= HAND_CAP &&
      cards.every((id) => cardById(id) !== null));
  return (
    handOk &&
    absentOr(p.rollDelta, (delta) => isInt(delta) && Math.abs(delta) <= MAX_ROLL_DELTA) &&
    unsetOr(p.forcedRoll, isFace) &&
    absentOr(p.shield, (shield) => typeof shield === 'boolean')
  );
}

function hasValidLife(p: Fields): boolean {
  return (
    unsetOr(p.job, (job) => jobById(job) !== null) &&
    unsetOr(p.graduated, (graduated) => typeof graduated === 'boolean') &&
    absentOr(p.partner, (partner) => PARTNERS.some((known) => known === partner)) &&
    unsetOr(p.partnerName, isPartnerName) &&
    absentOr(p.children, (children) => intIn(children, 0, MAX_CHILDREN))
  );
}

function isPlayer(data: unknown): data is Player {
  if (!isRecord(data)) return false;
  return (
    intIn(data.position, 0, GOAL_INDEX) &&
    hasStats(data) &&
    isText(data.name) &&
    hasValidLife(data) &&
    hasValidHand(data)
  );
}

export function parsePlayer(data: unknown): Player | null {
  return isPlayer(data) ? data : null;
}

type StoredTurnLog = Omit<TurnLog, 'step'> & { step?: number };

function hasValidMove(l: Fields, playerCount: number): boolean {
  const { from, to, advancedFrom } = l;
  return (
    intIn(l.player, 0, playerCount - 1) &&
    typeof l.roll === 'number' &&
    Number.isFinite(l.roll) &&
    intIn(from, 0, GOAL_INDEX) &&
    intIn(to, from, GOAL_INDEX) &&
    (advancedFrom === null || intIn(advancedFrom, 0, STAGES.length - 1)) &&
    (l.event === null || isEvent(l.event)) &&
    absentOr(l.tier, (tier) => TIERS.some((known) => known === tier)) &&
    absentOr(l.step, (step) => intIn(step, 0, 2)) &&
    absentOr(l.seq, isSeq)
  );
}

function isExamLog(exam: unknown): boolean {
  return (
    isRecord(exam) && isFace(exam.roll) && isFace(exam.required) && typeof exam.passed === 'boolean'
  );
}

function isCardLog(card: unknown, playerCount: number): boolean {
  if (!isRecord(card)) return false;
  return (
    cardById(card.id) !== null &&
    intIn(card.left, 0, HAND_CAP - 1) &&
    absentOr(card.target, (target) => intIn(target, 0, playerCount - 1))
  );
}

function hasValidOutcome(l: Fields, playerCount: number): boolean {
  return (
    unsetOr(l.job, (job) => jobById(job) !== null) &&
    unsetOr(l.exam, isExamLog) &&
    unsetOr(l.card, (card) => isCardLog(card, playerCount)) &&
    unsetOr(l.rest, (rest) => isRecord(rest) && intIn(rest.stress, 0, MAX_STAT_MAGNITUDE)) &&
    absentOr(l.bought, (bought) => cardById(bought) !== null) &&
    absentOr(l.shielded, (flag) => flag === true) &&
    absentOr(l.handFull, (flag) => flag === true) &&
    absentOr(l.paid, (paid) => intIn(paid, 0, MAX_STAT_MAGNITUDE)) &&
    absentOr(l.partnerName, isPartnerName)
  );
}

function isStoredTurnLog(data: unknown, playerCount: number): data is StoredTurnLog {
  if (!isRecord(data)) return false;
  return hasValidMove(data, playerCount) && hasValidOutcome(data, playerCount);
}

function storedStep(step: number | undefined): RevealStep {
  if (step === undefined) return LEGACY_STEP;
  return step === 2 ? 2 : 0;
}

export function parseTurnLog(data: unknown, playerCount: number): TurnLog | null {
  if (!isStoredTurnLog(data, playerCount)) return null;
  return { ...data, step: storedStep(data.step) };
}

function degreeKnown(players: unknown[], stage: unknown): boolean {
  if (stage !== UNIVERSITY_STAGE) return true;
  return players.every((p) => !isRecord(p) || p.job == null || p.graduated !== undefined);
}

export function parseLifeState(data: unknown, playerCount: number): LifeState | null {
  if (!isRecord(data)) return null;
  const { players, turn, stage, seq, turnCount } = data;
  if (!Array.isArray(players) || players.length < 1 || players.length > SEAT_COUNT) return null;
  if (players.length !== playerCount || !degreeKnown(players, stage)) return null;
  if (!players.every(isPlayer)) return null;
  if (!intIn(turn, 0, players.length - 1) || !intIn(stage, 0, STAGES.length - 1)) return null;
  if (!absentOr(seq, isSeq) || !absentOr(turnCount, isSeq)) return null;

  const last = data.last === null ? null : parseTurnLog(data.last, players.length);
  if (last === null && data.last !== null) return null;

  return {
    players,
    turn,
    stage,
    last,
    finished: data.finished === true,
    seq: isSeq(seq) ? seq : 0,
    turnCount: isSeq(turnCount) ? turnCount : 0,
  };
}

function nameOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clamped = trimToCodePoints(value, MAX_TEXT_LENGTH);
  return clamped.length === 0 ? null : clamped;
}

function slots<T>(data: unknown, read: (value: unknown) => T | null): (T | null)[] {
  const list = Array.isArray(data) ? data : [];
  return Array.from({ length: SEAT_COUNT }, (_, seat) => read(list[seat]));
}

export function parseRoom(data: unknown): Room | null {
  if (!isMap(data)) return null;
  const owners = Array.isArray(data.owners)
    ? data.owners.map((owner) => (typeof owner === 'string' ? owner : ''))
    : [];
  return {
    phase: data.phase === 'lobby' ? 'lobby' : 'playing',
    seats: slots(data.seats, (seat) => (typeof seat === 'string' ? seat : null)),
    names: slots(data.names, nameOf),
    owners,
    state: parseLifeState(data.state, owners.length),
    version: isInt(data.version) ? data.version : 0,
  };
}
