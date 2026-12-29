import { bgmLoop, type Melody } from './music';
import type { ToneSpec } from './sfx';
import { HISS_MAX_GAIN } from './snowSfx';

const BGM_VOLUME = 0.07;
const BGM_NOTE_GAP = 0.02;
const HISS_LOOP_S = 1;
const HISS_FREQUENCY = 2800;
const HISS_Q = 0.7;
const HISS_SMOOTHING_S = 0.05;

let ctx: AudioContext | null = null;

export function unlockAudio(): Promise<void> {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined')
    return Promise.resolve();
  ctx ??= new AudioContext();
  if (ctx.state === 'running') return Promise.resolve();
  return ctx.resume().catch(() => undefined);
}

export function audioReady(): boolean {
  return ctx !== null && ctx.state === 'running';
}

function context(): AudioContext | null {
  return audioReady() ? ctx : null;
}

let sfxOut: GainNode | null = null;

function sfxBus(ac: AudioContext): GainNode {
  if (sfxOut === null) {
    sfxOut = ac.createGain();
    sfxOut.gain.value = 1;
    sfxOut.connect(ac.destination);
  }
  return sfxOut;
}

interface HissVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

let hiss: HissVoice | null = null;

export function stopSfx(): void {
  hiss?.source.stop();
  hiss = null;
  sfxOut?.disconnect();
  sfxOut = null;
}

function startHiss(ac: AudioContext): HissVoice {
  const out = sfxBus(ac);
  const buffer = ac.createBuffer(1, ac.sampleRate * HISS_LOOP_S, ac.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = ac.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = HISS_FREQUENCY;
  filter.Q.value = HISS_Q;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, ac.currentTime);
  source.connect(filter).connect(gain).connect(out);
  source.start();
  return { source, gain };
}

export function setHiss(level: number): void {
  const ac = context();
  if (!ac) return;
  hiss ??= startHiss(ac);
  const target = Math.max(0, Math.min(1, level)) * HISS_MAX_GAIN;
  hiss.gain.gain.setTargetAtTime(target, ac.currentTime, HISS_SMOOTHING_S);
}

function scheduleTone(
  ac: AudioContext,
  out: AudioNode,
  wave: OscillatorType,
  freqStart: number,
  freqEnd: number,
  gain: number,
  start: number,
  end: number,
): void {
  const osc = ac.createOscillator();
  osc.type = wave;
  osc.frequency.setValueAtTime(freqStart, start);
  osc.frequency.exponentialRampToValueAtTime(freqEnd, end);

  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(env).connect(out);
  osc.start(start);
  osc.stop(end + 0.02);
}

export function playSfx(tones: ToneSpec[]): void {
  const ac = context();
  if (!ac) return;
  const now = ac.currentTime;
  const out = sfxBus(ac);
  for (const t of tones) {
    scheduleTone(
      ac,
      out,
      t.wave,
      t.freqStart,
      t.freqEnd,
      t.gain,
      now + t.time,
      now + t.time + t.duration,
    );
  }
}

export function rebasePassStart(passStart: number, now: number): number {
  return passStart >= now ? passStart : now + 0.05;
}

let bgmTimer: ReturnType<typeof setTimeout> | null = null;
let bgmOut: GainNode | null = null;

export function startBgm(loop: Melody = bgmLoop()): void {
  const ac = context();
  if (!ac || bgmOut) return;

  const out = ac.createGain();
  out.gain.value = BGM_VOLUME;
  out.connect(ac.destination);
  bgmOut = out;

  let passStart = ac.currentTime + 0.05;
  const schedulePass = (): void => {
    passStart = rebasePassStart(passStart, ac.currentTime);
    for (const e of loop.events) {
      const end = e.time + Math.max(e.duration - BGM_NOTE_GAP, 0.05);
      scheduleTone(ac, out, 'triangle', e.freq, e.freq, 1, passStart + e.time, passStart + end);
    }
    passStart += loop.duration;
    bgmTimer = setTimeout(schedulePass, (passStart - ac.currentTime - 0.5) * 1000);
  };
  schedulePass();
}

export function stopBgm(): void {
  if (bgmTimer !== null) clearTimeout(bgmTimer);
  bgmTimer = null;
  bgmOut?.disconnect();
  bgmOut = null;
}
