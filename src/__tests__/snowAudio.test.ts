import { describe, expect, it } from 'vitest';

import type { ToneSpec } from '../audio/sfx';
import { type AudioPort, SnowAudio } from '../audio/snowAudio';
import { CRASH, NEW_BEST, START } from '../audio/snowSfx';
import { initialFlow, type SnowFlow } from '../core/snow/flow';

function fakePort() {
  const calls: string[] = [];
  const played: ToneSpec[][] = [];
  const hiss: number[] = [];
  let resolveUnlock = () => {};
  const port: AudioPort = {
    unlock: () => {
      calls.push('unlock');
      return new Promise<void>((resolve) => {
        resolveUnlock = resolve;
      });
    },
    play: (tones) => {
      calls.push('play');
      played.push(tones);
    },
    setHiss: (level) => hiss.push(level),
    stop: () => calls.push('stop'),
  };
  return { port, calls, played, hiss, unlocked: () => resolveUnlock() };
}

const at = (phase: SnowFlow['phase'], extra: Partial<SnowFlow> = {}): SnowFlow => ({
  ...initialFlow(null),
  phase,
  ...extra,
});
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('SnowAudio', () => {
  it('waits for the context to resume before playing the start cue', async () => {
    const fake = fakePort();
    const audio = new SnowAudio(fake.port);
    audio.action('start');
    audio.phaseChanged(at('title'), at('riding'));
    await settle();
    expect(fake.calls[0]).toBe('unlock');
    expect(fake.played).toEqual([]);
    fake.unlocked();
    await settle();
    expect(fake.played).toEqual([START]);
  });

  it('resumes the context again when a paused run resumes', () => {
    const fake = fakePort();
    const audio = new SnowAudio(fake.port);
    audio.action('start');
    audio.action('resume');
    audio.action('menu');
    expect(fake.calls.filter((call) => call === 'unlock')).toHaveLength(2);
  });

  it('cuts the scheduled fanfare when a quick retry starts the next run', async () => {
    const fake = fakePort();
    const audio = new SnowAudio(fake.port);
    audio.phaseChanged(at('riding'), at('result', { newBest: true }));
    await settle();
    audio.action('start');
    audio.phaseChanged(at('result'), at('riding'));
    fake.unlocked();
    await settle();
    expect(fake.calls).toEqual(['play', 'play', 'unlock', 'stop', 'play']);
    expect(fake.played.at(-1)).toEqual(START);
  });

  it('drops cues still waiting when the scene shuts down', async () => {
    const fake = fakePort();
    const audio = new SnowAudio(fake.port);
    audio.action('start');
    audio.phaseChanged(at('title'), at('riding'));
    audio.shutdown();
    fake.unlocked();
    await settle();
    expect(fake.played).toEqual([]);
  });

  it('stops every sound when the scene shuts down', () => {
    const fake = fakePort();
    new SnowAudio(fake.port).shutdown();
    expect(fake.calls).toEqual(['stop']);
  });

  it('silences the hiss the moment the run pauses, as when the tab is hidden', () => {
    const fake = fakePort();
    const audio = new SnowAudio(fake.port);
    audio.frame(at('riding', { ride: { ...initialFlow(null).ride, vx: 7 } }));
    audio.phaseChanged(at('riding'), at('paused'));
    expect(fake.hiss).toEqual([1, 0]);
  });

  it('hisses only while riding', () => {
    const fake = fakePort();
    const audio = new SnowAudio(fake.port);
    const carving = { ...initialFlow(null).ride, vx: 7 };
    audio.frame(at('result', { ride: carving }));
    audio.frame(at('riding', { ride: carving }));
    expect(fake.hiss).toEqual([0, 1]);
  });

  it('plays the crash and the new-best cue when a run ends on a best', async () => {
    const fake = fakePort();
    const audio = new SnowAudio(fake.port);
    audio.phaseChanged(at('riding'), at('result', { newBest: true }));
    await settle();
    expect(fake.played[0]).toEqual(CRASH);
    expect(fake.played[1].map((tone) => tone.freqStart)).toEqual(
      NEW_BEST.map((tone) => tone.freqStart),
    );
  });
});
