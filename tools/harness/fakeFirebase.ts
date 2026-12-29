import { actOnRoom, type Entry, type HostedRoom } from '@aoharu/life-core';
import type * as Real from '../../src/firebase';
import { presenceSession } from '../../src/net/presence';
import type { RoomBackend } from '../../src/net/roomSession';
import { isRoomScenario, parseScenarioName } from './scenarioNames';
import {
  HARNESS_CLIENT_ID,
  HARNESS_FRIENDS,
  HARNESS_ROOM_ID,
  lobbyRooms,
  scenarioRoom,
} from './scenarios';
import { HARNESS_SNOW_BOARD } from './snowBoards';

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
const lobbyOffline = params.get('lobby') === 'offline';
const board = scenario === 'snow-result-prompt' ? 'empty' : params.get('board');
let room: HostedRoom | null =
  scenario !== null && isRoomScenario(scenario) ? scenarioRoom(scenario) : null;
const listeners = new Set<(room: HostedRoom | null) => void>();

export const currentUid: typeof Real.currentUid = () => {
  if (lobbyOffline) return Promise.reject(new Error('harness offline'));
  return signInPending ? new Promise<string>(() => {}) : Promise.resolve(HARNESS_CLIENT_ID);
};

const boardOf = (gameKey: string) => (gameKey === 'snow' ? HARNESS_SNOW_BOARD : BOARD);

export const fetchTop: typeof Real.fetchTop = async (gameKey) => {
  if (board === 'failed') throw new Error('harness offline');
  return board === 'empty' ? [] : boardOf(gameKey);
};

export const startRunOnline: typeof Real.startRunOnline = async () => ({
  uid: await currentUid(),
  runId: 'harness-run',
});

export const submitScoreOnline: typeof Real.submitScoreOnline = async (gameKey, score) => ({
  qualified: false,
  entries: boardOf(gameKey),
  best: score,
});

const backend: RoomBackend = {
  subscribe(onRoom) {
    listeners.add(onRoom);
    queueMicrotask(() => onRoom(room));
    return () => listeners.delete(onRoom);
  },
  async commit(action, expectedVersion) {
    if ((room?.version ?? 0) !== expectedVersion) return false;
    const env = { now: Date.now(), random: Math.random, drawCode: () => HARNESS_ROOM_ID };
    const result = actOnRoom(room, HARNESS_CLIENT_ID, action, env);
    if (!result.ok) throw new Error(result.refusal);
    room = result.room === null ? null : { ...result.room, version: expectedVersion + 1 };
    for (const listener of listeners) listener(room);
    return true;
  },
};

export const roomBackendFor: typeof Real.roomBackendFor = () => backend;

export const createRoomOnline: typeof Real.createRoomOnline = async () => HARNESS_ROOM_ID;

export const watchLobby: typeof Real.watchLobby = (onRooms, onError, now) => {
  queueMicrotask(() =>
    lobbyOffline
      ? onError(new Error('harness offline'))
      : onRooms(lobbyRooms(now, scenario === 'lobby-next')),
  );
  return () => {};
};

export const fetchFriendUids: typeof Real.fetchFriendUids = async () => new Set(HARNESS_FRIENDS);

export const lifePresence: typeof Real.lifePresence = presenceSession(async () => () => undefined);

const HARNESS_FRIEND_CODE = 'K7QM2XPA';
const friendsMode = params.get('friends');
const longest = (seed: string) => seed.repeat(10).slice(0, 10);
const FRIEND_LISTS: Record<string, Real.FriendLists> = {
  some: {
    requests: [{ uid: 'f-kai', name: 'かい' }],
    friends: [
      { uid: 'f-haruto', name: 'はると' },
      { uid: 'f-sakura', name: 'さくら' },
    ],
  },
  many: {
    requests: [{ uid: 'f-long', name: longest('Ｗ') }],
    friends: Array.from({ length: 12 }, (_, i) => ({ uid: `f-${i}`, name: longest('ともだち') })),
  },
  empty: { requests: [], friends: [] },
};

const profileMode = params.get('profile');

export const ensureProfileOnline: typeof Real.ensureProfileOnline = () => {
  if (profileMode === 'pending') return new Promise<string>(() => {});
  if (profileMode === 'failed') return Promise.reject(new Error('harness offline'));
  return Promise.resolve(HARNESS_FRIEND_CODE);
};

export const watchFriends: typeof Real.watchFriends = (onChange, onError) => {
  queueMicrotask(() =>
    friendsMode === 'failed'
      ? onError(new Error('harness offline'))
      : onChange(FRIEND_LISTS[friendsMode ?? 'some'] ?? FRIEND_LISTS.some),
  );
  return () => {};
};

export const addFriendOnline: typeof Real.addFriendOnline = async () => 'requested';

export const respondFriendOnline: typeof Real.respondFriendOnline = async (_from, accept) =>
  accept ? 'friends' : 'declined';
