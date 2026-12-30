import { describe, expect, it } from 'vitest';

import { INTRO, LOOP, nextPhrase, RENDER_ORDER, startSequence, stemKey } from '../arrangement.ts';

function play(count: number, started: (index: number) => boolean) {
  let sequence = startSequence();
  const phrases = [];
  for (let index = 0; index < count; index += 1) {
    const next = nextPhrase(sequence, started(index));
    phrases.push(next.phrase);
    sequence = next.sequence;
  }
  return phrases;
}

describe('nextPhrase', () => {
  it('repeats the intro until the rider starts', () => {
    expect(play(3, () => false)).toEqual([INTRO, INTRO, INTRO]);
  });

  it('plays the loop from its first phrase once the rider starts', () => {
    expect(play(3, (index) => index > 0)).toEqual([INTRO, LOOP[0], LOOP[1]]);
  });

  it('wraps the loop and never returns to the intro', () => {
    const phrases = play(1 + LOOP.length * 2, () => true);
    expect(phrases.slice(0, LOOP.length)).toEqual(LOOP);
    expect(phrases.slice(LOOP.length, LOOP.length * 2)).toEqual(LOOP);
  });

  it('keeps the loop going when a restart puts the rider back at the start', () => {
    const phrases = play(4, (index) => index < 2);
    expect(phrases).toEqual([LOOP[0], LOOP[1], LOOP[2], LOOP[3]]);
  });
});

describe('the loop', () => {
  it('runs A, A with a fill, B call, B answer, then the break', () => {
    expect(LOOP.map((phrase) => phrase.section)).toEqual(['a', 'a', 'b', 'b', 'break']);
    expect(LOOP[1].layers.kit).toBe('fill');
    expect(LOOP[2].layers.lead).toBe('call');
    expect(LOOP[3].layers.lead).toBe('answer');
  });

  it('drops the kit and bass in the break and the intro', () => {
    for (const phrase of [INTRO, LOOP[4]]) {
      expect(phrase.layers.kit).toBeUndefined();
      expect(phrase.layers.bass).toBeUndefined();
    }
  });

  it('builds into every section change with a riser', () => {
    expect(INTRO.layers.fx).toBe('riser');
    expect(LOOP[1].layers.fx).toBe('riser');
    expect(LOOP[3].layers.fx).toBe('riser');
    expect(LOOP[4].layers.fx).toBe('riser');
  });
});

describe('RENDER_ORDER', () => {
  it('lists every stem once, the intro stems first', () => {
    const introKeys = Object.entries(INTRO.layers).map(([layer, variant]) => `${layer}:${variant}`);
    expect(RENDER_ORDER.slice(0, introKeys.length).map(stemKey).sort()).toEqual(introKeys.sort());
    expect(new Set(RENDER_ORDER.map(stemKey)).size).toBe(RENDER_ORDER.length);
  });

  it('covers every stem the arrangement plays', () => {
    const played = new Set(
      [INTRO, ...LOOP].flatMap((phrase) =>
        Object.entries(phrase.layers).map(([layer, variant]) => `${layer}:${variant}`),
      ),
    );
    expect(new Set(RENDER_ORDER.map(stemKey))).toEqual(played);
  });
});
