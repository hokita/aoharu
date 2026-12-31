import { describe, expect, it } from 'vitest';

import { parseStemMessage } from '../stemMessage.ts';
import { SOUND_KEYS } from '../trickSounds.ts';

const samples = () => new Float32Array(4);

describe('parseStemMessage', () => {
  it('accepts a rendered stem the arrangement plays', () => {
    const left = samples();
    const right = samples();
    expect(parseStemMessage({ key: 'kit:main', left, right })).toEqual({
      key: 'kit:main',
      left,
      right,
    });
  });

  it('rejects unknown stems and malformed samples', () => {
    expect(parseStemMessage({ key: 'kit:loud', left: samples(), right: samples() })).toBeNull();
    expect(parseStemMessage({ key: 'kit:main', left: [0, 1], right: samples() })).toBeNull();
    expect(
      parseStemMessage({ key: 'kit:main', left: samples(), right: new Float32Array(3) }),
    ).toBeNull();
    expect(parseStemMessage('kit:main')).toBeNull();
    expect(parseStemMessage(null)).toBeNull();
  });

  it('accepts the rendered trick sounds too', () => {
    const left = samples();
    const right = samples();
    for (const key of SOUND_KEYS) expect(parseStemMessage({ key, left, right })?.key).toBe(key);
    expect(parseStemMessage({ key: 'sound:boom', left, right })).toBeNull();
  });
});
