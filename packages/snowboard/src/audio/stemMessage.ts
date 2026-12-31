import { RENDER_ORDER, stemKey } from './arrangement.ts';
import type { Stereo } from './dsp/buffer.ts';
import { SOUND_KEYS } from './trickSounds.ts';

export type StemMessage = Stereo & { key: string };

const KEYS = new Set([...RENDER_ORDER.map(stemKey), ...SOUND_KEYS]);

export function parseStemMessage(data: unknown): StemMessage | null {
  if (typeof data !== 'object' || data === null) return null;
  if (!('key' in data && 'left' in data && 'right' in data)) return null;
  const { key, left, right } = data;
  if (typeof key !== 'string' || !KEYS.has(key)) return null;
  if (!(left instanceof Float32Array && right instanceof Float32Array)) return null;
  if (left.length !== right.length) return null;
  return { key, left, right };
}
