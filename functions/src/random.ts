import { getRandomValues, randomInt } from 'node:crypto';

const UINT32_RANGE = 2 ** 32;

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomFraction(): number {
  return getRandomValues(new Uint32Array(1))[0] / UINT32_RANGE;
}

export function drawCode(length: number): string {
  return Array.from({ length }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
}
