import { isDebug } from '../core/debug';

export type Look = 'current' | 'stage1';

export function lookFor(search: string): Look {
  return isDebug(search) ? 'stage1' : 'current';
}
