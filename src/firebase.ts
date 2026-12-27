import type { HostedRoom, RoomAction } from '@aoharu/life-core';
import { type Entry, parseEntries, parseHostedRoom } from '@aoharu/life-core';
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { uidSource } from './auth';
import type { Suggestion } from './core/suggestion';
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

if (import.meta.env.VITE_EMULATORS === '1') {
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, 'localhost', 8080);
  connectFunctionsEmulator(fns, 'localhost', 5001);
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

export async function startRunOnline(): Promise<StartedRun> {
  const { runId } = await callAuthed<Record<string, never>, { runId: string }>('startRun', {});
  return { uid: await currentUid(), runId };
}

type FriendStatus = 'requested' | 'friends' | 'declined' | 'removed';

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

const TABLE_ID = 'table';
const roomRef = doc(db, 'rooms', TABLE_ID);

function subscribeRoom(
  onChange: (room: HostedRoom | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    roomRef,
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

async function commitAction(action: RoomAction, expectedSeq: number): Promise<boolean> {
  try {
    await callAuthed<ActionRequest, { seq: number }>('lifeAction', {
      roomId: TABLE_ID,
      expectedSeq,
      action,
    });
    return true;
  } catch (error) {
    if (isStaleSequence(error)) return false;
    throw error;
  }
}

export const roomBackend: RoomBackend = { subscribe: subscribeRoom, commit: commitAction };

export function newSuggestionId(): string {
  return doc(collection(db, 'suggestions')).id;
}

export async function submitSuggestion(id: string, suggestion: Suggestion): Promise<void> {
  await setDoc(doc(db, 'suggestions', id), {
    ...suggestion,
    createdAt: serverTimestamp(),
  });
}
