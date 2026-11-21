import { describe, expect, it } from 'vitest';

import {
  BABY,
  CARD,
  DIE_LAND,
  EXAM_FAIL,
  EXAM_PASS,
  GOAL_FANFARE,
  HOP,
  LAND,
  PAYDAY,
  RESULT_FANFARE,
  SHIELD,
  THROW,
  TICK,
  TIER_STINGER,
  WEDDING,
} from '../audio/lifeSfx';
import {
  LIFE_THEMES,
  lifeBgmLoop,
  lifeThemeForStage,
  noteFreq,
  STAGE_THEMES,
} from '../audio/music';
import type { ToneSpec } from '../audio/sfx';
import { STAGES, TIERS } from '../core/life/board';

const cues: Record<string, { tones: ToneSpec[]; within: number }> = {
  TICK: { tones: TICK, within: 0.12 },
  HOP: { tones: HOP, within: 0.12 },
  THROW: { tones: THROW, within: 0.3 },
  DIE_LAND: { tones: DIE_LAND, within: 0.3 },
  LAND: { tones: LAND, within: 0.3 },
  CARD: { tones: CARD, within: 0.5 },
  PAYDAY: { tones: PAYDAY, within: 0.5 },
  SHIELD: { tones: SHIELD, within: 1 },
  great: { tones: TIER_STINGER.great, within: 1 },
  good: { tones: TIER_STINGER.good, within: 1 },
  bad: { tones: TIER_STINGER.bad, within: 1 },
  terrible: { tones: TIER_STINGER.terrible, within: 1 },
  EXAM_PASS: { tones: EXAM_PASS, within: 1.6 },
  EXAM_FAIL: { tones: EXAM_FAIL, within: 1.6 },
  GOAL_FANFARE: { tones: GOAL_FANFARE, within: 1.6 },
  WEDDING: { tones: WEDDING, within: 1.6 },
  BABY: { tones: BABY, within: 1.6 },
  RESULT_FANFARE: { tones: RESULT_FANFARE, within: 2 },
};

const span = (tones: ToneSpec[]): number => Math.max(...tones.map((t) => t.time + t.duration));

const loudest = (tones: ToneSpec[]): number => Math.max(...tones.map((t) => t.gain));

describe('life sound effects', () => {
  it('keeps every tone audible, sanely pitched, and inside its window', () => {
    for (const [name, { tones, within }] of Object.entries(cues)) {
      expect(tones.length, name).toBeGreaterThan(0);
      for (const t of tones) {
        expect(t.time, name).toBeGreaterThanOrEqual(0);
        expect(t.duration, name).toBeGreaterThan(0);
        expect(t.time + t.duration, name).toBeLessThanOrEqual(within);
        expect(t.gain, name).toBeGreaterThan(0);
        expect(t.gain, name).toBeLessThanOrEqual(0.5);
        for (const f of [t.freqStart, t.freqEnd]) {
          expect(f, name).toBeGreaterThanOrEqual(50);
          expect(f, name).toBeLessThanOrEqual(4000);
        }
      }
    }
  });

  it('keeps the repeating cues quieter than the ones that land once', () => {
    for (const repeated of [TICK, HOP]) {
      expect(loudest(repeated)).toBeLessThan(loudest(TIER_STINGER.great));
    }
  });

  it('rises across the payday cue', () => {
    expect(PAYDAY[PAYDAY.length - 1].freqEnd).toBeGreaterThan(PAYDAY[0].freqStart);
  });

  it('throws the die downward and lands it lower still', () => {
    expect(THROW[THROW.length - 1].freqEnd).toBeLessThan(THROW[0].freqStart);
    expect(Math.min(...DIE_LAND.map((t) => t.freqEnd))).toBeLessThan(
      Math.min(...THROW.map((t) => t.freqStart)),
    );
  });
});

describe('TIER_STINGER', () => {
  const rises = (tones: ToneSpec[]): boolean =>
    tones[tones.length - 1].freqEnd > tones[0].freqStart;

  it('has a stinger for every tier a square can deal', () => {
    expect(Object.keys(TIER_STINGER).sort()).toEqual([...TIERS].sort());
  });

  it('sends the good news up and the bad news down', () => {
    expect(rises(TIER_STINGER.great)).toBe(true);
    expect(rises(TIER_STINGER.good)).toBe(true);
    expect(rises(TIER_STINGER.bad)).toBe(false);
    expect(rises(TIER_STINGER.terrible)).toBe(false);
  });

  it('gives the extremes more room than the middle tiers', () => {
    expect(span(TIER_STINGER.great)).toBeGreaterThan(span(TIER_STINGER.good));
    expect(span(TIER_STINGER.terrible)).toBeGreaterThan(span(TIER_STINGER.bad));
  });
});

describe('verdict cues', () => {
  it('celebrates a pass upward and a fail downward', () => {
    expect(EXAM_PASS[EXAM_PASS.length - 1].freqEnd).toBeGreaterThan(EXAM_PASS[0].freqStart);
    expect(EXAM_FAIL[EXAM_FAIL.length - 1].freqEnd).toBeLessThan(EXAM_FAIL[0].freqStart);
  });

  it('gives the final result the longest fanfare', () => {
    for (const other of [EXAM_PASS, GOAL_FANFARE, WEDDING, BABY]) {
      expect(span(RESULT_FANFARE)).toBeGreaterThan(span(other));
    }
  });
});

describe('lifeThemeForStage', () => {
  it('keeps one theme through the three school years', () => {
    expect(lifeThemeForStage(1)).toBe(lifeThemeForStage(0));
    expect(lifeThemeForStage(2)).toBe(lifeThemeForStage(0));
  });

  it('turns the theme over at 大学 and again at 社会人', () => {
    expect(lifeThemeForStage(3)).not.toBe(lifeThemeForStage(2));
    expect(lifeThemeForStage(4)).not.toBe(lifeThemeForStage(3));
  });

  it('clamps a stage that names no chapter', () => {
    expect(lifeThemeForStage(-3)).toBe(lifeThemeForStage(0));
    expect(lifeThemeForStage(99)).toBe(lifeThemeForStage(STAGES.length - 1));
    expect(lifeThemeForStage(Number.NaN)).toBe(lifeThemeForStage(0));
  });

  it('names a theme this table actually holds', () => {
    for (let stage = 0; stage < STAGES.length; stage++) {
      expect(LIFE_THEMES[lifeThemeForStage(stage)]).toBeDefined();
    }
  });

  it('walks in step with STAGES — one entry per stage', () => {
    expect(STAGE_THEMES).toHaveLength(STAGES.length);
  });
});

describe('lifeBgmLoop', () => {
  const loops = LIFE_THEMES.map((_, theme) =>
    lifeBgmLoop([...STAGES.keys()].find((stage) => lifeThemeForStage(stage) === theme) ?? 0),
  );

  it('compiles every theme to a loop a few bars long', () => {
    for (const loop of loops) {
      expect(loop.events.length).toBeGreaterThan(8);
      expect(loop.duration).toBeGreaterThan(4);
      expect(loop.duration).toBeLessThan(30);
    }
  });

  it('never overlaps notes and fits every note inside the loop', () => {
    for (const loop of loops) {
      let prevEnd = 0;
      for (const e of loop.events) {
        expect(e.time).toBeGreaterThanOrEqual(prevEnd - 1e-9);
        prevEnd = e.time + e.duration;
      }
      expect(prevEnd).toBeLessThanOrEqual(loop.duration + 1e-9);
    }
  });

  it('stays in a gentle mid register', () => {
    for (const loop of loops) {
      for (const e of loop.events) {
        expect(e.freq).toBeGreaterThanOrEqual(noteFreq('C4') - 1);
        expect(e.freq).toBeLessThanOrEqual(noteFreq('C6') + 1);
      }
    }
  });

  it('gives each theme its own tune', () => {
    const shapes = loops.map((loop) => loop.events.map((e) => `${e.time}:${e.freq}`).join(','));

    expect(new Set(shapes).size).toBe(loops.length);
  });
});
