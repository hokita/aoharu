import { LAYERS, type Layer, type Phrase, stemKey, stemsOf } from './arrangement.ts';
import { type Clock, type PhraseStart, schedule, startClock } from './clock.ts';
import { type MixTargets, type MusicInput, mixTargets } from './reactions.ts';
import { createSfx, type Sfx } from './sfx.ts';
import type { StemStore } from './stemStore.ts';

const TICK_MS = 100;
const LAYER_RAMP = 0.15;
const CLOSING_RAMP = 0.04;
const OPENING_RAMP = 0.1;
const stayHeldUntilNextGesture = () => {};

export type Music = {
  play: () => void;
  hold: () => void;
  setOutput: (gain: number) => void;
  sfx: Sfx;
  dispose: () => void;
};

function buildGraph(context: AudioContext) {
  const output = context.createGain();
  const level = context.createGain();
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.ratio.value = 4;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = mixTargets({ phase: 'ready', speed: 0, paused: false }).cutoff;
  filter.connect(compressor).connect(level).connect(output).connect(context.destination);
  const layers = Object.fromEntries(
    LAYERS.map((layer) => {
      const gain = context.createGain();
      gain.connect(filter);
      return [layer, gain];
    }),
  );
  return { output, level, filter, layers: (layer: Layer) => layers[layer] };
}

export function createMusic(stems: StemStore, input: () => MusicInput): Music {
  const context = new AudioContext({ latencyHint: 'playback' });
  const graph = buildGraph(context);
  const sfx = createSfx(context, graph.output, stems);
  let clock: Clock | null = null;
  let applied: MixTargets | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const stemsReady = (phrase: Phrase) =>
    stemsOf(phrase).every((stem) => stems.buffer(context, stemKey(stem)) !== null);

  const startPhrase = ({ at, phrase }: PhraseStart) => {
    for (const stem of stemsOf(phrase)) {
      const buffer = stems.buffer(context, stemKey(stem));
      if (!buffer) continue;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(graph.layers(stem.layer));
      source.start(at);
    }
  };

  const ramp = (param: AudioParam, from: number | undefined, to: number, up: number, down = up) => {
    if (from === to) return;
    param.setTargetAtTime(to, context.currentTime, from !== undefined && to < from ? down : up);
  };

  const react = (targets: MixTargets) => {
    for (const layer of LAYERS) {
      ramp(graph.layers(layer).gain, applied?.layers[layer], targets.layers[layer], LAYER_RAMP);
    }
    ramp(graph.filter.frequency, applied?.cutoff, targets.cutoff, OPENING_RAMP, CLOSING_RAMP);
    ramp(graph.level.gain, applied?.level, targets.level, OPENING_RAMP * 2, CLOSING_RAMP);
    applied = targets;
  };

  const tick = () => {
    if (context.state !== 'running') return;
    const now = input();
    react(mixTargets(now));
    const next = schedule(
      clock ?? startClock(context.currentTime),
      context.currentTime,
      now.phase !== 'ready',
      stemsReady,
    );
    clock = next.clock;
    next.starts.forEach(startPhrase);
  };

  return {
    play: () => {
      context.resume().then(tick, stayHeldUntilNextGesture);
      timer ??= setInterval(tick, TICK_MS);
    },
    hold: () => {
      sfx.silence();
      void context.suspend();
    },
    setOutput: (gain) => {
      graph.output.gain.setTargetAtTime(gain, context.currentTime, LAYER_RAMP / 3);
    },
    sfx,
    dispose: () => {
      if (timer !== null) clearInterval(timer);
      void context.close();
    },
  };
}
