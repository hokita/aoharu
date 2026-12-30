import { midiToHz, SAMPLE_RATE } from '../theory.ts';
import type { Stereo } from './buffer.ts';
import { saturate } from './effects.ts';
import { Svf } from './filter.ts';
import { advance, centsToRatio, saw, square } from './oscillators.ts';
import type { Noise } from './random.ts';

const TAU = Math.PI * 2;
const framesOf = (seconds: number) => Math.round(seconds * SAMPLE_RATE);

function gate(n: number, held: number, attack: number, release: number): number {
  const rise = Math.min(1, n / attack);
  if (n < held) return rise;
  return rise * Math.max(0, 1 - (n - held) / release);
}

export function bassNote(out: Float32Array, at: number, held: number, note: number): void {
  const release = framesOf(0.025);
  const frames = held + release;
  const voice = new Float32Array(frames);
  const filter = new Svf();
  const hz = midiToHz(note);
  const increments = [centsToRatio(-6), centsToRatio(6)].map((ratio) => (hz * ratio) / SAMPLE_RATE);
  const phases = [0, 0.5];
  let sub = 0;
  for (let n = 0; n < frames; n += 1) {
    const t = n / SAMPLE_RATE;
    let raw = 0;
    increments.forEach((increment, index) => {
      raw += saw(phases[index], increment);
      phases[index] = advance(phases[index], increment);
    });
    filter.run(raw * 0.5, 180 + 2200 * Math.exp(-t / 0.07), 0.9);
    sub = advance(sub, hz / SAMPLE_RATE);
    voice[n] = (filter.low + Math.sin(TAU * sub) * 0.6) * gate(n, held, framesOf(0.003), release);
  }
  saturate(voice, 1.8);
  for (let n = 0; n < frames && at + n < out.length; n += 1) out[at + n] += voice[n];
}

const PAD_DETUNE = { left: [-14, -4, 9], right: [-9, 4, 14] };

export function padNote(out: Stereo, at: number, held: number, note: number, noise: Noise): void {
  const attack = framesOf(0.35);
  const release = framesOf(0.5);
  const hz = midiToHz(note);
  for (const side of ['left', 'right'] as const) {
    const filter = new Svf();
    const increments = PAD_DETUNE[side].map((cents) => (hz * centsToRatio(cents)) / SAMPLE_RATE);
    const phases = increments.map(() => (noise() + 1) / 2);
    const target = out[side];
    for (let n = 0; n < held + release && at + n < target.length; n += 1) {
      let raw = 0;
      for (let v = 0; v < increments.length; v += 1) {
        raw += saw(phases[v], increments[v]);
        phases[v] = advance(phases[v], increments[v]);
      }
      filter.run(raw / 3, 700 + 1700 * Math.min(1, n / attack), 1.2);
      target[at + n] += filter.low * gate(n, held, attack, release);
    }
  }
}

export function pluck(out: Float32Array, at: number, note: number): void {
  const frames = framesOf(0.35);
  const filter = new Svf();
  const increment = midiToHz(note) / SAMPLE_RATE;
  let phase = 0;
  for (let n = 0; n < frames && at + n < out.length; n += 1) {
    const t = n / SAMPLE_RATE;
    filter.run(square(phase, increment), 500 + 4500 * Math.exp(-t / 0.05), 1);
    phase = advance(phase, increment);
    out[at + n] += filter.low * Math.exp(-t / 0.14) * (1 - n / frames);
  }
}

const VIBRATO_HZ = 5.5;
const VIBRATO_CENTS = 12;

export function leadNote(out: Float32Array, at: number, held: number, note: number): void {
  const release = framesOf(0.12);
  const vibratoDelay = framesOf(0.15);
  const filter = new Svf();
  const hz = midiToHz(note);
  let carrier = 0;
  let modulator = 0;
  let body = 0;
  for (let n = 0; n < held + release && at + n < out.length; n += 1) {
    const t = n / SAMPLE_RATE;
    const depth = n < vibratoDelay ? 0 : Math.min(1, (n - vibratoDelay) / vibratoDelay);
    const bend = centsToRatio(Math.sin(TAU * VIBRATO_HZ * t) * VIBRATO_CENTS * depth);
    const increment = (hz * bend) / SAMPLE_RATE;
    const index = 1.2 + 2.5 * Math.exp(-t / 0.12);
    modulator = advance(modulator, increment * 2);
    carrier = advance(carrier, increment);
    const fm = Math.sin(TAU * carrier + index * Math.sin(TAU * modulator));
    filter.run(saw(body, increment), 3200, 1.1);
    body = advance(body, increment);
    const swell = 0.75 + 0.25 * Math.exp(-t / 0.2);
    out[at + n] += (fm * 0.7 + filter.low * 0.4) * swell * gate(n, held, framesOf(0.005), release);
  }
}
