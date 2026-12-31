import { describe, expect, it } from 'vitest';
import { SAMPLE_RATE } from '../theory.ts';
import { renderTrickSounds, SOUND_KEYS, soundKey, soundMessages } from '../trickSounds.ts';

const sounds = renderTrickSounds(7);
const peak = (s: Float32Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const crossings = (s: Float32Array) => {
  let n = 0;
  for (let i = 1; i < s.length; i++) if ((s[i - 1] ?? 0) < 0 !== (s[i] ?? 0) < 0) n++;
  return n / (s.length / SAMPLE_RATE);
};
const rms = (s: Float32Array, from: number, to: number) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += (s[i] ?? 0) ** 2;
  return Math.sqrt(sum / (to - from));
};

describe('renderTrickSounds', () => {
  it('renders every sound finite, audible and below clipping', () => {
    for (const [name, sound] of Object.entries(sounds)) {
      expect(sound.every(Number.isFinite), name).toBe(true);
      expect(peak(sound), name).toBeGreaterThan(0.2);
      expect(peak(sound), name).toBeLessThanOrEqual(1);
    }
  });

  it('keeps the one-shots short', () => {
    expect(sounds.thump.length / SAMPLE_RATE).toBeLessThanOrEqual(0.4);
    expect(sounds.scuff.length / SAMPLE_RATE).toBeLessThanOrEqual(0.5);
    expect(sounds.whoosh.length / SAMPLE_RATE).toBeLessThanOrEqual(0.5);
  });

  it('makes the clean thump low and the sketchy scuff gritty', () => {
    expect(crossings(sounds.thump)).toBeLessThan(crossings(sounds.scuff) / 3);
  });

  it('ends every one-shot in silence, so nothing clicks', () => {
    for (const sound of [sounds.thump, sounds.scuff, sounds.whoosh]) {
      expect(Math.abs(sound[sound.length - 1] ?? 1)).toBeLessThan(0.01);
    }
  });

  it('swells the whoosh in and out', () => {
    const w = sounds.whoosh;
    const third = Math.floor(w.length / 3);
    expect(rms(w, third, 2 * third)).toBeGreaterThan(2 * rms(w, 0, third / 4));
  });

  it('loops the scrape with no bigger jump at the seam than inside the loop', () => {
    const s = sounds.scrape;
    const steps = Array.from({ length: s.length - 1 }, (_, i) =>
      Math.abs((s[i + 1] ?? 0) - (s[i] ?? 0)),
    );
    const usual = steps.sort((a, b) => a - b)[Math.floor(0.99 * steps.length)] ?? 0;
    const seam = Math.abs((s[0] ?? 0) - (s[s.length - 1] ?? 0));
    expect(seam).toBeLessThanOrEqual(usual);
    expect(s.length / SAMPLE_RATE).toBeCloseTo(1, 1);
  });
});

describe('soundKey', () => {
  it('names each sound apart from the music stems', () => {
    expect(soundKey('thump')).toBe('sound:thump');
  });
});

describe('soundMessages', () => {
  it('sends each sound once under its key, as a stereo pair of separate copies', () => {
    const messages = soundMessages(7);
    expect(messages.map((m) => m.key)).toEqual([...SOUND_KEYS]);
    for (const m of messages) {
      expect(m.left).not.toBe(m.right);
      expect(Array.from(m.left)).toEqual(Array.from(m.right));
    }
  });
});
