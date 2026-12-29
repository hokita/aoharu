import { type HostedRoom, parseHostedRoom, type Room, STAGES } from '@aoharu/life-core';
import { expect, vi } from 'vitest';

import { playing } from '../../../src/__tests__/support/roomFixtures';
import { memoryFirestore } from './memoryFirestore';

const store = vi.hoisted(() => {
  const holder: { current: ReturnType<typeof memoryFirestore> | null } = { current: null };
  return holder;
});
const draws = vi.hoisted(() => {
  const queue: number[] = [];
  const codes: string[] = [];
  return { queue, codes, used: 0 };
});

vi.mock('firebase-admin/app', () => ({ initializeApp: vi.fn() }));
vi.mock('firebase-admin/firestore', () => ({ getFirestore: () => store.current?.db }));
vi.mock('../random', async (importOriginal) => {
  const original = await importOriginal<typeof import('../random')>();
  return {
    ...original,
    randomFraction: () => {
      draws.used += 1;
      return draws.queue.shift() ?? 0.5;
    },
    drawCode: (length: number) => draws.codes.shift() ?? original.drawCode(length),
  };
});

store.current = memoryFirestore();
export const { lifeAction } = await import('../index');

export const NOW = 1_700_000_000_000;
const PATH = 'rooms/table';
export const [uidA, uidB, uidC] = ['uidA', 'uidB', 'uidC'];
export const EVENT_ROLL = STAGES[0].board.findIndex((square, at) => at > 0 && square.tier !== null);
export const QUIET_ROLL = STAGES[0].board.findIndex((square, at) => at > 0 && square.tier === null);
export const rollDraw = (roll: number) => (roll - 1) / 6 + 0.01;

const docs = () => {
  if (store.current === null) throw new Error('no store');
  return store.current.docs;
};

export function hosted(room: Room, over: Partial<HostedRoom> = {}): HostedRoom {
  const members = room.seats.filter((uid): uid is string => uid !== null);
  return {
    ...room,
    version: 1,
    code: 'ABC234',
    hostUid: members[0] ?? uidA,
    members,
    updatedAt: NOW,
    turnDeadline: null,
    ...over,
  };
}

export const stored = (): HostedRoom => {
  const room = parseHostedRoom(docs().get(PATH));
  if (room === null) throw new Error('no room stored');
  return room;
};

export async function run(
  uid: string,
  action: Record<string, unknown>,
  opts: {
    room?: HostedRoom | null;
    expectedSeq?: number;
    rolls?: number[];
    fractions?: number[];
  } = {},
) {
  if (opts.room !== undefined) {
    if (opts.room === null) docs().delete(PATH);
    else docs().set(PATH, opts.room);
  }
  if (opts.rolls !== undefined) draws.queue = opts.rolls.map(rollDraw);
  if (opts.fractions !== undefined) draws.queue = [...opts.fractions];
  const current = parseHostedRoom(docs().get(PATH));
  const expectedSeq = opts.expectedSeq ?? current?.version ?? 0;
  const { seq } = await callLifeAction(uid, { roomId: 'table', expectedSeq, action });
  return docs().has(PATH) ? { ...stored(), seq } : { seq };
}

export function callLifeAction(uid: string, data: Record<string, unknown>) {
  return lifeAction.run({ data, auth: { uid } } as never);
}

export const reject = (promise: Promise<unknown>, code: string) =>
  expect(promise).rejects.toMatchObject({ code });

export const table = () => hosted(playing([0, uidA], [1, uidB]), { members: [uidA, uidB] });

export function resetHarness() {
  docs().clear();
  draws.queue = [];
  draws.codes = [];
  draws.used = 0;
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  docs().set(PATH, table());
}

export const serverDraws = () => draws.used;
export const roomExists = () => docs().has(PATH);

export const queueCodes = (...codes: string[]) => {
  draws.codes = codes;
};

export const storedAt = (roomId: string) => parseHostedRoom(docs().get(`rooms/${roomId}`));

export const expiryAt = (roomId: string): unknown => {
  const raw: unknown = docs().get(`rooms/${roomId}`);
  return typeof raw === 'object' && raw !== null && 'expireAt' in raw ? raw.expireAt : undefined;
};

export const seedRoom = (roomId: string, room: HostedRoom) => {
  docs().set(`rooms/${roomId}`, room);
};
