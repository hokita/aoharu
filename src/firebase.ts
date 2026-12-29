import type { HostedRoom, RoomAction } from '@aoharu/life-core';
import { type Entry, parseEntries, parseHostedRoom } from '@aoharu/life-core';
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import {
  connectDatabaseEmulator,
  getDatabase,
  increment,
  onDisconnect,
  onValue,
  ref,
  update,
} from 'firebase/database';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  type QuerySnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { uidSource } from './auth';
import type { FriendEntry, FriendStatus } from './core/friendsView';
import { type RoomSummary, roomSummary } from './core/lobbyView';
import type { Suggestion } from './core/suggestion';
import { lobbyQuery } from './net/lobbyQuery';
import {
  type PresencePort,
  presenceSession,
  type StatusChange,
  statusUpdate,
  trackPresence,
} from './net/presence';
import type { RoomBackend } from './net/roomSession';

const app = initializeApp({
  apiKey: 'AIzaSyAWfWjsHel2jdKvD7WJFCrHaZmROYdFMbE',
  authDomain: 'aoharu-34d5b0.firebaseapp.com',
  projectId: 'aoharu-34d5b0',
  storageBucket: 'aoharu-34d5b0.firebasestorage.app',
  messagingSenderId: '533019475695',
  appId: '1:533019475695:web:9df1394847fa8a30de651a',
});

const RECAPTCHA_SITE_KEY = '6Ld9L6EtAAAAADs7N14opbwdM8iuT5nEvD1KT6tn';

if (import.meta.env.DEV) {
  Object.assign(self, { FIREBASE_APPCHECK_DEBUG_TOKEN: true });
}
try {
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
    isTokenAutoRefreshEnabled: true,
  });
} catch {}

const auth = getAuth(app);
const db = getFirestore(app);
const fns = getFunctions(app, 'asia-northeast1');
const rtdb = getDatabase(app, 'https://aoharu-34d5b0-default-rtdb.firebaseio.com');

if (import.meta.env.VITE_EMULATORS === '1') {
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, 'localhost', 8080);
  connectFunctionsEmulator(fns, 'localhost', 5001);
  connectDatabaseEmulator(rtdb, 'localhost', 9000);
}

export const currentUid = uidSource(async () => (await signInAnonymously(auth)).user.uid);

export async function fetchTop(gameKey: string): Promise<Entry[]> {
  const snap = await getDoc(doc(db, 'leaderboards', gameKey));
  return parseEntries(snap.data()?.entries);
}

export interface SubmitResult {
  qualified: boolean;
  entries: Entry[];
  best: number;
}

async function callAuthed<Request, Response>(name: string, data: Request): Promise<Response> {
  await currentUid();
  return (await httpsCallable<Request, Response>(fns, name)(data)).data;
}

interface SubmitRequest {
  gameKey: string;
  score: number;
  name: string;
  runId: string;
}

export function submitScoreOnline(
  gameKey: string,
  score: number,
  name: string,
  runId: string,
): Promise<SubmitResult> {
  return callAuthed<SubmitRequest, SubmitResult>('submitScore', { gameKey, score, name, runId });
}

export interface StartedRun {
  uid: string;
  runId: string;
}

export async function startRunOnline(gameKey: string): Promise<StartedRun> {
  const { runId } = await callAuthed<{ gameKey: string }, { runId: string }>('startRun', {
    gameKey,
  });
  return { uid: await currentUid(), runId };
}

interface ProfileRequest {
  name: string;
  legacyClientId?: string;
}

export async function ensureProfileOnline(
  name: string,
  legacyClientId: string | null,
): Promise<string> {
  const request: ProfileRequest = legacyClientId === null ? { name } : { name, legacyClientId };
  const { friendCode } = await callAuthed<ProfileRequest, { friendCode: string }>(
    'ensureProfile',
    request,
  );
  return friendCode;
}

async function friendCall<Request>(name: string, data: Request): Promise<FriendStatus> {
  return (await callAuthed<Request, { status: FriendStatus }>(name, data)).status;
}

export function addFriendOnline(code: string): Promise<FriendStatus> {
  return friendCall('addFriend', { code });
}

export function respondFriendOnline(from: string, accept: boolean): Promise<FriendStatus> {
  return friendCall('respondFriend', { from, accept });
}

export function removeFriendOnline(uid: string): Promise<FriendStatus> {
  return friendCall('removeFriend', { uid });
}

function subscribeRoom(
  roomId: string,
  onChange: (room: HostedRoom | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => onChange(snap.exists() ? parseHostedRoom(snap.data()) : null),
    onError,
  );
}

const isStaleSequence = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'functions/aborted';

interface ActionRequest {
  roomId: string;
  expectedSeq: number;
  action: RoomAction;
}

async function commitAction(
  roomId: string,
  action: RoomAction,
  expectedSeq: number,
): Promise<boolean> {
  try {
    await callAuthed<ActionRequest, { seq: number }>('lifeAction', { roomId, expectedSeq, action });
    return true;
  } catch (error) {
    if (isStaleSequence(error)) return false;
    throw error;
  }
}

export function roomBackendFor(roomId: string): RoomBackend {
  return {
    subscribe: (onRoom, onError) => subscribeRoom(roomId, onRoom, onError),
    commit: (action, expectedSeq) => commitAction(roomId, action, expectedSeq),
  };
}

export async function createRoomOnline(): Promise<string> {
  const { roomId } = await callAuthed<{ action: RoomAction }, { roomId: string; seq: number }>(
    'lifeAction',
    { action: { type: 'create' } },
  );
  return roomId;
}

function lobbySummaries(snap: QuerySnapshot): RoomSummary[] {
  return snap.docs.flatMap((entry) => {
    const room = parseHostedRoom(entry.data());
    return room === null ? [] : [roomSummary(entry.id, room)];
  });
}

export function watchLobby(
  onRooms: (rooms: RoomSummary[]) => void,
  onError: (error: Error) => void,
  now: number,
): () => void {
  let stopped = false;
  let stop: (() => void) | null = null;
  const recent = lobbyQuery(collection(db, 'rooms'), now);
  currentUid().then(() => {
    if (!stopped) stop = onSnapshot(recent, (snap) => onRooms(lobbySummaries(snap)), onError);
  }, onError);
  return () => {
    stopped = true;
    stop?.();
  };
}

export async function fetchFriendUids(): Promise<Set<string>> {
  const uid = await currentUid();
  const snap = await getDocs(collection(db, 'users', uid, 'friends'));
  return new Set(snap.docs.map((entry) => entry.id));
}

export interface FriendLists {
  friends: FriendEntry[];
  requests: FriendEntry[];
}

const nameIn = (data: unknown): string =>
  typeof data === 'object' && data !== null && 'name' in data && typeof data.name === 'string'
    ? data.name
    : '';

async function friendEntries(uids: string[]): Promise<FriendEntry[]> {
  const profiles = await Promise.all(uids.map((uid) => getDoc(doc(db, 'users', uid))));
  return profiles.map((profile, i) => ({ uid: uids[i], name: nameIn(profile.data()) }));
}

export function watchFriends(
  onChange: (lists: FriendLists) => void,
  onError: (error: Error) => void,
): () => void {
  let stopped = false;
  let lookup = 0;
  const stops: (() => void)[] = [];
  const lists: { friends: FriendEntry[] | null; requests: FriendEntry[] | null } = {
    friends: null,
    requests: null,
  };
  const emit = () => {
    const { friends, requests } = lists;
    if (!stopped && friends !== null && requests !== null) onChange({ friends, requests });
  };
  const subscribe = (uid: string) => {
    stops.push(
      onSnapshot(
        collection(db, 'users', uid, 'requests'),
        (snap) => {
          lists.requests = snap.docs.map((entry) => ({
            uid: entry.id,
            name: nameIn(entry.data()),
          }));
          emit();
        },
        onError,
      ),
      onSnapshot(
        collection(db, 'users', uid, 'friends'),
        (snap) => {
          const mine = ++lookup;
          friendEntries(snap.docs.map((entry) => entry.id)).then((friends) => {
            if (mine !== lookup) return;
            lists.friends = friends;
            emit();
          }, onError);
        },
        onError,
      ),
    );
  };
  currentUid().then((uid) => {
    if (!stopped) subscribe(uid);
  }, onError);
  return () => {
    stopped = true;
    for (const stop of stops) stop();
  };
}

function presencePortFor(uid: string): PresencePort {
  const status = ref(rtdb, `status/${uid}`);
  const cleanup = onDisconnect(status);
  const asUpdate = (change: StatusChange) => statusUpdate(change, increment(1));
  return {
    watchConnected: (onChange) =>
      onValue(ref(rtdb, '.info/connected'), (snapshot) => onChange(snapshot.val() === true)),
    newConnectionId: () => crypto.randomUUID(),
    bumpSeq: () => update(status, { seq: increment(1) }),
    armDisconnect: (change) => cleanup.update(asUpdate(change)),
    write: (change) => update(status, asUpdate(change)),
  };
}

export const lifePresence = presenceSession(async () =>
  trackPresence(presencePortFor(await currentUid())),
);

export function newSuggestionId(): string {
  return doc(collection(db, 'suggestions')).id;
}

export async function submitSuggestion(id: string, suggestion: Suggestion): Promise<void> {
  await setDoc(doc(db, 'suggestions', id), {
    ...suggestion,
    createdAt: serverTimestamp(),
  });
}
