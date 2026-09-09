import { describe, expect, it } from 'vitest';

import {
  BABY,
  CARD,
  DIE_LAND,
  EXAM_FAIL,
  EXAM_PASS,
  GOAL_FANFARE,
  HAND_FULL,
  HOP,
  LAND,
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

/** How long each cue is allowed to run, given where in the game it plays. */
const cues: Record<string, { tones: ToneSpec[]; within: number }> = {
  // The beat sounds ride under animation and repeat; they must not linger.
  TICK: { tones: TICK, within: 0.12 },
  HOP: { tones: HOP, within: 0.12 },
  THROW: { tones: THROW, within: 0.3 },
  DIE_LAND: { tones: DIE_LAND, within: 0.3 },
  LAND: { tones: LAND, within: 0.3 },
  CARD: { tones: CARD, within: 0.5 },
  HAND_FULL: { tones: HAND_FULL, within: 0.5 },
  SHIELD: { tones: SHIELD, within: 1 },
  // Stingers play under a popup that is already open; a second is the cap.
  great: { tones: TIER_STINGER.great, within: 1 },
  good: { tones: TIER_STINGER.good, within: 1 },
  bad: { tones: TIER_STINGER.bad, within: 1 },
  terrible: { tones: TIER_STINGER.terrible, within: 1 },
  // Fanfares play over a held splash, which is 900ms of hold on its own.
  EXAM_PASS: { tones: EXAM_PASS, within: 1.6 },
  EXAM_FAIL: { tones: EXAM_FAIL, within: 1.6 },
  GOAL_FANFARE: { tones: GOAL_FANFARE, within: 1.6 },
  WEDDING: { tones: WEDDING, within: 1.6 },
  BABY: { tones: BABY, within: 1.6 },
  RESULT_FANFARE: { tones: RESULT_FANFARE, within: 2 },
};

/** Where a cue's last voice falls silent. */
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
        expect(t.gain, name).toBeLessThanOrEqual(0.5); // headroom against clipping
        for (const f of [t.freqStart, t.freqEnd]) {
          expect(f, name).toBeGreaterThanOrEqual(50);
          expect(f, name).toBeLessThanOrEqual(4000);
        }
      }
    }
  });

  // The tick fires every 90ms for as long as the die is in hand, and the hop
  // once per square walked; at stinger volume the two would be a drill.
  it('keeps the repeating cues quieter than the ones that land once', () => {
    for (const repeated of [TICK, HOP]) {
      expect(loudest(repeated)).toBeLessThan(loudest(TIER_STINGER.great));
    }
  });

  // The two カードマス outcomes share a splash slot, so the ear is what tells
  // them apart: a card dealt rises, a full hand walks away falling.
  it('falls where the card cue rises', () => {
    expect(CARD[CARD.length - 1].freqEnd).toBeGreaterThan(CARD[0].freqStart);
    expect(HAND_FULL[HAND_FULL.length - 1].freqEnd).toBeLessThan(HAND_FULL[0].freqStart);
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

  // The extremes are the ones worth reacting to; four cues of one size would
  // make the reveal read the same whatever the board dealt.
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

  // The run is over; its fanfare should outlast every fanfare on the way there.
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

  // The stage comes off a network document; an out-of-range one must still
  // name a theme rather than index past the end of the table.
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

  // A stage added to board.ts without an entry here would silently clamp onto
  // the last chapter's tune — the same invariant ROMANCE_STAGES is held to.
  it('walks in step with STAGES — one entry per stage', () => {
    expect(STAGE_THEMES).toHaveLength(STAGES.length);
  });
});

describe('lifeBgmLoop', () => {
  /** One stage per theme, so every tune in the table is compiled here. */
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

  // The BGM plays under every effect above; a theme up in the stingers'
  // register would fight the one sound the player is meant to read.
  it('stays in a gentle mid register', () => {
    for (const loop of loops) {
      for (const e of loop.events) {
        expect(e.freq).toBeGreaterThanOrEqual(noteFreq('C4') - 1);
        expect(e.freq).toBeLessThanOrEqual(noteFreq('C6') + 1);
      }
    }
  });

  // Three stages that sound alike would read as one stage; the shift is the
  // whole point of keying the loop to the stage.
  it('gives each theme its own tune', () => {
    const shapes = loops.map((loop) => loop.events.map((e) => `${e.time}:${e.freq}`).join(','));

    expect(new Set(shapes).size).toBe(loops.length);
  });
});
