import { SAMPLE_RATE } from '../theory.ts';
import { Svf } from './filter.ts';
import type { Noise } from './random.ts';

const TAU = Math.PI * 2;

function framesOf(seconds: number): number {
  return Math.round(seconds * SAMPLE_RATE);
}

function fadeOut(n: number, frames: number): number {
  return 1 - n / frames;
}

export function kick(out: Float32Array, at: number, velocity: number, noise: Noise): void {
  const frames = framesOf(0.45);
  const clickFrames = framesOf(0.004);
  let phase = 0;
  for (let n = 0; n < frames && at + n < out.length; n += 1) {
    const t = n / SAMPLE_RATE;
    phase += (45 + 110 * Math.exp(-t / 0.035)) / SAMPLE_RATE;
    const body = Math.sin(TAU * phase) * Math.exp(-t / 0.2);
    const click = n < clickFrames ? noise() * 0.5 * fadeOut(n, clickFrames) : 0;
    out[at + n] += (body + click) * velocity * fadeOut(n, frames);
  }
}

export function snare(out: Float32Array, at: number, velocity: number, noise: Noise): void {
  const frames = framesOf(0.3);
  const filter = new Svf();
  for (let n = 0; n < frames && at + n < out.length; n += 1) {
    const t = n / SAMPLE_RATE;
    const tone = Math.sin(TAU * 185 * t) * Math.exp(-t / 0.05) * 0.5;
    filter.run(noise(), 1800, 1.2);
    const rattle = filter.high * Math.exp(-t / 0.1) * 0.85;
    out[at + n] += (tone + rattle) * velocity * fadeOut(n, frames);
  }
}

export function hat(out: Float32Array, at: number, velocity: number, open: boolean, noise: Noise) {
  const frames = framesOf(open ? 0.32 : 0.07);
  const decay = open ? 0.1 : 0.018;
  const filter = new Svf();
  for (let n = 0; n < frames && at + n < out.length; n += 1) {
    filter.run(noise(), 8000, 0.9);
    const t = n / SAMPLE_RATE;
    out[at + n] += filter.high * Math.exp(-t / decay) * velocity * fadeOut(n, frames);
  }
}

export function crash(out: Float32Array, at: number, velocity: number, noise: Noise): void {
  const frames = framesOf(2.2);
  const filter = new Svf();
  for (let n = 0; n < frames && at + n < out.length; n += 1) {
    filter.run(noise(), 4500, 1.4);
    const t = n / SAMPLE_RATE;
    out[at + n] += filter.high * Math.exp(-t / 0.6) * velocity * fadeOut(n, frames);
  }
}

export function riser(out: Float32Array, at: number, frames: number, noise: Noise): void {
  const filter = new Svf();
  for (let n = 0; n < frames && at + n < out.length; n += 1) {
    const progress = n / frames;
    filter.run(noise(), 300 * (8000 / 300) ** progress, 0.6);
    out[at + n] += filter.band * progress * progress;
  }
}
