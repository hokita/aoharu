import { Svf } from './dsp/filter.ts';
import { type Noise, seededNoise } from './dsp/random.ts';
import type { StemMessage } from './stemMessage.ts';
import { SAMPLE_RATE } from './theory.ts';

const SOUND_NAMES = ['thump', 'scuff', 'whoosh', 'scrape'] as const;
export type SoundName = (typeof SOUND_NAMES)[number];
export type TrickSounds = Record<SoundName, Float32Array>;

export function soundKey(name: SoundName): string {
  return `sound:${name}`;
}

export const SOUND_KEYS: readonly string[] = SOUND_NAMES.map(soundKey);

const TAU = Math.PI * 2;
const SCRAPE_SECONDS = 1;
const SCRAPE_FADE_SECONDS = 0.05;

const framesOf = (seconds: number) => Math.round(seconds * SAMPLE_RATE);
const tail = (n: number, frames: number) => 1 - n / frames;

function thump(noise: Noise): Float32Array {
  const out = new Float32Array(framesOf(0.35));
  const snow = new Svf();
  let phase = 0;
  for (let n = 0; n < out.length; n += 1) {
    const t = n / SAMPLE_RATE;
    phase += (40 + 60 * Math.exp(-t / 0.03)) / SAMPLE_RATE;
    const body = Math.sin(TAU * phase) * Math.exp(-t / 0.09);
    snow.run(noise(), 700, 1.1);
    const puff = snow.low * Math.exp(-t / 0.06) * 0.8;
    out[n] = (body * 0.7 + puff) * tail(n, out.length);
  }
  return out;
}

function scuff(noise: Noise): Float32Array {
  const out = new Float32Array(framesOf(0.45));
  const grit = new Svf();
  for (let n = 0; n < out.length; n += 1) {
    const t = n / SAMPLE_RATE;
    grit.run(noise(), 2600, 0.7);
    const flutter = 0.6 + 0.4 * Math.sin(TAU * 31 * t);
    out[n] = grit.band * flutter * Math.exp(-t / 0.14) * 1.4 * tail(n, out.length);
  }
  return out;
}

function whoosh(noise: Noise): Float32Array {
  const out = new Float32Array(framesOf(0.42));
  const air = new Svf();
  for (let n = 0; n < out.length; n += 1) {
    const progress = n / out.length;
    const swell = Math.sin(Math.PI * progress) ** 2;
    air.run(noise(), 500 + 1700 * swell, 0.9);
    out[n] = air.band * swell * 1.6;
  }
  return out;
}

function scrape(noise: Noise): Float32Array {
  const loop = framesOf(SCRAPE_SECONDS);
  const fade = framesOf(SCRAPE_FADE_SECONDS);
  const raw = new Float32Array(loop + fade);
  const metal = new Svf();
  const hiss = new Svf();
  for (let n = 0; n < raw.length; n += 1) {
    const t = n / SAMPLE_RATE;
    const source = noise();
    metal.run(source, 2300, 0.12);
    hiss.run(source, 5200, 1);
    const chatter = 0.75 + 0.25 * Math.sin(TAU * 18 * t);
    raw[n] = (metal.band * 0.18 + hiss.high * 0.25) * chatter;
  }
  const out = raw.slice(0, loop);
  for (let n = 0; n < fade; n += 1) {
    const share = n / fade;
    out[n] = (raw[n] ?? 0) * share + (raw[loop + n] ?? 0) * (1 - share);
  }
  return out;
}

function normalised(sound: Float32Array, level: number): Float32Array {
  const peak = sound.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  return peak > 0 ? sound.map((v) => (v / peak) * level) : sound;
}

export function renderTrickSounds(seed: number): TrickSounds {
  const noise = seededNoise(seed);
  return {
    thump: normalised(thump(noise), 0.9),
    scuff: normalised(scuff(noise), 0.7),
    whoosh: normalised(whoosh(noise), 0.6),
    scrape: normalised(scrape(noise), 0.5),
  };
}

export function soundMessages(seed: number): StemMessage[] {
  const sounds = renderTrickSounds(seed);
  return SOUND_NAMES.map((name) => ({
    key: soundKey(name),
    left: sounds[name],
    right: sounds[name].slice(),
  }));
}
