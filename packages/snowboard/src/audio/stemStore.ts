import type { Stereo } from './dsp/buffer.ts';
import { parseStemMessage } from './stemMessage.ts';
import { SAMPLE_RATE } from './theory.ts';

export type StemStore = {
  buffer: (context: BaseAudioContext, key: string) => AudioBuffer | null;
  dispose: () => void;
};

export function startStemWorker(): StemStore {
  const rendered = new Map<string, Stereo>();
  const buffers = new Map<string, AudioBuffer>();
  const worker = new Worker(new URL('./renderWorker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<unknown>) => {
    const stem = parseStemMessage(event.data);
    if (stem) rendered.set(stem.key, stem);
  };

  const buffer = (context: BaseAudioContext, key: string) => {
    const ready = buffers.get(key);
    if (ready) return ready;
    const stem = rendered.get(key);
    if (!stem) return null;
    const made = context.createBuffer(2, stem.left.length, SAMPLE_RATE);
    made.copyToChannel(new Float32Array(stem.left), 0);
    made.copyToChannel(new Float32Array(stem.right), 1);
    buffers.set(key, made);
    rendered.delete(key);
    return made;
  };

  return { buffer, dispose: () => worker.terminate() };
}
