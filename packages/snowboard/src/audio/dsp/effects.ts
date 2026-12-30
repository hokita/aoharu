import type { Stereo } from './buffer.ts';
import { OnePole } from './filter.ts';

const COMB_LENGTHS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const ALLPASS_LENGTHS = [556, 441, 341, 225];
const STEREO_SPREAD = 23;
const REVERB_INPUT_GAIN = 0.015;
const ALLPASS_FEEDBACK = 0.5;

class Comb {
  private readonly line: Float32Array;
  private index = 0;
  private store = 0;

  constructor(length: number) {
    this.line = new Float32Array(length);
  }

  run(input: number, feedback: number, damp: number): number {
    const out = this.line[this.index];
    this.store = out * (1 - damp) + this.store * damp;
    this.line[this.index] = input + this.store * feedback;
    this.index = (this.index + 1) % this.line.length;
    return out;
  }
}

class Allpass {
  private readonly line: Float32Array;
  private index = 0;

  constructor(length: number) {
    this.line = new Float32Array(length);
  }

  run(input: number): number {
    const buffered = this.line[this.index];
    this.line[this.index] = input + buffered * ALLPASS_FEEDBACK;
    this.index = (this.index + 1) % this.line.length;
    return buffered - input;
  }
}

class ReverbChannel {
  private readonly combs: Comb[];
  private readonly allpasses: Allpass[];

  constructor(spread: number) {
    this.combs = COMB_LENGTHS.map((length) => new Comb(length + spread));
    this.allpasses = ALLPASS_LENGTHS.map((length) => new Allpass(length + spread));
  }

  run(input: number, feedback: number, damp: number): number {
    let sum = 0;
    for (const comb of this.combs) sum += comb.run(input, feedback, damp);
    for (const allpass of this.allpasses) sum = allpass.run(sum);
    return sum;
  }
}

export type ReverbSettings = { room: number; damp: number; wet: number };

export function addReverb(target: Stereo, source: Stereo, { room, damp, wet }: ReverbSettings) {
  const left = new ReverbChannel(0);
  const right = new ReverbChannel(STEREO_SPREAD);
  const feedback = 0.7 + room * 0.28;
  for (let i = 0; i < source.left.length; i += 1) {
    const input = (source.left[i] + source.right[i]) * REVERB_INPUT_GAIN;
    target.left[i] += left.run(input, feedback, damp) * wet;
    target.right[i] += right.run(input, feedback, damp) * wet;
  }
}

export type DelaySettings = { samples: number; feedback: number; wet: number };

const DELAY_TONE = 0.35;

export function addPingPong(
  target: Stereo,
  source: Stereo,
  { samples, feedback, wet }: DelaySettings,
) {
  const left = new Float32Array(samples);
  const right = new Float32Array(samples);
  const tone = new OnePole(DELAY_TONE);
  for (let i = 0; i < source.left.length; i += 1) {
    const at = i % samples;
    const fromLeft = left[at];
    const fromRight = right[at];
    const input = (source.left[i] + source.right[i]) * 0.5;
    left[at] = input + tone.run(fromRight) * feedback;
    right[at] = fromLeft;
    target.left[i] += fromLeft * wet;
    target.right[i] += fromRight * wet;
  }
}

export function saturate(samples: Float32Array, drive: number): void {
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.tanh(samples[i] * drive) / norm;
}
