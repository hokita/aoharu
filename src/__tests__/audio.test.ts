import { describe, expect, it } from 'vitest';
import { bgmLoop, type MelodyNote, melodyToEvents, noteFreq } from '../audio/music';
import { rebasePassStart } from '../audio/player';
import { FLAP, GAME_OVER, SCORE } from '../audio/sfx';
import * as snowSfx from '../audio/snowSfx';
import { initialFlow, type SnowFlow } from '../core/snow/flow';

describe('noteFreq', () => {
  it('tunes A4 to 440 Hz', () => {
    expect(noteFreq('A4')).toBeCloseTo(440);
  });

  it('doubles frequency per octave', () => {
    expect(noteFreq('A5')).toBeCloseTo(880);
    expect(noteFreq('A3')).toBeCloseTo(220);
  });

  it('handles sharps in equal temperament', () => {
    expect(noteFreq('C5')).toBeCloseTo(523.25, 1);
    expect(noteFreq('F#4')).toBeCloseTo(369.99, 1);
  });
});

describe('melodyToEvents', () => {
  const melody: MelodyNote[] = [
    { pitch: 'C5', beats: 1 },
    { pitch: 'E5', beats: 0.5 },
    { pitch: null, beats: 0.5 },
    { pitch: 'G5', beats: 2 },
  ];

  it('places notes back to back at the given tempo', () => {
    const { events } = melodyToEvents(melody, 120);
    expect(events.map((e) => e.time)).toEqual([0, 0.5, 1]);
    expect(events.map((e) => e.duration)).toEqual([0.5, 0.25, 1]);
  });

  it('converts pitches to frequencies and skips rests', () => {
    const { events } = melodyToEvents(melody, 120);
    expect(events).toHaveLength(3);
    expect(events[0].freq).toBeCloseTo(noteFreq('C5'));
    expect(events[2].freq).toBeCloseTo(noteFreq('G5'));
  });

  it('reports the full loop duration including trailing rests', () => {
    const withTrailingRest: MelodyNote[] = [
      { pitch: 'C5', beats: 1 },
      { pitch: null, beats: 1 },
    ];
    expect(melodyToEvents(withTrailingRest, 120).duration).toBeCloseTo(1);
    expect(melodyToEvents(melody, 120).duration).toBeCloseTo(2);
  });
});

describe('sound effects', () => {
  const all = { FLAP, SCORE, GAME_OVER, ...snowSfx.SNOW_CUES };

  it('keeps every tone short, audible, and sanely bounded', () => {
    for (const tones of Object.values(all)) {
      expect(tones.length).toBeGreaterThan(0);
      for (const t of tones) {
        expect(t.time).toBeGreaterThanOrEqual(0);
        expect(t.duration).toBeGreaterThan(0);
        expect(t.time + t.duration).toBeLessThanOrEqual(1);
        expect(t.gain).toBeGreaterThan(0);
        expect(t.gain).toBeLessThanOrEqual(0.5);
        for (const f of [t.freqStart, t.freqEnd]) {
          expect(f).toBeGreaterThanOrEqual(50);
          expect(f).toBeLessThanOrEqual(4000);
        }
      }
    }
  });

  it('flap sweeps upward', () => {
    for (const t of FLAP) expect(t.freqEnd).toBeGreaterThan(t.freqStart);
  });

  it('score plays two rising coin notes', () => {
    expect(SCORE).toHaveLength(2);
    expect(SCORE[1].time).toBeGreaterThan(SCORE[0].time);
    expect(SCORE[1].freqStart).toBeGreaterThan(SCORE[0].freqStart);
  });

  it('game over falls in pitch from start to finish', () => {
    const first = GAME_OVER[0];
    const last = GAME_OVER[GAME_OVER.length - 1];
    expect(last.freqEnd).toBeLessThan(first.freqStart);
  });
});

describe('bgmLoop', () => {
  it('compiles to a non-empty loop a few bars long', () => {
    const loop = bgmLoop();
    expect(loop.events.length).toBeGreaterThan(8);
    expect(loop.duration).toBeGreaterThan(4);
    expect(loop.duration).toBeLessThan(30);
  });

  it('never overlaps notes and fits every note inside the loop', () => {
    const loop = bgmLoop();
    let prevEnd = 0;
    for (const e of loop.events) {
      expect(e.time).toBeGreaterThanOrEqual(prevEnd - 1e-9);
      prevEnd = e.time + e.duration;
    }
    expect(prevEnd).toBeLessThanOrEqual(loop.duration + 1e-9);
  });

  it('stays in a gentle mid register', () => {
    for (const e of bgmLoop().events) {
      expect(e.freq).toBeGreaterThanOrEqual(noteFreq('C4') - 1);
      expect(e.freq).toBeLessThanOrEqual(noteFreq('C6') + 1);
    }
  });
});

describe('rebasePassStart', () => {
  it('keeps a pass start that is still in the future', () => {
    expect(rebasePassStart(12.5, 10)).toBe(12.5);
  });

  it('moves a stale pass start to just after now, never into the past', () => {
    const rebased = rebasePassStart(10, 130);
    expect(rebased).toBeGreaterThan(130);
    expect(rebased).toBeLessThan(131);
  });
});

describe('carveHiss', () => {
  it('follows the sideways speed while riding', () => {
    expect(snowSfx.carveHiss(true, 0)).toBe(0);
    expect(snowSfx.carveHiss(true, 3.5)).toBeCloseTo(0.5);
    expect(snowSfx.carveHiss(true, -7)).toBe(1);
  });

  it('is silent outside a run', () => {
    expect(snowSfx.carveHiss(false, 7)).toBe(0);
  });
});

describe('snowCues', () => {
  const flowIn = (phase: SnowFlow['phase'], newBest = false): SnowFlow => ({
    ...initialFlow(500),
    phase,
    newBest,
  });

  it('plays the start cue when a run begins', () => {
    expect(snowSfx.snowCues(flowIn('title'), flowIn('riding'))).toEqual([snowSfx.START]);
    expect(snowSfx.snowCues(flowIn('result'), flowIn('riding'))).toEqual([snowSfx.START]);
  });

  it('stays quiet when a paused run resumes', () => {
    expect(snowSfx.snowCues(flowIn('paused'), flowIn('riding'))).toEqual([]);
  });

  it('plays the crash, then the new-best cue after it, when the run ends on a best', () => {
    const cues = snowSfx.snowCues(flowIn('riding'), flowIn('result', true));
    expect(cues[0]).toEqual(snowSfx.CRASH);
    expect(cues).toHaveLength(2);
    expect(cues[1][0].time).toBeGreaterThan(snowSfx.CRASH.at(-1)?.time ?? 0);
    expect(cues[1].map((tone) => tone.freqStart)).toEqual(
      snowSfx.NEW_BEST.map((tone) => tone.freqStart),
    );
  });

  it('plays only the crash when the run ends short of the best', () => {
    expect(snowSfx.snowCues(flowIn('riding'), flowIn('result'))).toEqual([snowSfx.CRASH]);
  });
});
