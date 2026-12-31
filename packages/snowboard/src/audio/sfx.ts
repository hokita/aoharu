import type { StemStore } from './stemStore.ts';
import type { Cue } from './trickCues.ts';
import { soundKey } from './trickSounds.ts';

const SFX_LEVEL = 0.5;
const SCRAPE_RAMP = 0.05;

export function isAudible(state: AudioContextState): boolean {
  return state === 'running';
}

type Stoppable = { stop: () => void };

export function voices<V extends Stoppable>() {
  const playing = new Set<V>();
  return {
    add: (voice: V) => {
      playing.add(voice);
    },
    ended: (voice: V) => {
      playing.delete(voice);
    },
    stopAll: () => {
      for (const voice of playing) voice.stop();
      playing.clear();
    },
  };
}

export type Sfx = {
  play: (cue: Cue) => void;
  scrape: (rate: number | null) => void;
  silence: () => void;
};

export function createSfx(context: AudioContext, destination: AudioNode, stems: StemStore): Sfx {
  const bus = context.createGain();
  bus.gain.value = SFX_LEVEL;
  bus.connect(destination);
  let loop: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  const shots = voices<AudioBufferSourceNode>();

  const play = (cue: Cue) => {
    if (!isAudible(context.state)) return;
    const buffer = stems.buffer(context, soundKey(cue));
    if (!buffer) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(bus);
    source.addEventListener('ended', () => shots.ended(source));
    shots.add(source);
    source.start();
  };

  const stopScrape = (now: number) => {
    if (!loop) return;
    loop.gain.gain.setTargetAtTime(0, now, SCRAPE_RAMP);
    loop.source.stop(now + SCRAPE_RAMP * 6);
    shots.add(loop.source);
    loop = null;
  };

  const startScrape = (now: number, rate: number) => {
    const buffer = stems.buffer(context, soundKey('scrape'));
    if (!buffer) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, now, SCRAPE_RAMP);
    source.connect(gain).connect(bus);
    source.addEventListener('ended', () => shots.ended(source));
    source.start();
    loop = { source, gain };
  };

  const scrape = (rate: number | null) => {
    const now = context.currentTime;
    if (rate === null || !isAudible(context.state)) stopScrape(now);
    else if (loop) loop.source.playbackRate.setTargetAtTime(rate, now, SCRAPE_RAMP);
    else startScrape(now, rate);
  };

  const silence = () => {
    shots.stopAll();
    loop?.source.stop();
    loop = null;
  };

  return { play, scrape, silence };
}
