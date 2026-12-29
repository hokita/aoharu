import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as lifeSfx from '../audio/lifeSfx';
import { bgmLoop, lifeBgmLoop, type Melody } from '../audio/music';
import { HISS_MAX_GAIN } from '../audio/player';
import type { ToneSpec } from '../audio/sfx';
import { FLAP, GAME_OVER, SCORE } from '../audio/sfx';
import { SNOW_CUES } from '../audio/snowSfx';
import { FakeAudioContext, type FakeGain } from './fakeAudioContext';

const cues: Record<string, ToneSpec[]> = {
  FLAP,
  SCORE,
  GAME_OVER,
  TICK: lifeSfx.TICK,
  THROW: lifeSfx.THROW,
  DIE_LAND: lifeSfx.DIE_LAND,
  HOP: lifeSfx.HOP,
  LAND: lifeSfx.LAND,
  CARD: lifeSfx.CARD,
  SHIELD: lifeSfx.SHIELD,
  great: lifeSfx.TIER_STINGER.great,
  good: lifeSfx.TIER_STINGER.good,
  bad: lifeSfx.TIER_STINGER.bad,
  terrible: lifeSfx.TIER_STINGER.terrible,
  EXAM_PASS: lifeSfx.EXAM_PASS,
  EXAM_FAIL: lifeSfx.EXAM_FAIL,
  GOAL_FANFARE: lifeSfx.GOAL_FANFARE,
  WEDDING: lifeSfx.WEDDING,
  BABY: lifeSfx.BABY,
  RESULT_FANFARE: lifeSfx.RESULT_FANFARE,
  ...SNOW_CUES,
};

let playSfx: (tones: ToneSpec[]) => void;
let startBgm: (loop?: Melody) => void;
let stopBgm: () => void;
let stopSfx: () => void;
let unlockAudio: () => Promise<void>;
let setHiss: (level: number) => void;
let audioReady: () => boolean;

beforeEach(async () => {
  vi.resetModules();
  FakeAudioContext.last = null;
  vi.stubGlobal('window', {});
  vi.stubGlobal('AudioContext', FakeAudioContext);
  ({ playSfx, startBgm, stopBgm, stopSfx, unlockAudio, audioReady, setHiss } = await import(
    '../audio/player'
  ));
  unlockAudio();
});

afterEach(() => {
  stopBgm();
});

describe('playSfx', () => {
  it('schedules one voice per tone, every cue in both games', () => {
    let scheduled = 0;
    for (const [name, tones] of Object.entries(cues)) {
      playSfx(tones);
      scheduled += tones.length;

      expect(FakeAudioContext.last?.oscillators, name).toHaveLength(scheduled);
    }
  });

  it('starts every voice before it stops it', () => {
    for (const [name, tones] of Object.entries(cues)) {
      playSfx(tones);
      for (const osc of FakeAudioContext.last?.oscillators ?? []) {
        expect(osc.started, name).not.toBeNull();
        expect(osc.stopped ?? 0, name).toBeGreaterThan(osc.started ?? 0);
      }
    }
  });

  it('builds a gain envelope that runs forwards', () => {
    for (const [name, tones] of Object.entries(cues)) {
      playSfx(tones);
      const ac = FakeAudioContext.last as FakeAudioContext;
      const envelopes = ac.gains.filter((gain) => gain.gain.events.length > 0);
      expect(envelopes, name).toHaveLength(ac.oscillators.length);

      for (const gain of envelopes) {
        const times = gain.gain.events.map((e) => e.time);
        expect(times, name).toHaveLength(3);
        expect(times[1], name).toBeGreaterThan(times[0]);
        expect(times[2], name).toBeGreaterThan(times[1]);
      }
    }
  });

  it('places each tone at its own offset from now', () => {
    const context = () => FakeAudioContext.last as FakeAudioContext;
    playSfx(lifeSfx.RESULT_FANFARE);

    const starts = context().oscillators.map((osc) => osc.started);

    expect(starts).toEqual(lifeSfx.RESULT_FANFARE.map((t) => context().currentTime + t.time));
  });

  it('does nothing when the platform has no audio', async () => {
    vi.resetModules();
    vi.stubGlobal('AudioContext', undefined);
    const { playSfx: silent } = await import('../audio/player');

    expect(() => silent(lifeSfx.GOAL_FANFARE)).not.toThrow();
  });
});

describe('before a gesture', () => {
  beforeEach(async () => {
    vi.resetModules();
    FakeAudioContext.last = null;
    ({ playSfx, startBgm, stopBgm, stopSfx, unlockAudio, audioReady } = await import(
      '../audio/player'
    ));
  });

  it('reports the output shut, and opens it only on the gesture', () => {
    expect(audioReady()).toBe(false);

    unlockAudio();

    expect(audioReady()).toBe(true);
  });

  it('resumes a context the system interrupted, and settles once it runs', async () => {
    await unlockAudio();
    const ac = FakeAudioContext.last;
    if (ac === null) throw new Error('no AudioContext was built');
    ac.state = 'interrupted';
    expect(audioReady()).toBe(false);
    await unlockAudio();
    expect(audioReady()).toBe(true);
  });

  it('builds no AudioContext at all for a replayed cue', () => {
    playSfx(lifeSfx.THROW);
    playSfx(lifeSfx.HOP);
    playSfx(lifeSfx.TIER_STINGER.terrible);

    expect(FakeAudioContext.last).toBeNull();
  });

  it('starts no loop either', () => {
    startBgm(lifeBgmLoop(0));

    expect(FakeAudioContext.last).toBeNull();
  });

  it('plays only what comes after the gesture', () => {
    playSfx(lifeSfx.RESULT_FANFARE);
    unlockAudio();

    playSfx(lifeSfx.HOP);

    expect(FakeAudioContext.last?.oscillators).toHaveLength(lifeSfx.HOP.length);
  });
});

describe('while the browser has suspended the context', () => {
  const suspend = (): void => {
    const ac = FakeAudioContext.last as FakeAudioContext;
    ac.state = 'suspended';
  };

  it('reports the output shut again', () => {
    expect(audioReady()).toBe(true);

    suspend();

    expect(audioReady()).toBe(false);
  });

  it('drops cues rather than queueing them against a frozen clock', () => {
    const before = FakeAudioContext.last?.oscillators.length ?? 0;
    suspend();

    playSfx(lifeSfx.THROW);
    playSfx(lifeSfx.HOP);

    expect(FakeAudioContext.last?.oscillators).toHaveLength(before);
  });

  it('starts no loop against it either', () => {
    suspend();

    startBgm(lifeBgmLoop(0));

    expect(FakeAudioContext.last?.oscillators).toHaveLength(0);
  });

  it('takes cues again once a gesture resumes it', () => {
    suspend();
    unlockAudio();

    playSfx(lifeSfx.HOP);

    expect(audioReady()).toBe(true);
    expect(FakeAudioContext.last?.oscillators).toHaveLength(lifeSfx.HOP.length);
  });
});

describe('stopSfx', () => {
  it('cuts a cue already scheduled', () => {
    playSfx(lifeSfx.GOAL_FANFARE);
    const bus = FakeAudioContext.last?.gains[0] as FakeGain;

    stopSfx();

    expect(bus.disconnected).toBe(true);
  });

  it('leaves the tune alone — the two have their own outputs', () => {
    startBgm(lifeBgmLoop(0));
    const bgmBus = FakeAudioContext.last?.gains[0] as FakeGain;

    stopSfx();

    expect(bgmBus.disconnected).toBe(false);
  });

  it('takes cues again afterwards, on a fresh output', () => {
    playSfx(lifeSfx.HOP);
    stopSfx();
    const ac = FakeAudioContext.last as FakeAudioContext;
    const voices = ac.oscillators.length;
    const gains = ac.gains.length;

    playSfx(lifeSfx.LAND);

    expect(ac.oscillators).toHaveLength(voices + lifeSfx.LAND.length);
    expect(ac.gains[gains].disconnected).toBe(false);
  });
});

describe('setHiss', () => {
  const context = () => {
    const ac = FakeAudioContext.last;
    if (ac === null) throw new Error('no AudioContext was built');
    return ac;
  };
  const hissGain = () => {
    const gain = context().gains.at(-1);
    if (gain === undefined) throw new Error('no gain node was built');
    return gain;
  };

  it('starts one looping noise voice at the asked level', () => {
    setHiss(0.5);
    expect(context().sources).toHaveLength(1);
    expect(context().sources[0].loop).toBe(true);
    expect(context().sources[0].started).not.toBeNull();
    expect(hissGain().gain.events.at(-1)?.value).toBeCloseTo(0.5 * HISS_MAX_GAIN);
  });

  it('reuses the same voice as the level changes', () => {
    setHiss(0.5);
    setHiss(1);
    setHiss(0);
    expect(context().sources).toHaveLength(1);
    expect(hissGain().gain.events.at(-1)?.value).toBe(0);
  });

  it('keeps the level within 0 and 1', () => {
    setHiss(4);
    expect(hissGain().gain.events.at(-1)?.value).toBeCloseTo(HISS_MAX_GAIN);
  });

  it('stops the noise voice with stopSfx, as the scene does on shutdown', () => {
    setHiss(1);
    const source = context().sources[0];
    stopSfx();
    expect(source.stopped).not.toBeNull();
    setHiss(1);
    expect(context().sources).toHaveLength(2);
  });

  it('starts nothing before a gesture', async () => {
    vi.resetModules();
    FakeAudioContext.last = null;
    const player = await import('../audio/player');
    player.setHiss(1);
    expect(FakeAudioContext.last).toBeNull();
  });
});

describe('startBgm', () => {
  const voices = (): number => FakeAudioContext.last?.oscillators.length ?? 0;

  it('plays the bird game’s loop when asked for no particular one', () => {
    startBgm();

    expect(voices()).toBe(bgmLoop().events.length);
  });

  it('plays the loop it is handed', () => {
    const city = lifeBgmLoop(4);
    startBgm(city);

    expect(voices()).toBe(city.events.length);
    expect(city.events.length).not.toBe(bgmLoop().events.length);
  });

  it('refuses to start a second loop over the first', () => {
    startBgm(lifeBgmLoop(0));
    const playing = voices();

    startBgm(lifeBgmLoop(4));

    expect(voices()).toBe(playing);
  });

  it('takes the new theme once the old one has been stopped', () => {
    startBgm(lifeBgmLoop(0));
    const school = voices();
    stopBgm();

    startBgm(lifeBgmLoop(3));

    const campus = FakeAudioContext.last?.oscillators.slice(school) ?? [];
    expect(campus.map((osc) => osc.frequency.events[0]?.value)).toEqual(
      lifeBgmLoop(3).events.map((e) => e.freq),
    );
  });

  it('plays each theme’s own notes', () => {
    startBgm(lifeBgmLoop(0));

    const played = FakeAudioContext.last?.oscillators ?? [];
    expect(played.map((osc) => osc.frequency.events[0]?.value)).toEqual(
      lifeBgmLoop(0).events.map((e) => e.freq),
    );
    expect(lifeBgmLoop(0).events.map((e) => e.freq)).not.toEqual(
      lifeBgmLoop(3).events.map((e) => e.freq),
    );
  });
});
