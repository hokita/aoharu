export const SEAT_COUNT = 4;

export const MAX_TEXT_LENGTH = 24;

export const MAX_CHILDREN = 99;

export function tooLong(value: string): boolean {
  return [...value].length > MAX_TEXT_LENGTH;
}
