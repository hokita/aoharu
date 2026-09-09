// The one thing tone data cannot be checked for by reading it: that the
// player can actually schedule it. Web Audio throws on an exponential ramp to
// zero and reorders nothing, so a cue shorter than the envelope's own attack
// would build a gain curve that runs backwards — audible as a click, or as
// silence, on a device none of the other tests run on.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as lifeSfx from '../audio/lifeSfx';
import { bgmLoop, lifeBgmLoop, type Melody } from '../audio/music';
import type { ToneSpec } from '../audio/sfx';
import { FLAP, GAME_OVER, SCORE } from '../audio/sfx';

/** One AudioParam's automation, in the order it was written. */
class FakeParam {
  readonly events: { kind: 'set' | 'ramp'; value: number; time: number }[] = [];

  setValueAtTime(value: number, time: number): this {
    this.events.push({ kind: 'set', value, time });
    return this;
  }

  exponentialRampToValueAtTime(value: number, time: number): this {
    // What the real API does, and the whole reason this stub exists.
    if (value <= 0) throw new RangeError('exponential ramp to zero');
    this.events.push({ kind: 'ramp', value, time });
    return this;
  }
}

class FakeNode {
  disconnected = false;

  connect(destination: FakeNode): FakeNode {
    return destination;
  }
  disconnect(): void {
    this.disconnected = true;
  }
}

class FakeOscillator extends FakeNode {
  type = 'sine';
  readonly frequency = new FakeParam();
  started: number | null = null;
  stopped: number | null = null;

  start(time: number): void {
    this.started = time;
  }
  stop(time: number): void {
    this.stopped = time;
  }
}

class FakeGain extends FakeNode {
  readonly gain = new FakeParam();
}

class FakeAudioContext {
  static last: FakeAudioContext | null = null;

  state = 'running';
  currentTime = 12.5; // not zero: cue times are offsets from "now"
  readonly destination = new FakeNode();
  readonly oscillators: FakeOscillator[] = [];
  readonly gains: FakeGain[] = [];

  constructor() {
    FakeAudioContext.last = this;
  }

  createOscillator(): FakeOscillator {
    const osc = new FakeOscillator();
    this.oscillators.push(osc);
    return osc;
  }

  createGain(): FakeGain {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }

  resume(): void {
    this.state = 'running';
  }
}

/** Every cue the two games can fire. */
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
};

let playSfx: (tones: ToneSpec[]) => void;
let startBgm: (loop?: Melody) => void;
let stopBgm: () => void;
let stopSfx: () => void;
let unlockAudio: () => void;
let audioReady: () => boolean;

beforeEach(async () => {
  // player.ts caches its AudioContext for the life of the module, so each
  // test needs its own module instance to get its own stub.
  vi.resetModules();
  FakeAudioContext.last = null;
  vi.stubGlobal('window', {});
  vi.stubGlobal('AudioContext', FakeAudioContext);
  ({ playSfx, startBgm, stopBgm, stopSfx, unlockAudio, audioReady } = await import(
    '../audio/player'
  ));
  unlockAudio(); // the gesture every game makes before its first sound
});

afterEach(() => {
  // The loop re-arms itself on a timer; leave one running and it fires into
  // the next test's module.
  stopBgm();
});

describe('playSfx', () => {
  // One context serves the whole session — player.ts creates it once — so the
  // count is cumulative, and the cue that schedules the wrong number of
  // voices is the one whose name this fails under.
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

  // The envelope attacks over a fixed 12ms; a cue shorter than that would ask
  // for a rise that ends after the fall it precedes.
  it('builds a gain envelope that runs forwards', () => {
    for (const [name, tones] of Object.entries(cues)) {
      playSfx(tones);
      const ac = FakeAudioContext.last as FakeAudioContext;
      // One envelope per voice. The shared bus is a gain too, but it carries
      // a flat level rather than automation, so it is not one of these.
      const envelopes = ac.gains.filter((gain) => gain.gain.events.length > 0);
      expect(envelopes, name).toHaveLength(ac.oscillators.length);

      for (const gain of envelopes) {
        const times = gain.gain.events.map((e) => e.time);
        expect(times, name).toHaveLength(3); // silence, attack, release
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

  // No AudioContext at all — a browser too old, or the module imported by a
  // test — must be a quiet no-op rather than a crash inside a scene's tween.
  it('does nothing when the platform has no audio', async () => {
    vi.resetModules();
    vi.stubGlobal('AudioContext', undefined);
    const { playSfx: silent } = await import('../audio/player');

    expect(() => silent(lifeSfx.GOAL_FANFARE)).not.toThrow();
  });
});

// The autoplay policy is not the whole of it. A context built outside a
// gesture is born suspended and its clock does not advance, so anything
// scheduled against it queues at the same instant and fires together the
// moment a tap resumes it. 人生ゲーム reaches this: a reload into a room
// already playing opens the board with no tap at all, and Firestore
// snapshots then replay every throw, hop and stinger of a turn nobody here
// touched. So the output stays shut until a gesture opens it, and the cues
// that would have piled up are simply not scheduled.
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

  // The cues that were dropped stay dropped: the gesture opens the output for
  // what comes next, it does not flush a backlog into one burst.
  it('plays only what comes after the gesture', () => {
    playSfx(lifeSfx.RESULT_FANFARE);
    unlockAudio();

    playSfx(lifeSfx.HOP);

    expect(FakeAudioContext.last?.oscillators).toHaveLength(lifeSfx.HOP.length);
  });
});

// The same frozen clock reached the other way. Once a gesture has opened the
// output the context is non-null for the rest of the session, but the browser
// can suspend it behind our back — a backgrounded tab, an iOS interruption —
// and 人生ゲーム goes on being driven by Firestore snapshots the whole time.
// Scheduling into that is the original pile-up with an extra step.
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

  // The gesture that resumes it is also the one that re-opens the output, so
  // nothing is lost past the suspension itself.
  it('takes cues again once a gesture resumes it', () => {
    suspend();
    unlockAudio();

    playSfx(lifeSfx.HOP);

    expect(audioReady()).toBe(true);
    expect(FakeAudioContext.last?.oscillators).toHaveLength(lifeSfx.HOP.length);
  });
});

// A cue is many voices spread over up to 1.6s, each scheduled the moment it
// is asked for. A guard at the asking can only stop the next cue, never the
// one already in the air — so the error latch needs something to pull.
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
    // The bus is the first gain built by that call, and it is a live one —
    // scheduling into the disconnected old bus would be silence.
    expect(ac.gains[gains].disconnected).toBe(false);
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
    expect(city.events.length).not.toBe(bgmLoop().events.length); // else it proves nothing
  });

  // What LifeScene's stage swap is built on: a second call cannot layer a
  // theme over the one already playing, so the swap must stop first.
  it('refuses to start a second loop over the first', () => {
    startBgm(lifeBgmLoop(0));
    const playing = voices();

    startBgm(lifeBgmLoop(4));

    expect(voices()).toBe(playing);
  });

  // By the notes, not the count: 校舎 and キャンパス happen to compile to the
  // same number of events, so counting voices would pass just as well against
  // a startBgm that ignored its argument and replayed the first loop — which
  // is precisely the regression syncBgm exists to prevent (大学 keeping the
  // schoolyard's tune for the rest of the match).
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

  // The other half of the same guard: the first loop really was the first
  // theme, so the assertion above compares two different tunes.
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
