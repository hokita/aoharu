import type { Firestore } from 'firebase-admin/firestore';

export type PresenceState = 'online' | 'offline';

export interface Observation {
  state: PresenceState;
  seq: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isSeq = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function presenceOf(connections: unknown): PresenceState {
  return isRecord(connections) && Object.keys(connections).length > 0 ? 'online' : 'offline';
}

function observe(status: unknown): Observation | null {
  if (!isRecord(status) || !isSeq(status.seq)) return null;
  return { state: presenceOf(status.connections), seq: status.seq };
}

function storedObservation(data: unknown): Observation | undefined {
  if (!isRecord(data) || !isSeq(data.seq)) return undefined;
  if (data.state !== 'online' && data.state !== 'offline') return undefined;
  return { state: data.state, seq: data.seq };
}

export function applyObservation(
  stored: Observation | undefined,
  observed: Observation,
): Observation | null {
  if (stored !== undefined && observed.seq <= stored.seq) return null;
  return observed;
}

export async function mirrorPresence(db: Firestore, uid: string, status: unknown): Promise<void> {
  const observed = observe(status);
  if (observed === null) return;
  const ref = db.collection('presence').doc(uid);
  await db.runTransaction(async (tx) => {
    const next = applyObservation(storedObservation((await tx.get(ref)).data()), observed);
    if (next !== null) tx.set(ref, next);
  });
}
