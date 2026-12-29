import { expect } from 'vitest';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is unset; run this suite through firebase emulators:exec`);
  return value;
}

const project = requireEnv('GCLOUD_PROJECT');
const firestoreHost = requireEnv('FIRESTORE_EMULATOR_HOST');
const hubHost = requireEnv('FIREBASE_EMULATOR_HUB');
const authHost = requireEnv('FIREBASE_AUTH_EMULATOR_HOST');
const documentsUrl = `http://${firestoreHost}/v1/projects/${project}/databases/(default)/documents`;
export const ORIGIN = 'http://localhost:5173';

let functionsBase = '';

export async function connectFunctions(): Promise<void> {
  const emulators = (await (await fetch(`http://${hubHost}/emulators`)).json()) as {
    functions: { host: string; port: number };
  };
  const { host, port } = emulators.functions;
  functionsBase = `http://${host}:${port}/${project}/asia-northeast1`;
}

export const functionUrl = (name: string) => `${functionsBase}/${name}`;

export async function clearFirestore(): Promise<void> {
  const cleared = await fetch(
    `http://${firestoreHost}/emulator/v1/projects/${project}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
  expect(cleared.ok).toBe(true);
}

export async function signIn(): Promise<{ uid: string; token: string }> {
  const res = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true }),
    },
  );
  const body = (await res.json()) as { localId: string; idToken: string };
  return { uid: body.localId, token: body.idToken };
}

export async function callAs(
  token: string | null,
  name: string,
  data: unknown,
  init: RequestInit = {},
) {
  const auth: Record<string, string> = token === null ? {} : { Authorization: `Bearer ${token}` };
  const res = await fetch(functionUrl(name), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...auth },
    body: JSON.stringify({ data }),
    ...init,
  });
  return { status: res.status, body: await res.json() };
}

export async function ownerGet(path: string) {
  const res = await fetch(`${documentsUrl}/${path}`, {
    headers: { Authorization: 'Bearer owner' },
  });
  return { status: res.status, body: await res.json() };
}

type FirestoreValue = Record<string, unknown>;

function firestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(firestoreValue) } };
  if (typeof value === 'object') return { mapValue: { fields: firestoreFields(value) } };
  throw new Error(`cannot store ${typeof value} in the emulator`);
}

function firestoreFields(data: object): Record<string, FirestoreValue> {
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => [key, firestoreValue(value)]),
  );
}

export async function ownerSet(path: string, data: object) {
  const res = await fetch(`${documentsUrl}/${path}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: firestoreFields(data) }),
  });
  expect(res.ok).toBe(true);
}

export async function ownerPatchInteger(path: string, field: string, value: number) {
  const res = await fetch(`${documentsUrl}/${path}?updateMask.fieldPaths=${field}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { [field]: { integerValue: String(value) } } }),
  });
  expect(res.ok).toBe(true);
}
