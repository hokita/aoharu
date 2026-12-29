import type { BoardEntry } from './core';
import { DEFAULT_GAME, isGameKey, type StoredRun } from './runs';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseBoardEntry(value: unknown): BoardEntry | null {
  if (!isRecord(value)) return null;
  const { name, score, at, uid } = value;
  if (typeof name !== 'string' || typeof score !== 'number' || typeof at !== 'number') return null;
  return typeof uid === 'string' ? { uid, name, score, at } : { name, score, at };
}

export function parseBoard(data: unknown): BoardEntry[] {
  if (!isRecord(data) || !Array.isArray(data.entries)) return [];
  return data.entries.flatMap((value) => parseBoardEntry(value) ?? []);
}

export function parseBest(data: unknown): number {
  if (!isRecord(data) || typeof data.best !== 'number') return 0;
  return data.best;
}

export function parseRun(data: unknown): StoredRun | null {
  if (!isRecord(data)) return null;
  const { uid, startedAt, used } = data;
  if (typeof uid !== 'string' || typeof startedAt !== 'number' || typeof used !== 'boolean') {
    return null;
  }
  const gameKey = data.gameKey ?? DEFAULT_GAME;
  if (!isGameKey(gameKey)) return null;
  return { uid, startedAt, used, gameKey };
}
