import { HttpsError } from 'firebase-functions/v2/https';

import { isRecord } from './stored';

const UID = /^[A-Za-z0-9]{1,128}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^[A-Z0-9]{8}$/;

export function fieldsOf(data: unknown): Record<string, unknown> {
  return isRecord(data) ? data : {};
}

export function uidField(value: unknown): string {
  if (typeof value !== 'string' || !UID.test(value)) {
    throw new HttpsError('invalid-argument', 'invalid uid');
  }
  return value;
}

export function codeField(value: unknown): string {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!CODE.test(code)) throw new HttpsError('invalid-argument', 'invalid code');
  return code;
}

export function answerField(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new HttpsError('invalid-argument', 'invalid answer');
  return value;
}

export function legacyClientIdField(value: unknown): string | null {
  return typeof value === 'string' && UUID.test(value) ? value : null;
}
