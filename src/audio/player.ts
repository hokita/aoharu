// Thin Web Audio adapter — the only file that touches AudioContext. Everything
// it plays is described by the pure specs in sfx.ts / music.ts.
import { bgmLoop, type Melody } from './music';
import type { ToneSpec } from './sfx';

const BGM_VOLUME = 0.07;
const BGM_NOTE_GAP = 0.02; // shave note tails so the melody stays plucky

let ctx: AudioContext | null = null;

// Lazily create and resume on first use; callers only invoke this from user
// gestures (tap to flap/start), which satisfies the autoplay policy.
function context(): AudioContext | null {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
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
  env.gain.exponentialRampToValueAtTime(gain, start + 0.012); // click-free attack
  env.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(env).connect(out);
  osc.start(start);
  osc.stop(end + 0.02);
}

export function playSfx(tones: ToneSpec[]): void {
  const ac = context();
  if (!ac) return;
  const now = ac.currentTime;
  for (const t of tones) {
    scheduleTone(
      ac,
      ac.destination,
      t.wave,
      t.freqStart,
      t.freqEnd,
      t.gain,
      now + t.time,
      now + t.time + t.duration,
    );
  }
}

// A stalled main thread (backgrounded tab) throttles timers while the audio
// clock keeps running; scheduling passes for the past would clamp every note
// to "now" and burst them all at once. Skip what was missed instead.
export function rebasePassStart(passStart: number, now: number): number {
  return passStart >= now ? passStart : now + 0.05;
}

let bgmTimer: ReturnType<typeof setTimeout> | null = null;
let bgmOut: GainNode | null = null;

/**
 * Starts a loop, defaulting to the bird game's. A caller with a tune of its
 * own — 人生ゲーム, whose theme turns over with the stage — passes it in and
 * swaps by calling `stopBgm` first: this returns early while anything is
 * already playing, so two loops can never overlap.
 */
export function startBgm(loop: Melody = bgmLoop()): void {
  const ac = context();
  if (!ac || bgmOut) return; // already playing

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
    // Re-arm shortly before this pass runs out so the loop never gaps.
    bgmTimer = setTimeout(schedulePass, (passStart - ac.currentTime - 0.5) * 1000);
  };
  schedulePass();
}

export function stopBgm(): void {
  if (bgmTimer !== null) clearTimeout(bgmTimer);
  bgmTimer = null;
  bgmOut?.disconnect(); // silences notes already scheduled
  bgmOut = null;
}
