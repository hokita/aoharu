// Thin Web Audio adapter — the only file that touches AudioContext. Everything
// it plays is described by the pure specs in sfx.ts / music.ts.
import { bgmLoop, type Melody } from './music';
import type { ToneSpec } from './sfx';

const BGM_VOLUME = 0.07;
const BGM_NOTE_GAP = 0.02; // shave note tails so the melody stays plucky

let ctx: AudioContext | null = null;

/**
 * Opens the audio output. Call only from a user gesture — a tap, a press.
 *
 * Nothing else in this module creates the context, and that is the point. A
 * context built outside a gesture is born suspended and its clock does not
 * advance, so everything scheduled against it queues at the same instant and
 * fires together the moment a later tap resumes it. 人生ゲーム reaches
 * exactly that: a reload into a room already playing opens the board with no
 * tap at all, and Firestore snapshots then replay a turn — throw, hops,
 * stinger — that nobody at this device touched. Sounds asked for before the
 * gesture are dropped rather than deferred; there is no backlog to flush.
 *
 * Idempotent, and safe to call on every gesture: after the first it only
 * resumes a context the browser suspended behind our back (a backgrounded
 * tab, an iOS interruption).
 */
export function unlockAudio(): void {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
}

/**
 * Whether the output is open *and running* — see `unlockAudio`.
 *
 * Running, not merely built: once a gesture has opened it the context is
 * non-null for the rest of the session, but the browser can suspend it behind
 * our back — a backgrounded tab, an iOS interruption — and 人生ゲーム goes on
 * being driven by Firestore snapshots the whole time. A suspended context's
 * clock is frozen exactly as a never-opened one's is, so scheduling into it
 * is the same pile-up by a longer road.
 */
export function audioReady(): boolean {
  return ctx !== null && ctx.state === 'running';
}

function context(): AudioContext | null {
  return audioReady() ? ctx : null;
}

/**
 * The bus every effect is scheduled through, so there is something to pull
 * when the board dies.
 *
 * A cue is many voices spread over as much as 1.6s, each handed to the clock
 * the moment it is asked for. A guard where cues are *asked for* can only
 * stop the next one, never the one already in the air — so a fanfare that
 * began just before a corrupt snapshot would go on ringing over 「エラー」.
 * The music has had a gain of its own from the start, for the same reason;
 * this gives the effects one too.
 */
let sfxOut: GainNode | null = null;

function sfxBus(ac: AudioContext): GainNode {
  if (sfxOut === null) {
    sfxOut = ac.createGain();
    sfxOut.gain.value = 1;
    sfxOut.connect(ac.destination);
  }
  return sfxOut;
}

/** Cuts every effect already scheduled. The next one builds a fresh bus. */
export function stopSfx(): void {
  sfxOut?.disconnect();
  sfxOut = null;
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
