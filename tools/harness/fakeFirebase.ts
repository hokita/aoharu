import type { Entry } from '../../src/core/leaderboard';
import type { Room } from '../../src/core/life/room';
import type * as Real from '../../src/firebase';
import { parseScenarioName } from './scenarioNames';
import { HARNESS_CLIENT_ID, scenarioRoom } from './scenarios';

const BOARD: Entry[] = [
  { name: 'そら', score: 42, at: 1 },
  { name: 'はると', score: 31, at: 2 },
  { name: 'あおい', score: 27, at: 3 },
  { name: 'ゆう', score: 12, at: 4 },
  { name: 'りん', score: 7, at: 5 },
];

const params = new URLSearchParams(location.search);
const scenario = parseScenarioName(params.get('s'));
const signInPending = params.get('signin') === 'pending';
let room: Room | null = scenario === null ? null : scenarioRoom(scenario);
const listeners = new Set<(room: Room | null) => void>();

export const currentUid: typeof Real.currentUid = () =>
  signInPending ? new Promise<string>(() => {}) : Promise.resolve(HARNESS_CLIENT_ID);

export const fetchTop: typeof Real.fetchTop = async () => BOARD;

export const startRunOnline: typeof Real.startRunOnline = async () => ({
  uid: await currentUid(),
  runId: 'harness-run',
});

export const submitScoreOnline: typeof Real.submitScoreOnline = async (_gameKey, score) => ({
  qualified: false,
  entries: BOARD,
  best: score,
});

export const roomBackend: typeof Real.roomBackend = {
  subscribe(onRoom) {
    listeners.add(onRoom);
    queueMicrotask(() => onRoom(room));
    return () => listeners.delete(onRoom);
  },
  async commit(next, expectedVersion) {
    if ((room?.version ?? 0) !== expectedVersion) return false;
    room = { ...next, version: expectedVersion + 1 };
    for (const listener of listeners) listener(room);
    return true;
  },
};
