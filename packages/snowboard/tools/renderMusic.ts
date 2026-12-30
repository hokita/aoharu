import { writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';

import { INTRO, LOOP, RENDER_ORDER, stemKey } from '../src/audio/arrangement.ts';
import { type Stereo, stereo } from '../src/audio/dsp/buffer.ts';
import { decibels, mixPhrase, peakOf, rmsOf } from '../src/audio/mix.ts';
import { renderStem } from '../src/audio/stems.ts';
import { PHRASE_SECONDS, SAMPLE_RATE } from '../src/audio/theory.ts';
import { encodeWav } from './wav.ts';

const [out, secondsArgument = '30'] = process.argv.slice(2);
if (!out) {
  process.stderr.write('usage: node tools/renderMusic.ts <out.wav> [seconds]\n');
  process.exit(1);
}
const seconds = Number(secondsArgument);
const report = (line: string) => process.stdout.write(`${line}\n`);
const level = (part: Stereo) =>
  `rms ${decibels(rmsOf(part)).toFixed(1)} dBFS, peak ${decibels(peakOf(part)).toFixed(1)} dBFS`;

const began = performance.now();
const stems = new Map(RENDER_ORDER.map((stem) => [stemKey(stem), renderStem(stem)]));
report(`rendered ${stems.size} stems in ${Math.round(performance.now() - began)} ms`);
for (const [key, stem] of stems) report(`${key.padEnd(12)} ${level(stem)}`);

const phraseFrames = Math.round(PHRASE_SECONDS * SAMPLE_RATE);
const phrases = Math.ceil(seconds / PHRASE_SECONDS);
const song = stereo(phrases * phraseFrames);
for (let index = 0; index < phrases; index += 1) {
  const phrase = index === 0 ? INTRO : LOOP[(index - 1) % LOOP.length];
  const mixed = mixPhrase(phrase, stems);
  report(`${String(index).padStart(2)} ${phrase.section.padEnd(6)} ${level(mixed)}`);
  song.left.set(mixed.left, index * phraseFrames);
  song.right.set(mixed.right, index * phraseFrames);
}
const frames = Math.round(seconds * SAMPLE_RATE);
const clip = { left: song.left.subarray(0, frames), right: song.right.subarray(0, frames) };
await writeFile(out, encodeWav(clip, SAMPLE_RATE));
report(`wrote ${seconds} s to ${out}: ${level(clip)}`);
